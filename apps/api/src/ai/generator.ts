import crypto from "node:crypto";
import { ulid } from "ulid";
import {
  ProblemDefinitionSchema,
  SKILL_MAP,
  TRAP_MAP,
  type Difficulty,
  type ProblemDefinition,
  type SkillId,
  type TrapTag,
} from "@stg/shared";
import type { SandboxRunner } from "../grading/types.js";
import { verifyProblem, type ProblemVerificationResult } from "../grading/verifier.js";
import type { AIProvider } from "./provider.js";

export interface GenerateProblemRequest {
  skillId: SkillId;
  traps: TrapTag[];
  difficulty: Difficulty;
  domainHint?: string;
}

export type GenerationProgressEvent =
  | { type: "status"; attempt: number; maxAttempts: number; message: string }
  | { type: "verification"; attempt: number; report: ProblemVerificationResult }
  | { type: "completed"; problem: ProblemDefinition; verification: ProblemVerificationResult }
  | { type: "failed"; error: string; lastVerification?: ProblemVerificationResult };

const SYSTEM_PROMPT = `You are a senior SQL curriculum architect designing LeetCode SQL 50 / Advanced SQL interview problems that MUST execute identically on BOTH MySQL 8.0 (strict ONLY_FULL_GROUP_BY) and PostgreSQL 16.

Return ONLY a single valid JSON object matching the exact schema requested. No markdown fences, no commentary outside JSON.

CRITICAL RULES:
1. All table and column names MUST be lowercase snake_case ASCII (never use SQL reserved words like 'order', 'user', 'group', 'rank', 'window').
2. DDL must work cleanly on BOTH MySQL 8.0 and PostgreSQL 16 (use DATETIME in MySQL and TIMESTAMP in Postgres; DECIMAL(10,2) in MySQL and NUMERIC(10,2) in Postgres).
3. Include at least 2 "public" test cases AND at least 3 "hidden" edge-case test cases (including an empty-table case and cases specifically targeting the requested traps!).
4. reference.mysqlSql and reference.postgresSql MUST return 100% identical column names, row counts, ordering (include deterministic ORDER BY), and values on EVERY test case.
5. Include at least 2 realistic reference.buggyQueries entries, each a DIFFERENT mistake learners really make (valid SQL syntax, no syntax typos!), whose mustFailTestIds reference real testCase ids that catch that exact logical/edge-case trap!
6. statementMd and constraintsMd are shown to the learner, including in blind mock tests. They state WHAT the result must contain (columns, rows, ordering, edge-case requirements such as "customers with no orders still appear"). They must NOT name the SQL functions, clauses or joins that solve the problem, must NOT explain how a trap works, and must NOT contain "Trap:" or "Tip:" notes. The why and how belong in hints[1] and reference.explanationMd.
7. hints has exactly 3 tiers:
   - hints[0] (Nudge): ONE guiding question ending with "?". No code, no backticks, no SQL function or clause names, no explanation of the mechanism. Example: "What should happen to an employee who has no bonus row at all?"
   - hints[1] (Approach): names the likely mistake and the technique to use (function names allowed), but no full query.
   - hints[2] (Near-Answer): an SQL skeleton.
8. gradingRules.orderSensitive is false by default. Set it to true ONLY when statementMd explicitly requires a specific row order.`;

function buildUserPrompt(req: GenerateProblemRequest, previousErrors?: string[]): string {
  const skill = SKILL_MAP[req.skillId];
  const trapDetails = req.traps.map((t) => `- ${t}: ${TRAP_MAP[t]?.description ?? t}`).join("\n");

  const base = `Design a fresh, realistic SQL training problem with:
- Primary Micro-Skill: "${req.skillId}" (${skill.name} — ${skill.summary})
- Track: "${skill.track}"
- Difficulty: "${req.difficulty}"
- Target Edge-Case Traps:
${trapDetails || "- empty_table\n- null_comparison"}
${req.domainHint ? `- Preferred Business Domain: ${req.domainHint}` : "- Business Domain: Choose a realistic domain (SaaS, e-commerce, fintech, logistics, telemetry, etc.)"}

Output JSON structure (exact keys):
{
  "title": "Concise Problem Title",
  "slug": "kebab-case-unique-slug",
  "difficulty": "${req.difficulty}",
  "estimatedMinutes": 15,
  "primarySkill": "${req.skillId}",
  "secondarySkills": [],
  "traps": ${JSON.stringify(req.traps.length > 0 ? req.traps : ["empty_table"])},
  "track": "${skill.track}",
  "statementMd": "Clear Markdown problem statement specifying exact output column names and ORDER BY.",
  "constraintsMd": "Markdown bullet list of result requirements and data facts only (no solution hints).",
  "dialectNotes": {
    "mysql": "MySQL 8 tip",
    "postgres": "PostgreSQL 16 tip",
    "keyDifferences": ["Key difference 1"]
  },
  "hints": ["One guiding question with no code?", "Likely mistake + technique to use (no full query)", "SQL skeleton"],
  "schemaMetadata": {
    "tables": [
      {
        "name": "table_name",
        "description": "short desc",
        "columns": [
          { "name": "col_name", "type": "INT", "nullable": false, "isPrimaryKey": true }
        ]
      }
    ]
  },
  "ddl": {
    "mysql": "CREATE TABLE ...;",
    "postgres": "CREATE TABLE ...;"
  },
  "testCases": [
    {
      "id": "tc_public_1",
      "name": "Basic Example",
      "visibility": "public",
      "trapsTested": [],
      "description": "Standard scenario",
      "seedMysql": "INSERT INTO ...;",
      "seedPostgres": "INSERT INTO ...;"
    }
  ],
  "gradingRules": {
    "orderSensitive": false,
    "columnNameSensitive": true,
    "floatTolerance": 0.00001,
    "allowDml": false
  },
  "reference": {
    "mysqlSql": "SELECT ...",
    "postgresSql": "SELECT ...",
    "explanationMd": "Why the reference query works.",
    "buggyQueries": [
      {
        "label": "Common mistake name",
        "dialect": "both",
        "sql": "SELECT ...",
        "trapTag": "${req.traps[0] ?? "empty_table"}",
        "mustFailTestIds": ["tc_hidden_1"]
      },
      {
        "label": "A second, different common mistake",
        "dialect": "both",
        "sql": "SELECT ...",
        "trapTag": "${req.traps[1] ?? req.traps[0] ?? "empty_table"}",
        "mustFailTestIds": ["tc_hidden_2"]
      }
    ]
  }
}`;

  if (previousErrors && previousErrors.length > 0) {
    return `${base}

PREVIOUS ATTEMPT FAILED REAL-ENGINE AUTO-VERIFICATION WITH THESE ERRORS:
${previousErrors.map((e, i) => `${i + 1}. ${e}`).join("\n")}

Fix EVERY error above carefully so that:
- Stage 1 (DDL & seed) executes cleanly on MySQL 8.0 and PostgreSQL 16.
- Stage 2 (ref_mysql == ref_postgres) matches 100% on all test cases.
- Stage 3 (every buggyQuery has valid SQL syntax and FAILS its mustFailTestIds).`;
  }

  return base;
}

