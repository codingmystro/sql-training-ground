import {
  formatComparisonRow,
  type CellValue,
  type Dialect,
  type ProblemDefinition,
  type ResultComparison,
  type Verdict,
} from "@stg/shared";
import type { AIProvider } from "./provider.js";

/**
 * "Explain my mistake": tells the learner what their query did on one failed test and why it
 * differs from the expected output, without giving away the solution.
 *
 * Three layers keep the answer hidden:
 * 1. The model never sees the reference SQL, the hints or the dialect notes (they contain the
 *    solution). It gets only what is already on the learner's screen.
 * 2. The prompt forbids SQL and naming the fix.
 * 3. findSolutionLeak checks the reply against the reference SQL. A leaky reply is retried
 *    once, then replaced by the offline explanation.
 */

export interface ExplainFailureRequest {
  problem: ProblemDefinition;
  dialect: Dialect;
  userSql: string;
  testCaseId: string;
  verdict: Verdict;
  errorMessage?: string;
  comparison?: ResultComparison;
  expectedColumns?: string[];
  actualColumns?: string[];
  inputPreview?: Record<string, { columns: string[]; rows: CellValue[][] }>;
}

export interface ExplainFailureResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  contentMd: string;
  /** The AI reply was thrown away because it gave away part of the answer. */
  leakBlocked?: boolean;
  /** Why the AI could not answer (bad key, unknown model, rate limit...), when it failed. */
  aiError?: string;
}

const MAX_PROMPT_ROWS = 40;

const SYSTEM_PROMPT = `You are a warm, sharp SQL tutor. The learner is a beginner learning SQL for data analysis, and their query just failed one test case.
Your job: show them exactly what THEIR code did with this test's data, and where its logic parts ways with the question. Never give them the answer.

Write in Markdown, in this shape:

**What your query does**
Quote the learner's query in a \`\`\`sql block, exactly as they wrote it. You may put each clause on its own line and add a short "-- ..." comment at the end of a line saying what that line does RIGHT NOW. Do not change, remove or add any code.
Then walk through it against the input rows, step by step: which rows each part keeps, and what comes out at the end. A small Markdown table is fine when it makes the walk-through clearer.

**Where it goes wrong**
Point at the exact line(s) of their code responsible for the wrong rows. Explain in plain words, using the specific rows (for example "author 3's rows"), why those rows end up extra or missing. Contrast what their code assumes with what the question actually asks.

**Think about it**
One short question that nudges them toward the fix without naming it.

Hard rules:
- The only SQL you may write is the learner's own code, unchanged. No corrected query, no new clause, no fragment of a fix, not even in a comment.
- Do not name the keyword, function, operator or clause that would fix it (no "add DISTINCT", "use a LEFT JOIN", "filter on ...").
- Comments describe what the code does now, never what it should do.
- Be direct and clear, like a good human tutor. No filler praise. Under 250 words.`;

export async function explainFailure(
  req: ExplainFailureRequest,
  provider: AIProvider
): Promise<ExplainFailureResponse> {
  if (!provider.isConfigured()) {
    return {
      mode: "offline_fallback",
      provider: "offline",
      contentMd: `${buildOfflineExplanation(req)}\n\n*Add a free \`GEMINI_API_KEY\` to \`.env\` for an explanation written for your exact query.*`,
    };
  }

  const allowed = [req.problem.statementMd, req.problem.constraintsMd ?? ""].join("\n");
  const refs = [req.problem.reference.mysqlSql, req.problem.reference.postgresSql];
  const userPrompt = buildExplainPrompt(req);

  let leakBlocked = false;
  let aiError: string | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = await provider.generateText({
        systemPrompt: SYSTEM_PROMPT,
        userPrompt:
          attempt === 0
            ? userPrompt
            : `${userPrompt}\n\nYour previous answer gave away part of the solution. Quote only the learner's own code, unchanged, and do not name the fix. Describe only what their query did.`,
        temperature: 0.4,
      });
      if (!findSolutionLeak(raw, refs, allowed, req.userSql)) {
        return { mode: "ai", provider: `${provider.name}:${provider.model}`, contentMd: raw.trim() };
      }
      leakBlocked = true;
    } catch (err) {
      aiError = (err as Error).message.replace(/key=[^&\s]+/gi, "key=***").slice(0, 300);
      break;
    }
  }

  return {
    mode: "offline_fallback",
    provider: "offline_fallback",
    contentMd: buildOfflineExplanation(req),
    ...(leakBlocked ? { leakBlocked: true } : {}),
    ...(aiError ? { aiError } : {}),
  };
}

