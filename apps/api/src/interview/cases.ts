import type {
  BusinessCase,
  CaseCheckpointHit,
  CaseEvaluatedEvent,
  CaseGradeResponse,
  CellValue,
  Dialect,
  InterviewEvent,
} from "@stg/shared";
import { validateUserSql } from "../grading/guardrail.js";
import type { SandboxRunner } from "../grading/types.js";
import type { AIProvider } from "../ai/provider.js";

export interface CaseQueryRunResult {
  ok: boolean;
  columns: string[];
  rows: CellValue[][];
  rowCount: number;
  truncated: boolean;
  execTimeMs: number;
  errorMessage?: string;
}

export interface ExploratoryQueryInput {
  sql: string;
  columns?: string[];
  rowCount?: number;
  sampleRows?: CellValue[][];
}

export interface GradeBusinessCaseRequest {
  businessCase: BusinessCase;
  conclusion: string;
  queries: ExploratoryQueryInput[];
}

export async function runBusinessCaseQuery(
  businessCase: BusinessCase,
  dialect: Dialect,
  rawSql: string,
  runner: SandboxRunner,
): Promise<CaseQueryRunResult> {
  const guard = validateUserSql(rawSql, { allowDml: false });
  if (!guard.ok || !guard.cleanedSql) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      execTimeMs: 0,
      errorMessage: guard.error || "Only read-only SELECT / WITH queries are allowed.",
    };
  }

  const ddl = dialect === "mysql" ? businessCase.ddl.mysql : businessCase.ddl.postgres;
  const seed = dialect === "mysql" ? businessCase.seed.mysql : businessCase.seed.postgres;
  const res = await runner.runInSandbox({
    ddl,
    seed,
    queries: [{ id: "explore", sql: guard.cleanedSql }],
    maxRows: 200,
  });

  if (!res.setupOk) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      execTimeMs: 0,
      errorMessage: res.setupError || "Failed to initialize case database.",
    };
  }

  const out = res.outcomes["explore"];
  if (!out || !out.ok || !out.table) {
    return {
      ok: false,
      columns: [],
      rows: [],
      rowCount: 0,
      truncated: false,
      execTimeMs: out?.execTimeMs ?? 0,
      errorMessage: out?.errorMessage || "Query failed to execute.",
    };
  }

  return {
    ok: true,
    columns: out.table.columns,
    rows: out.table.rows,
    rowCount: out.table.rows.length,
    truncated: Boolean(out.table.truncated),
    execTimeMs: out.execTimeMs,
  };
}

interface RawCaseGradeJson {
  hitCheckpoints?: Array<{ id?: unknown; evidence?: unknown }>;
  hintQuestions?: unknown;
  interviewerSummary?: unknown;
}

const CASE_GRADING_SYSTEM_PROMPT = `You are a friendly SQL hiring manager grading an open-ended data investigation case.
The candidate was given a vague business question, ran exploratory SQL queries, and wrote a short conclusion.

You are given HIDDEN checkpoints (each with an id, rubric criteria, and a safe hintQuestion).
Decide which checkpoints the candidate GENUINELY proved in their conclusion AND/OR supporting exploratory queries.

Reply ONLY with a JSON object:
{
  "hitCheckpoints": [
    { "id": "<checkpoint_id>", "evidence": "1 short sentence quoting what the candidate found" }
  ],
  "hintQuestions": [
    "1 short guiding question for each missed checkpoint — NEVER state the hidden answer, region, version, SKU, or root cause directly!"
  ],
  "interviewerSummary": "2 short sentences summarizing how strong their investigation was so far, without giving away any missed checkpoints."
}

Hard rules:
- Only mark a checkpoint as hit if the candidate clearly identified that finding (do not give credit for vague guesses).
- For any missed checkpoint, NEVER reveal its label, criteria, or specific answer in hintQuestions or interviewerSummary. Ask a neutral question that points them toward the dimension or table to inspect next.`;

