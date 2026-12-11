import type { Dialect, ProblemDefinition } from "@stg/shared";
import { findSolutionLeak } from "./explain.js";
import type { AIProvider } from "./provider.js";

export interface ExplainAnswerRequest {
  problem: ProblemDefinition;
  dialect: Dialect;
  userSql: string;
  explanation: string;
}

export interface ExplainAnswerResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  whatWasClear: string;
  whatWasMissing: string;
  followUpQuestion: string;
  leakBlocked?: boolean;
  aiError?: string;
}

interface RawInterviewerFeedback {
  whatWasClear?: unknown;
  whatWasMissing?: unknown;
  followUpQuestion?: unknown;
}

const SYSTEM_PROMPT = `You are a friendly, sharp SQL interviewer talking to a fresher/junior data candidate who just wrote a passing SQL query and explained their approach out loud.

Review their explanation honestly and concisely. Reply ONLY with a JSON object having exactly these three string keys:
- "whatWasClear": 1-2 short sentences highlighting what they explained accurately and clearly.
- "whatWasMissing": 1-2 short sentences pointing out important reasoning or edge cases in THEIR query they forgot to mention (for example: why they chose LEFT JOIN vs INNER JOIN, how NULLs behave, why they grouped or deduplicated at a specific grain, or boundary conditions). If their explanation already covered everything well, say so directly.
- "followUpQuestion": 1 realistic follow-up question a live interviewer might ask next (for example about NULLs, duplicate rows, scale/indexing, or a small twist in requirements).

Hard rules:
- Never write any new SQL solution or alternative query. Only refer to clauses the candidate already wrote in their query.
- Keep each field concise (under 60 words), warm, direct, and plain English.`;

/**
 * Builds the interviewer prompt using ONLY the problem statement, DDL, the learner's query,
 * and the learner's own explanation. Never includes reference SQL, hints, or dialect notes.
 */