export function buildExplainPrompt(req: ExplainFailureRequest): string {
  const { problem, dialect, userSql, testCaseId, verdict, errorMessage, comparison, inputPreview } = req;
  const dialectLabel = dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16";
  const test = problem.testCases.find((t) => t.id === testCaseId);

  const sections: string[] = [
    `Question (${dialectLabel}):\n${problem.statementMd}`,
    problem.constraintsMd ? `Notes:\n${problem.constraintsMd}` : "",
    `Tables:\n${dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres}`,
    `Learner's query:\n${userSql}`,
    test ? `Test case "${test.name}": ${test.description ?? ""}` : "",
  ];

  if (inputPreview && Object.keys(inputPreview).length > 0) {
    const tables = Object.entries(inputPreview).map(([name, t]) => {
      const rows = t.rows.slice(0, MAX_PROMPT_ROWS).map((r) => r.map(cellText).join(" | "));
      const more = t.rows.length > MAX_PROMPT_ROWS ? `\n... ${t.rows.length - MAX_PROMPT_ROWS} more rows` : "";
      return `${name} (${t.columns.join(" | ")}):\n${rows.join("\n") || "(empty)"}${more}`;
    });
    sections.push(`Input data for this test:\n${tables.join("\n\n")}`);
  }

  if (verdict === "SE" || verdict === "RE") {
    sections.push(`Result: the database returned an error.\n${errorMessage ?? ""}`);
  } else if (verdict === "TLE") {
    sections.push("Result: the query ran too long and was stopped (over the time limit).");
  } else if (comparison) {
    const list = (rows: ResultComparison["actual"], label: (s: string) => string) =>
      rows
        .slice(0, MAX_PROMPT_ROWS)
        .map((r) => `${formatComparisonRow(comparison.columns, r.values)} ${label(r.status)}`)
        .join("\n") || "(no rows)";
    sections.push(
      `Learner's output:\n${list(comparison.actual, (s) => (s === "extra" ? "<- EXTRA, should not be there" : "<- correct"))}`,
      `Expected output:\n${list(comparison.expected, (s) => (s === "missing" ? "<- MISSING from learner's output" : ""))}`,
      comparison.orderOnly ? "The rows are right but the order is wrong; this problem checks order." : ""
    );
  } else if (req.expectedColumns && req.actualColumns) {
    sections.push(
      `Result: wrong columns. Expected columns: ${req.expectedColumns.join(", ")}. Learner's columns: ${req.actualColumns.join(", ")}.`
    );
  }

  sections.push("Explain what went wrong, following the rules.");
  return sections.filter(Boolean).join("\n\n");
}

function cellText(v: CellValue): string {
  return v === null ? "NULL" : String(v);
}

