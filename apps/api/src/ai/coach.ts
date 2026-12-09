import {
  SKILL_MAP,
  TRAP_MAP,
  type Dialect,
  type ProblemDefinition,
  type TrapTag,
  type Verdict,
} from "@stg/shared";
import type { AIProvider } from "./provider.js";

export interface CoachHintRequest {
  problem: ProblemDefinition;
  dialect: Dialect;
  userSql: string;
  tier: 1 | 2 | 3;
  lastVerdict?: Verdict;
  lastError?: string;
  triggeredTraps?: TrapTag[];
}

export interface CoachResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  contentMd: string;
}

export interface CoachReviewRequest {
  problem: ProblemDefinition;
  dialect: Dialect;
  userSql: string;
}

/**
 * Contextual 3-Tier SQL Coach.
 * Uses the configured AIProvider when available, and degrades gracefully to a
 * rich offline diagnostic when running completely offline without an API key.
 */
export async function getCoachHint(
  req: CoachHintRequest,
  provider: AIProvider
): Promise<CoachResponse> {
  const { problem, dialect, userSql, tier, lastVerdict, lastError, triggeredTraps = [] } = req;

  if (!provider.isConfigured()) {
    return {
      mode: "offline_fallback",
      provider: "offline",
      contentMd: buildOfflineHint(req),
    };
  }

  const tierInstructions: Record<1 | 2 | 3, string> = {
    1: "Give a Tier 1 Conceptual Nudge ONLY: point out the specific edge case or misconception in the learner's current SQL via 1-2 short guiding questions. Do NOT write SQL code or spoil the full solution.",
    2: "Give a Tier 2 Structural Strategy: diagnose what is going wrong in the learner's SQL and outline the exact relational/CTE/window strategy needed for the chosen dialect. Avoid dumping the complete verbatim reference answer.",
    3: "Give a Tier 3 Concrete Debug Fix & SQL Skeleton: pinpoint the exact clause to change in the learner's SQL and provide a clean SQL skeleton with brief comments explaining why it fixes the edge case.",
  };

  const dialectLabel = dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16";
  const trapSummary =
    triggeredTraps.length > 0
      ? triggeredTraps.map((t) => `${TRAP_MAP[t]?.label ?? t} (${TRAP_MAP[t]?.defenseTip ?? ""})`).join("; ")
      : "None reported yet";

  const systemPrompt = `You are a concise, strict SQL coach helping a developer master LeetCode SQL 50 and Advanced SQL on ${dialectLabel}.
Never reveal raw hidden test case rows. Format your response in crisp Markdown.`;

  const userPrompt = `Problem: ${problem.title} (${problem.difficulty}, skill: ${SKILL_MAP[problem.primarySkill]?.name})
Dialect: ${dialectLabel}
Statement:
${problem.statementMd}

Schema DDL (${dialectLabel}):
${dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres}

Learner's Current SQL:
\`\`\`sql
${userSql}
\`\`\`

Latest Grading Verdict: ${lastVerdict ?? "Not run yet"}
${lastError ? `Engine Error: ${lastError}` : ""}
Triggered Edge-Case Traps: ${trapSummary}
${tier === 1 ? "" : `Dialect Note: ${dialect === "mysql" ? problem.dialectNotes.mysql : problem.dialectNotes.postgres}`}

Task: ${tierInstructions[tier]}`;

  try {
    const contentMd = await provider.generateText({
      systemPrompt,
      userPrompt,
      temperature: 0.4,
    });
    return {
      mode: "ai",
      provider: `${provider.name}:${provider.model}`,
      contentMd,
    };
  } catch {
    return {
      mode: "offline_fallback",
      provider: "offline_fallback",
      contentMd: buildOfflineHint(req),
    };
  }
}