export function buildExplainAnswerPrompt(req: ExplainAnswerRequest): string {
  const dialectLabel = req.dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16";
  const ddl = req.dialect === "mysql" ? req.problem.ddl.mysql : req.problem.ddl.postgres;

  return [
    `Problem: ${req.problem.title} (${dialectLabel})`,
    `Question:\n${req.problem.statementMd}`,
    req.problem.constraintsMd ? `Requirements:\n${req.problem.constraintsMd}` : "",
    `Schema DDL:\n${ddl}`,
    `Candidate's passing SQL:\n\`\`\`sql\n${req.userSql}\n\`\`\``,
    `Candidate's explanation:\n${req.explanation.trim()}`,
    `Give structured JSON feedback with keys: whatWasClear, whatWasMissing, followUpQuestion.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Evaluates a learner's post-AC approach explanation like a friendly SQL interviewer.
 * Never sends reference SQL to the model, and reuses findSolutionLeak from explain.ts.
 */
export async function reviewApproachExplanation(
  req: ExplainAnswerRequest,
  provider: AIProvider,
): Promise<ExplainAnswerResponse> {
  if (!provider.isConfigured()) {
    return buildOfflineInterviewerReview(req, "offline");
  }

  const allowed = [req.problem.statementMd, req.problem.constraintsMd ?? "", req.explanation].join("\n");
  const refs = [req.problem.reference.mysqlSql, req.problem.reference.postgresSql];
  const userPrompt = buildExplainAnswerPrompt(req);

  let leakBlocked = false;
  let aiError: string | undefined;

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await provider.generateJson<RawInterviewerFeedback>({
        systemPrompt: SYSTEM_PROMPT,
        userPrompt:
          attempt === 0
            ? userPrompt
            : `${userPrompt}\n\nYour previous reply included SQL syntax or solution fragments not in the candidate's query. Speak only about the candidate's own query and explanation in plain words.`,
        temperature: 0.4,
      });

      const whatWasClear = typeof raw.whatWasClear === "string" ? raw.whatWasClear.trim() : "";
      const whatWasMissing = typeof raw.whatWasMissing === "string" ? raw.whatWasMissing.trim() : "";
      const followUpQuestion = typeof raw.followUpQuestion === "string" ? raw.followUpQuestion.trim() : "";

      if (!whatWasClear || !whatWasMissing || !followUpQuestion) {
        aiError = "AI interviewer returned incomplete JSON fields.";
        break;
      }

      const combined = [whatWasClear, whatWasMissing, followUpQuestion].join("\n\n");
      if (!findSolutionLeak(combined, refs, allowed, req.userSql)) {
        return {
          mode: "ai",
          provider: `${provider.name}:${provider.model}`,
          whatWasClear,
          whatWasMissing,
          followUpQuestion,
        };
      }
      leakBlocked = true;
    } catch (err) {
      aiError = (err as Error).message.replace(/key=[^&\s]+/gi, "key=***").slice(0, 300);
      break;
    }
  }

  return buildOfflineInterviewerReview(req, "offline_fallback", { leakBlocked, aiError });
}

export function buildOfflineInterviewerReview(
  req: ExplainAnswerRequest,
  providerLabel: string,
  meta?: { leakBlocked?: boolean; aiError?: string },
): ExplainAnswerResponse {
  const sqlUpper = req.userSql.toUpperCase();
  const expLower = req.explanation.toLowerCase();

  const clearPoints: string[] = [];
  const missingPoints: string[] = [];

  if (req.explanation.trim().length >= 60) {
    clearPoints.push("You gave a structured summary of how your query reaches the final output.");
  } else {
    clearPoints.push("You stated the main goal of your query concisely.");
  }

  if (/\bLEFT\s+(?:OUTER\s+)?JOIN\b/.test(sqlUpper)) {
    if (expLower.includes("left join") || expLower.includes("unmatched") || expLower.includes("keep")) {
      clearPoints.push("You called out why unmatched rows need to be preserved.");
    } else {
      missingPoints.push(
        "Your query uses a LEFT JOIN, so an interviewer will expect you to explain why keeping unmatched rows matters here (and why filters stay in ON vs WHERE).",
      );
    }
  }

  if (/\b(COALESCE|IFNULL|IS\s+NULL|IS\s+NOT\s+NULL)\b/.test(sqlUpper)) {
    if (expLower.includes("null") || expLower.includes("missing") || expLower.includes("zero") || expLower.includes("default")) {
      clearPoints.push("You explicitly addressed NULL / missing values.");
    } else {
      missingPoints.push("You handled NULLs in your query, but didn't mention how NULL values would behave without that handling.");
    }
  }

  if (/\bGROUP\s+BY\b/.test(sqlUpper)) {
    if (expLower.includes("group") || expLower.includes("per ") || expLower.includes("aggregate") || expLower.includes("each ")) {
      clearPoints.push("You explained the grouping grain clearly.");
    } else {
      missingPoints.push("State the exact grain of your aggregation (what one row represents after grouping).");
    }
  }

  if (/\bOVER\s*\(/.test(sqlUpper)) {
    if (expLower.includes("window") || expLower.includes("partition") || expLower.includes("rank") || expLower.includes("row")) {
      clearPoints.push("You explained your windowing logic.");
    } else {
      missingPoints.push("Mention how your window partitions and orders rows — interviewers love hearing why a window function beats a plain GROUP BY here.");
    }
  }

  if (/\bDISTINCT\b/.test(sqlUpper) && !expLower.includes("duplicate") && !expLower.includes("distinct") && !expLower.includes("unique")) {
    missingPoints.push("You used DISTINCT — explain what source of duplicates you were guarding against.");
  }

  if (missingPoints.length === 0) {
    missingPoints.push(
      "Try adding one sentence on edge cases (such as NULL values, empty results, or duplicate rows) to make your walkthrough sound even stronger in a live interview.",
    );
  }

  const followUpQuestion = /\bLEFT\s+(?:OUTER\s+)?JOIN\b/.test(sqlUpper)
    ? "What would change in your result if a filter on the right-hand table were moved into the WHERE clause?"
    : /\bGROUP\s+BY\b/.test(sqlUpper)
      ? "If a key appeared multiple times in a joined table, how would you make sure your aggregated numbers don't get double-counted?"
      : "If this table grew to 10 million rows and had NULLs or duplicates in the filter columns, how would your query behave?";

  const offlineHint =
    providerLabel === "offline"
      ? " (Configure GEMINI_API_KEY in .env for tailored AI interviewer feedback.)"
      : "";

  return {
    mode: "offline_fallback",
    provider: providerLabel,
    whatWasClear: clearPoints.join(" "),
    whatWasMissing: `${missingPoints[0]!}${offlineHint}`,
    followUpQuestion,
    ...(meta?.leakBlocked ? { leakBlocked: true } : {}),
    ...(meta?.aiError ? { aiError: meta.aiError } : {}),
  };
}