function leaksMissingCheckpoint(
  text: string,
  missed: BusinessCase["checkpoints"],
): boolean {
  const lower = text.toLowerCase();
  for (const cp of missed) {
    if (lower.includes(cp.label.toLowerCase())) return true;
    // Check if every keyword group of a missed checkpoint appears in the hint/summary
    const allGroupsHit = cp.keywordGroups.every((group) =>
      group.some((kw) => lower.includes(kw.toLowerCase())),
    );
    if (allGroupsHit) return true;
  }
  return false;
}

export async function gradeBusinessCase(
  req: GradeBusinessCaseRequest,
  provider: AIProvider,
): Promise<CaseGradeResponse> {
  const { businessCase, conclusion, queries } = req;

  if (!provider.isConfigured()) {
    return buildOfflineCaseGrade(req, "offline");
  }

  const querySummary =
    queries.length === 0
      ? "(No exploratory queries submitted)"
      : queries
          .slice(-12)
          .map((q, idx) => {
            const sample =
              q.sampleRows && q.sampleRows.length > 0 && q.columns
                ? `\nColumns: ${q.columns.join(" | ")}\nSample rows:\n${q.sampleRows
                    .slice(0, 8)
                    .map((r) => r.map((c) => (c === null ? "NULL" : String(c))).join(" | "))
                    .join("\n")}`
                : "";
            return `Query ${idx + 1} (${q.rowCount ?? "?"} rows):\n\`\`\`sql\n${q.sql}\n\`\`\`${sample}`;
          })
          .join("\n\n");

  const checkpointSpec = businessCase.checkpoints
    .map(
      (cp) =>
        `- id: "${cp.id}"\n  label: "${cp.label}"\n  criteria: "${cp.criteria}"\n  safeHintQuestion: "${cp.hintQuestion}"`,
    )
    .join("\n");

  const userPrompt = [
    `Case: ${businessCase.title}`,
    `Stakeholder prompt:\n${businessCase.promptMd}`,
    `Candidate's exploratory queries:\n${querySummary}`,
    `Candidate's conclusion:\n${conclusion.trim()}`,
    `Hidden checkpoints to check:\n${checkpointSpec}`,
    `Return JSON with hitCheckpoints, hintQuestions (ONLY for missed checkpoints, never spoiling them), and interviewerSummary.`,
  ].join("\n\n");

  try {
    const raw = await provider.generateJson<RawCaseGradeJson>({
      systemPrompt: CASE_GRADING_SYSTEM_PROMPT,
      userPrompt,
      temperature: 0.25,
    });

    const cpById = new Map(businessCase.checkpoints.map((cp) => [cp.id, cp]));
    const seen = new Set<string>();
    const hitCheckpoints: CaseCheckpointHit[] = [];

    for (const item of raw.hitCheckpoints ?? []) {
      const id = typeof item.id === "string" ? item.id : "";
      const cp = cpById.get(id);
      if (!cp || seen.has(id)) continue;
      seen.add(id);
      hitCheckpoints.push({
        id: cp.id,
        label: cp.label,
        evidence:
          typeof item.evidence === "string" && item.evidence.trim()
            ? item.evidence.trim()
            : "Supported by your conclusion and queries.",
      });
    }

    const missed = businessCase.checkpoints.filter((cp) => !seen.has(cp.id));
    const rawHints = Array.isArray(raw.hintQuestions)
      ? raw.hintQuestions.filter((h): h is string => typeof h === "string" && h.trim().length > 0)
      : [];

    // Use AI hint questions only if they pass the leak guard; otherwise fall back to curated safe hint questions.
    const safeAiHints = rawHints.filter((h) => !leaksMissingCheckpoint(h, missed));
    const hintQuestions =
      missed.length === 0
        ? []
        : safeAiHints.length > 0
          ? safeAiHints.slice(0, missed.length)
          : missed.map((cp) => cp.hintQuestion);

    const rawSummary =
      typeof raw.interviewerSummary === "string" && raw.interviewerSummary.trim()
        ? raw.interviewerSummary.trim()
        : "";
    const interviewerSummary =
      rawSummary && !leaksMissingCheckpoint(rawSummary, missed)
        ? rawSummary
        : missed.length === 0
          ? "Strong investigation — you backed up every key finding with SQL evidence and a clear takeaway."
          : `You uncovered ${hitCheckpoints.length} of ${businessCase.checkpoints.length} key findings. Dig into the hint question(s) below with another query to narrow down what else is driving the trend.`;

    return {
      mode: "ai",
      provider: `${provider.name}:${provider.model}`,
      caseId: businessCase.id,
      hitCheckpoints,
      totalCheckpoints: businessCase.checkpoints.length,
      missingCount: missed.length,
      hintQuestions,
      interviewerSummary,
      completed: missed.length === 0,
    };
  } catch (err) {
    const aiError = (err as Error).message.replace(/key=[^&\s]+/gi, "key=***").slice(0, 300);
    return buildOfflineCaseGrade(req, "offline_fallback", aiError);
  }
}