export async function getPostAcReview(
  req: CoachReviewRequest,
  provider: AIProvider
): Promise<CoachResponse> {
  const { problem, dialect, userSql } = req;
  const dialectLabel = dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16";
  const otherDialect = dialect === "mysql" ? "PostgreSQL 16" : "MySQL 8.0";

  if (!provider.isConfigured()) {
    return {
      mode: "offline_fallback",
      provider: "offline",
      contentMd: buildOfflineReview(req),
    };
  }

  const systemPrompt = `You are a principal database engineer giving a concise Post-AC SQL code review.
Compare the learner's accepted ${dialectLabel} query with the verified reference solution.
Cover 3 short sections in Markdown:
1. **Strengths & Readability**
2. **Performance & Index/Sargability Notes**
3. **Porting to ${otherDialect}** (exact syntax/behavior changes needed to pass on ${otherDialect}).`;

  const userPrompt = `Problem: ${problem.title}
Learner's Accepted ${dialectLabel} SQL:
\`\`\`sql
${userSql}
\`\`\`

Reference ${dialectLabel} SQL:
\`\`\`sql
${dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql}
\`\`\`

Reference ${otherDialect} SQL:
\`\`\`sql
${dialect === "mysql" ? problem.reference.postgresSql : problem.reference.mysqlSql}
\`\`\`

Dialect Notes:
- MySQL: ${problem.dialectNotes.mysql}
- Postgres: ${problem.dialectNotes.postgres}`;

  try {
    const contentMd = await provider.generateText({
      systemPrompt,
      userPrompt,
      temperature: 0.35,
    });
    return {
      mode: "ai",
      provider: `${provider.name}:${provider.model}`,
      contentMd,
    };
  } catch {
    return {
      mode: "offline_fallback",
      provider: "offline_fallback",
      contentMd: buildOfflineReview(req),
    };
  }
}

function buildOfflineHint(req: CoachHintRequest): string {
  const { problem, dialect, tier, triggeredTraps = [], lastError } = req;
  const lines: string[] = [];

  lines.push(`### Hint ${tier}`);
  if (tier === 3) {
    lines.push("```sql\n" + (problem.hints[2] ?? "") + "\n```");
  } else {
    lines.push(problem.hints[tier - 1] ?? "");
  }

  // Hint 1 is a nudge only: one guiding question. Trap defense tips and dialect notes
  // explain the mechanism (often the whole solution), so they start at Hint 2.
  const isNudge = tier === 1;

  if (!isNudge && triggeredTraps.length > 0) {
    lines.push("### Traps Detected in Your Last Run");
    for (const t of triggeredTraps) {
      const info = TRAP_MAP[t];
      lines.push(`- **${info?.label ?? t}:** ${info?.defenseTip ?? ""}`);
    }
  }

  if (lastError) {
    lines.push(`### Engine Error Context\n- \`${lastError}\``);
  }

  if (!isNudge) {
    lines.push(
      `### ${dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"} Dialect Reminder\n${
        dialect === "mysql" ? problem.dialectNotes.mysql : problem.dialectNotes.postgres
      }`
    );
  }
  lines.push(
    `*Tip: Add \`GEMINI_API_KEY\` in \`.env\` (free tier) or set \`AI_PROVIDER=ollama\` to unlock live query-specific AI coaching.*`
  );
  return lines.join("\n\n");
}

function buildOfflineReview(req: CoachReviewRequest): string {
  const { problem, dialect } = req;
  const otherLabel = dialect === "mysql" ? "PostgreSQL 16" : "MySQL 8.0";
  const otherRef = dialect === "mysql" ? problem.reference.postgresSql : problem.reference.mysqlSql;
  const diffs = problem.dialectNotes.keyDifferences.map((d) => `- ${d}`).join("\n");

  return [
    `### Post-AC Summary *(Offline Reference Comparison)*`,
    problem.reference.explanationMd,
    diffs ? `### Key MySQL 8 ↔ PostgreSQL 16 Differences\n${diffs}` : "",
    `### Ready to Port to ${otherLabel}?\nTry flipping the dialect switcher to **${otherLabel}** and solving without peeking — or inspect the verified ${otherLabel} pattern below:\n\`\`\`sql\n${otherRef}\n\`\`\``,
    `*Add \`GEMINI_API_KEY\` in \`.env\` (or use local Ollama) for personalized line-by-line AI code review.*`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