/** Lowercased SQL-ish tokens: identifiers, numbers, quoted strings and operators. */
function tokenize(text: string): string[] {
  return (
    text
      .toLowerCase()
      .replace(/[`"]/g, " ")
      .match(/'[^']*'|[a-z_][a-z0-9_]*(?:\.[a-z_][a-z0-9_]*)?|\d+(?:\.\d+)?|<=|>=|<>|!=|[=<>*+/-]/g) ?? []
  );
}

const ngrams = (tokens: string[], n: number) => {
  const out = new Set<string>();
  for (let i = 0; i + n <= tokens.length; i++) out.add(tokens.slice(i, i + n).join(" "));
  return out;
};

/** SQL words that name a technique. Mentioning one the learner hasn't used points at the fix. */
const TECHNIQUE_WORDS = new Set([
  "distinct", "join", "left", "right", "inner", "outer", "cross", "group", "having", "exists",
  "coalesce", "ifnull", "nullif", "over", "partition", "row_number", "rank", "dense_rank",
  "lag", "lead", "sum", "count", "avg", "min", "max", "case", "when", "union", "intersect",
  "except", "limit", "offset", "between", "like", "round", "cast", "with", "recursive",
  "is", "not", "in", "null", "and", "or",
]);
/** Too common in plain English to flag on their own. */
const COMMON_WORDS = new Set(["is", "not", "in", "null", "and", "or", "with", "when", "case", "like", "over", "left", "right"]);

const isSignal = (tok: string) => /^[=<>*+/!-]/.test(tok) || /^'/.test(tok) || /^\d/.test(tok) || TECHNIQUE_WORDS.has(tok);

/** Lowercase, single-spaced, without a trailing semicolon: for "is this the learner's own code?". */
function normalizeCode(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").replace(/;\s*$/, "").trim();
}

/** Code lines the reply shows, with trailing "-- comment" removed. Comments are checked as prose. */
function codeLinesOf(reply: string): string[] {
  const lines: string[] = [];
  for (const block of reply.match(/```[^\n]*\n([\s\S]*?)```/g) ?? []) {
    const body = block.replace(/^```[^\n]*\n/, "").replace(/```$/, "");
    for (const line of body.split("\n")) {
      const code = line.replace(/--.*$/, "").trim();
      if (code) lines.push(code);
    }
  }
  return lines;
}

/**
 * Returns a reason when the reply gives away the answer, otherwise null.
 * - any code that is not the learner's own query quoted back (a code block line, or a prose
 *   line reading like SELECT ... FROM ...). Comments in quoted code are checked as prose.
 * - a technique word from the reference (DISTINCT, LEFT JOIN, COALESCE...) that the learner
 *   has not used, written as SQL: in capitals or in `backticks`
 * - a 3-token run copied from the reference SQL that carries a technique word, operator or
 *   value, and is not already in the learner's own query or the problem statement
 *   (e.g. "author_id = viewer_id" when the learner never wrote it).
 */
export function findSolutionLeak(reply: string, referenceSqls: string[], allowedText: string, userSql = ""): string | null {
  // Code is allowed only when it is the learner's own query, quoted back. Every code line,
  // and every prose line that reads like a query, must appear in what they wrote.
  const own = normalizeCode(userSql);
  const isOwnCode = (line: string) => own.length > 0 && own.includes(normalizeCode(line));
  if ((reply.match(/```/g) ?? []).length % 2 !== 0) return "unclosed code block";
  for (const line of codeLinesOf(reply)) {
    if (!isOwnCode(line)) return `code that is not the learner's: "${line.slice(0, 60)}"`;
  }
  const prose = reply.replace(/```[^\n]*\n[\s\S]*?```/g, (block) =>
    // keep the comments of quoted code: they are checked like prose
    (block.match(/--.*$/gm) ?? []).join("\n")
  );
  for (const line of prose.split("\n")) {
    const m = /\bSELECT\b[\s\S]*\bFROM\b.*/.exec(line);
    if (m && !isOwnCode(m[0].replace(/`/g, ""))) return "query line";
  }

  const allowedTokens = tokenize(allowedText + "\n" + userSql);
  const allowedWords = new Set(allowedTokens);
  const allowedGrams = ngrams(allowedTokens, 3);
  const replyGrams = ngrams(tokenize(prose), 3);
  const codeSpans = (prose.match(/`[^`]+`/g) ?? []).map((s) => s.slice(1, -1).toLowerCase());

  for (const ref of referenceSqls) {
    const refTokens = tokenize(ref);
    for (const word of new Set(refTokens)) {
      if (!TECHNIQUE_WORDS.has(word) || COMMON_WORDS.has(word) || allowedWords.has(word)) continue;
      const upper = new RegExp(`\\b${word.toUpperCase()}\\b`);
      if (upper.test(prose) || codeSpans.some((c) => tokenize(c).includes(word))) {
        return `technique word "${word}"`;
      }
    }
    for (const gram of ngrams(refTokens, 3)) {
      if (allowedGrams.has(gram) || !replyGrams.has(gram)) continue;
      if (gram.split(" ").some(isSignal)) return `reference fragment "${gram}"`;
    }
  }
  return null;
}

/** Plain explanation built from the result alone. Used without an AI key or when the AI fails. */
export function buildOfflineExplanation(req: ExplainFailureRequest): string {
  const { verdict, errorMessage, comparison } = req;

  if (verdict === "SE" || verdict === "RE") {
    return [
      "The database could not run your query, so there is no result to compare yet.",
      errorMessage ? `It said: \`${errorMessage.slice(0, 300)}\`` : "",
      "Read the error from the end: it usually names the word or column it got stuck on.",
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (verdict === "TLE") {
    return "Your query took too long and was stopped. That usually means it is building far more rows than needed somewhere, for example a join with no matching condition. Which step of your query could be making rows multiply?";
  }
  if (!comparison) {
    if (req.expectedColumns && req.actualColumns) {
      return `Your result has the columns **${req.actualColumns.join(", ")}**, but the problem asks for **${req.expectedColumns.join(", ")}**, in that order and with those names. Re-read the last line of the problem statement: which columns, and what should each be called?`;
    }
    return "Compare your result with the expected result above.";
  }

  // The row summary is already on screen above this box, so lead with the question.
  const extra = comparison.actual.find((r) => r.status === "extra");
  const missing = comparison.expected.find((r) => r.status === "missing");
  const lines: string[] = [];

  if (comparison.orderOnly) {
    lines.push("Which column does the problem want the rows sorted by, and in which direction?");
  } else if (extra && missing) {
    lines.push(
      `Find the input rows behind ${formatComparisonRow(comparison.columns, extra.values)} and follow them through your query step by step. Where does the value start to differ from ${formatComparisonRow(comparison.columns, missing.values)}?`
    );
  } else if (extra) {
    lines.push(
      `Look at the input rows behind ${formatComparisonRow(comparison.columns, extra.values)}. What makes them different from the rows behind your correct results, and which rule in the question should have left them out?`
    );
  } else if (missing) {
    lines.push(
      `Look at the input rows behind ${formatComparisonRow(comparison.columns, missing.values)}. Which step of your query drops them, even though the question wants them kept?`
    );
  }
  return lines.join("\n\n");
}