export function buildOfflineCaseGrade(
  req: GradeBusinessCaseRequest,
  providerLabel: string,
  aiError?: string,
): CaseGradeResponse {
  const { businessCase, conclusion, queries } = req;
  const combinedCorpus = [
    conclusion,
    ...queries.map((q) => q.sql),
    ...queries.flatMap((q) => (q.sampleRows ?? []).flat().map((c) => (c === null ? "" : String(c)))),
  ]
    .join("\n")
    .toLowerCase();

  const conclusionLower = conclusion.toLowerCase();
  const hitCheckpoints: CaseCheckpointHit[] = [];
  const missed: BusinessCase["checkpoints"] = [];

  for (const cp of businessCase.checkpoints) {
    // Require at least one keyword hit in the written conclusion itself, and all keyword groups covered across conclusion + queries
    const conclusionHasSignal = cp.keywordGroups.some((group) =>
      group.some((kw) => conclusionLower.includes(kw.toLowerCase())),
    );
    const allGroupsMatched = cp.keywordGroups.every((group) =>
      group.some((kw) => combinedCorpus.includes(kw.toLowerCase())),
    );

    if (conclusionHasSignal && allGroupsMatched) {
      hitCheckpoints.push({
        id: cp.id,
        label: cp.label,
        evidence: "Mentioned in your conclusion and supported by your investigation.",
      });
    } else {
      missed.push(cp);
    }
  }

  const offlineSuffix =
    providerLabel === "offline"
      ? " (Add GEMINI_API_KEY in .env for deeper AI interviewer grading.)"
      : "";

  const interviewerSummary =
    missed.length === 0
      ? `Great detective work! You hit all ${businessCase.checkpoints.length} checkpoints with clear evidence.${offlineSuffix}`
      : `You hit ${hitCheckpoints.length} of ${businessCase.checkpoints.length} checkpoints so far. Run a few more targeted queries using the guiding question(s) below and refine your conclusion.${offlineSuffix}`;

  return {
    mode: "offline_fallback",
    provider: providerLabel,
    caseId: businessCase.id,
    hitCheckpoints,
    totalCheckpoints: businessCase.checkpoints.length,
    missingCount: missed.length,
    hintQuestions: missed.map((cp) => cp.hintQuestion),
    interviewerSummary,
    completed: missed.length === 0,
    ...(aiError ? { aiError } : {}),
  };
}

export interface CaseProgressMap {
  [caseId: string]: {
    bestHitCount: number;
    attempts: number;
    completed: boolean;
  };
}

export function summarizeCaseProgress(events: InterviewEvent[]): CaseProgressMap {
  const out: CaseProgressMap = {};
  for (const ev of events) {
    if (ev.type !== "case_evaluated") continue;
    const prev = out[ev.caseId] ?? { bestHitCount: 0, attempts: 0, completed: false };
    const hits = ev.hitCheckpointIds.length;
    out[ev.caseId] = {
      bestHitCount: Math.max(prev.bestHitCount, hits),
      attempts: prev.attempts + 1,
      completed: prev.completed || hits >= ev.totalCheckpoints,
    };
  }
  return out;
}