/**
 * Generates a new SQL problem via the pluggable AIProvider and passes it through
 * the 3-Stage Real-Engine Auto-Verification Pipeline (up to 3 self-healing attempts).
 * Guarantees that NO unverified problem is ever returned or saved.
 */
export async function generateVerifiedProblem(params: {
  request: GenerateProblemRequest;
  provider: AIProvider;
  runners: { mysql: SandboxRunner; postgres: SandboxRunner };
  maxAttempts?: number;
  onProgress?: (event: GenerationProgressEvent) => void;
}): Promise<{ ok: true; problem: ProblemDefinition; verification: ProblemVerificationResult } | { ok: false; error: string; lastVerification?: ProblemVerificationResult }> {
  const { request, provider, runners, onProgress } = params;
  const maxAttempts = params.maxAttempts ?? 3;

  if (!provider.isConfigured()) {
    const error = `AI provider "${provider.name}" is not configured. Set GEMINI_API_KEY in .env (or switch AI_PROVIDER=ollama for local offline models).`;
    onProgress?.({ type: "failed", error });
    return { ok: false, error };
  }

  let previousErrors: string[] = [];
  let lastVerification: ProblemVerificationResult | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    onProgress?.({
      type: "status",
      attempt,
      maxAttempts,
      message:
        attempt === 1
          ? `Drafting problem with ${provider.name} (${provider.model})...`
          : `Self-healing draft (attempt ${attempt}/${maxAttempts}) using real-engine error feedback...`,
    });

    let rawDraft: Record<string, unknown>;
    try {
      rawDraft = await provider.generateJson<Record<string, unknown>>({
        systemPrompt: SYSTEM_PROMPT,
        userPrompt: buildUserPrompt(request, previousErrors),
        temperature: attempt === 1 ? 0.4 : 0.2,
      });
    } catch (err) {
      const msg = (err as Error).message;
      previousErrors = [`JSON generation error: ${msg}`];
      if (attempt === maxAttempts) {
        onProgress?.({ type: "failed", error: msg, lastVerification });
        return { ok: false, error: msg, lastVerification };
      }
      continue;
    }

    const genId = `gen_${ulid()}`;
    const rawSlug = typeof rawDraft.slug === "string" ? rawDraft.slug : request.skillId;
    const cleanSlug = `${rawSlug
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48)}-${genId.slice(-6).toLowerCase()}`;

    const candidate = {
      ...rawDraft,
      id: genId,
      slug: cleanSlug,
      version: 1,
      source: "ai_generated",
      primarySkill: request.skillId,
      track: SKILL_MAP[request.skillId].track,
    };

    onProgress?.({
      type: "status",
      attempt,
      maxAttempts,
      message: "Running 3-Stage Auto-Verification on real MySQL 8.0 & PostgreSQL 16...",
    });

    const verification = await verifyProblem(candidate, runners);
    lastVerification = verification;
    onProgress?.({ type: "verification", attempt, report: verification });

    if (verification.passed) {
      const parsed = ProblemDefinitionSchema.parse(candidate);
      const [mHealth, pHealth] = await Promise.all([
        runners.mysql.checkHealth(),
        runners.postgres.checkHealth(),
      ]);
      const checksum = crypto
        .createHash("sha256")
        .update(JSON.stringify(parsed))
        .digest("hex")
        .slice(0, 16);

      const finalProblem: ProblemDefinition = {
        ...parsed,
        verificationMeta: {
          verifiedAt: new Date().toISOString(),
          mysqlVersion: mHealth.version ?? "mysql-8",
          postgresVersion: pHealth.version ?? "postgres-16",
          checksum,
        },
      };

      onProgress?.({ type: "completed", problem: finalProblem, verification });
      return { ok: true, problem: finalProblem, verification };
    }

    previousErrors = verification.stages.flatMap((s) =>
      s.errors.map((e) => `[${s.stage}] ${e}`)
    );
  }

  const finalError = `Problem failed 3-Stage Auto-Verification after ${maxAttempts} attempts and was discarded. Last errors: ${previousErrors.slice(0, 3).join(" | ")}`;
  onProgress?.({ type: "failed", error: finalError, lastVerification });
  return { ok: false, error: finalError, lastVerification };
}
