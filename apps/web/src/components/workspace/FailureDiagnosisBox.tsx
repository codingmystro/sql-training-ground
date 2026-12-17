"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Lightbulb, Loader2, MessageCircleQuestion, ShieldCheck, Sparkles, WifiOff } from "lucide-react";
import { TRAP_MAP, type TestCaseGradingResult } from "@stg/shared";
import { api } from "@/lib/api";
import type { Dialect, FailureExplanationResponse } from "@/lib/types";
import { MarkdownView } from "../MarkdownView";

interface FailureDiagnosisBoxProps {
  problemId: string;
  testResult: TestCaseGradingResult;
  userSql: string;
  dialect: Dialect;
  orderSensitive: boolean;
  onAskAiCoach: () => void;
}

interface DiagnosisTip {
  title: string;
  detail: string;
}

function stripSqlComments(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ");
}

function analyzeFailure(
  testResult: TestCaseGradingResult,
  rawSql: string,
  dialect: Dialect,
  orderSensitive: boolean
): DiagnosisTip[] {
  const tips: DiagnosisTip[] = [];
  const sql = stripSqlComments(rawSql);
  const upper = sql.toUpperCase();
  const err = (testResult.errorMessage ?? "").toLowerCase();

  // 1. Syntax / Runtime Error Diagnosis
  if (testResult.verdict === "SE" || testResult.verdict === "RE") {
    if (dialect === "mysql" && /"[^"]+"/.test(sql)) {
      tips.push({
        title: "Double quotes in MySQL are string literals, not column names",
        detail:
          'In MySQL 8, writing `"customer_id"` means the text string \'customer_id\'. Use bare names or backticks (e.g. `c.customer_id = o.customer_id`) — or `USING (customer_id)` when joining.',
      });
    }
    if (err.includes("ambiguous")) {
      tips.push({
        title: "Ambiguous column name across joined tables",
        detail:
          "More than one table has a column with the same name. Prefix it with the table alias (e.g. `c.customer_id` instead of `customer_id`).",
      });
    }
    if (err.includes("only_full_group_by") || err.includes("must appear in the group by")) {
      tips.push({
        title: "Strict GROUP BY rule",
        detail:
          "Every column in `SELECT` that is not inside an aggregate (`SUM`, `COUNT`, `MAX`, etc.) must be listed in `GROUP BY`.",
      });
    }
    if (err.includes("unknown column") || (err.includes("column") && err.includes("does not exist"))) {
      tips.push({
        title: "Column name not found",
        detail:
          "Double-check the exact spelling and table alias in the Schema table on the left. Note: you cannot reference a `SELECT` alias inside `WHERE` — use the original expression or a CTE.",
      });
    }
    if (err.includes("division by zero")) {
      tips.push({
        title: "Division by Zero edge case",
        detail:
          "Wrap the denominator with `NULLIF(denominator, 0)` (and `COALESCE(..., 0)` if a 0 fallback is expected).",
      });
    }
    if (err.includes("subquery returns more than 1 row") || err.includes("more than one row returned")) {
      tips.push({
        title: "Scalar subquery returned multiple rows",
        detail:
          "A subquery used with `=` or inside `SELECT` returned >1 row. Use `IN` / `EXISTS`, aggregate (`MAX`/`MIN`), or `LIMIT 1` with deterministic `ORDER BY`.",
      });
    }
    if (tips.length === 0 && testResult.errorMessage) {
      tips.push({
        title: testResult.verdict === "SE" ? "SQL syntax error" : "Query runtime error",
        detail:
          "Check clause order (`SELECT` → `FROM` → `JOIN ... ON` → `WHERE` → `GROUP BY` → `HAVING` → `ORDER BY`) and ensure `JOIN` has a full condition like `ON a.id = b.id`.",
      });
    }
    return tips;
  }

  if (testResult.verdict === "TLE") {
    tips.push({
      title: "Query timed out (>3s)",
      detail:
        "Look for accidental Cartesian joins (missing `ON` condition), unindexed correlated subqueries, or a recursive CTE missing a termination/cycle guard.",
    });
    return tips;
  }

  // 2. Wrong Answer (WA) — Diff + SQL Pattern Edge-Case Diagnosis
  const diff = testResult.diff;
  if (!diff) return tips;

  if (diff.reason === "column_count_mismatch" || diff.reason === "column_name_mismatch") {
    tips.push({
      title: "Output columns don't match what the problem asked for",
      detail: `Expected columns: \`${diff.expectedColumns.join(", ")}\` — Your query returned: \`${diff.actualColumns.join(", ")}\`. Avoid \`SELECT *\` and alias computed columns with \`AS ...\`.`,
    });
    return tips;
  }

  const actualRows = diff.actualRowCount;
  const expectedRows = diff.expectedRowCount;

  // Empty output + NOT IN -> classic NULL collapse
  if (actualRows === 0 && expectedRows > 0 && /\bNOT\s+IN\s*\(/i.test(sql)) {
    tips.push({
      title: "Classic Edge Case: `NOT IN` collapsed to 0 rows because of `NULL`",
      detail:
        "If the subquery inside `NOT IN (...)` returns even ONE `NULL`, SQL evaluates `x != NULL` as UNKNOWN and drops EVERY row. Fix: use `NOT EXISTS (...)`, `LEFT JOIN ... WHERE right.id IS NULL`, or add `WHERE col IS NOT NULL` inside the subquery.",
    });
  }

  // LEFT JOIN + filtering right table in WHERE -> silently turns into INNER JOIN
  const hasLeftJoin = /\bLEFT\s+(?:OUTER\s+)?JOIN\b/i.test(sql);
  const hasWhere = /\bWHERE\b/i.test(sql);
  const hasIsNullCheck = /\bIS\s+NULL\b/i.test(sql);
  if (hasLeftJoin && hasWhere && !hasIsNullCheck && actualRows < expectedRows) {
    tips.push({
      title: "Classic Edge Case: `WHERE` turned your `LEFT JOIN` into an `INNER JOIN`",
      detail:
        "Filtering a column from the right-hand table inside `WHERE` (e.g. `WHERE o.status = 'completed'` or `!= 'completed'`) discards rows where there was no match (`NULL`). Move that condition into the `LEFT JOIN ... ON ... AND ...` clause.",
    });
  }

  // Plain JOIN / INNER JOIN dropping unmatched rows
  const hasInnerOrPlainJoin = /\b(?:INNER\s+)?JOIN\b/i.test(sql) && !hasLeftJoin && !/\bRIGHT\s+JOIN\b/i.test(sql);
  if (hasInnerOrPlainJoin && actualRows < expectedRows) {
    tips.push({
      title: "Missing unmatched rows (`INNER JOIN` drops entities with 0 matches)",
      detail: `Your query returned ${actualRows} row(s), expected ${expectedRows}. A plain \`JOIN\` excludes rows that have no matching record in the second table. Consider \`LEFT JOIN\` (or \`NOT EXISTS\`).`,
    });
  }

  // != or <> dropping NULL rows
  if ((/!=|<>/.test(sql) || /\bNOT\s+IN\b/i.test(sql)) && actualRows < expectedRows && tips.length === 0) {
    tips.push({
      title: "3-Valued Logic Edge Case: `!=` / `<>` drops `NULL` rows",
      detail:
        "In SQL, `NULL != 'value'` is UNKNOWN (not TRUE), so rows with `NULL` silently disappear. Handle them explicitly with `OR col IS NULL`, `COALESCE(col, '')`, or `IS DISTINCT FROM`.",
    });
  }

  // The generic "too many / too few rows" notes below only repeat the counts with a list of
  // possible causes. When the side-by-side view exists it names the exact rows instead, and
  // "Explain my mistake" covers the why, so skip them.
  const hasComparison = Boolean(diff.comparison);

  // Extra rows -> Join fan-out or missing DISTINCT / GROUP BY
  if (!hasComparison && actualRows > expectedRows) {
    tips.push({
      title: `Too many rows returned (${actualRows} vs expected ${expectedRows})`,
      detail:
        "Common causes: (1) 1-to-many `JOIN` multiplied rows (Join Fan-Out — aggregate before joining or use `DISTINCT` / `EXISTS`), or (2) a row that had both a matching and non-matching record wasn't fully excluded.",
    });
  } else if (!hasComparison && actualRows < expectedRows && tips.length === 0) {
    tips.push({
      title: `Too few rows returned (${actualRows} vs expected ${expectedRows})`,
      detail:
        "Some valid rows were filtered out — check `JOIN` type (`LEFT JOIN` vs `INNER JOIN`), `NULL` handling in `WHERE`, or inclusive/exclusive boundary comparisons (`>=`, `<`).",
    });
  }

  // PostgreSQL integer division trap
  if (
    dialect === "postgres" &&
    diff.reason === "cell_value_mismatch" &&
    /\//.test(sql) &&
    !/1\.0|::\s*(?:numeric|decimal|float|double)|CAST\s*\(/i.test(sql)
  ) {
    tips.push({
      title: "PostgreSQL Integer Division Trap",
      detail:
        "In PostgreSQL, `INT / INT` truncates decimals (e.g. `1 / 2 = 0`). Multiply by `1.0` or cast `::numeric` before dividing.",
    });
  }

  // Order sensitive reminder when row counts match
  if (diff.reason === "cell_value_mismatch" && actualRows === expectedRows && orderSensitive && !/\bORDER\s+BY\b/i.test(upper)) {
    tips.push({
      title: "Missing `ORDER BY` (this problem checks row order)",
      detail: "Add the required `ORDER BY` clause specified in the problem description.",
    });
  }

  // Generic cell mismatch fallback
  if (diff.reason === "cell_value_mismatch" && tips.length === 0 && !hasComparison) {
    tips.push({
      title: "Row count matches, but cell values or ordering differ",
      detail:
        "Inspect the red-highlighted cells in the diff table below and check rounding (`ROUND`), `NULL` defaults (`COALESCE`), ties (`DENSE_RANK` vs `ROW_NUMBER`), or `ORDER BY`.",
    });
  }

  return tips;
}

export function FailureDiagnosisBox({
  problemId,
  testResult,
  userSql,
  dialect,
  orderSensitive,
  onAskAiCoach,
}: FailureDiagnosisBoxProps) {
  const [explanation, setExplanation] = useState<FailureExplanationResponse | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [explainError, setExplainError] = useState<string | null>(null);

  // A new run or another test case gets a fresh explanation.
  useEffect(() => {
    setExplanation(null);
    setExplainError(null);
  }, [testResult]);

  if (testResult.verdict === "AC") return null;

  const autoTips = analyzeFailure(testResult, userSql, dialect, orderSensitive);
  const traps = testResult.trapsTested;

  const handleExplain = async () => {
    setExplaining(true);
    setExplainError(null);
    try {
      const diff = testResult.diff;
      const res = await api.explainFailure({
        problemId,
        dialect,
        userSql,
        testCaseId: testResult.testCaseId,
        verdict: testResult.verdict,
        errorMessage: testResult.errorMessage,
        expectedColumns: diff?.expectedColumns,
        actualColumns: diff?.actualColumns,
        comparison: diff?.comparison,
        inputPreview: testResult.inputPreview,
      });
      setExplanation(res);
    } catch (err) {
      setExplainError((err as Error).message);
    } finally {
      setExplaining(false);
    }
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/[0.08] p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
          <Lightbulb className="h-4 w-4 shrink-0" />
          <span>Why this test failed</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="explain-mistake"
            disabled={explaining}
            onClick={() => void handleExplain()}
            className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600 disabled:opacity-60"
          >
            {explaining ? <Loader2 className="h-3 w-3 animate-spin" /> : <MessageCircleQuestion className="h-3 w-3" />}
            <span>{explanation ? "Explain again" : "Explain my mistake"}</span>
          </button>
          <button
            type="button"
            onClick={onAskAiCoach}
            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-[var(--bg-panel)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500/50"
          >
            <Sparkles className="h-3 w-3 text-emerald-500" />
            <span>Hints</span>
          </button>
        </div>
      </div>

      {/* What edge case this specific test checks */}
      {testResult.description && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-[var(--text-secondary)]">
          <strong className="text-[var(--text-primary)]">What this case tests: </strong>
          {testResult.description}
        </div>
      )}

      {explainError && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-rose-700 dark:text-rose-300">
          {explainError}
        </div>
      )}

      {explanation && (
        <div className="rounded-lg border border-emerald-500/30 bg-[var(--bg-panel)] px-3 py-2.5">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            {explanation.mode === "ai" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Sparkles className="h-2.5 w-2.5" /> AI · {explanation.provider}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                <WifiOff className="h-2.5 w-2.5" /> Offline explanation
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
              <ShieldCheck className="h-2.5 w-2.5" /> No answer given away · no score penalty
            </span>
          </div>
          {explanation.aiError && (
            <p className="mb-1.5 text-[11px] text-[var(--text-muted)]">
              The AI could not answer ({explanation.aiError}), so this plain explanation is shown instead.
            </p>
          )}
          {explanation.leakBlocked && (
            <p className="mb-1.5 text-[11px] text-[var(--text-muted)]">
              The AI&apos;s reply gave away part of the answer, so it was hidden and this plain explanation is shown instead.
            </p>
          )}
          <MarkdownView content={explanation.contentMd} />
        </div>
      )}

      {/* Query-specific diagnosis */}
      {autoTips.length > 0 && (
        <div className="space-y-1.5">
          {autoTips.map((tip, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2"
            >
              <div className="font-semibold text-[var(--text-primary)]">{tip.title}</div>
              <p className="mt-0.5 leading-relaxed text-[var(--text-secondary)]">{tip.detail}</p>
            </div>
          ))}
        </div>
      )}

      {/* Edge-case trap defense tips for this test case */}
      {traps.length > 0 && (
        <div className="space-y-1.5 pt-0.5">
          <div className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
            <span>Edge-case trap{traps.length === 1 ? "" : "s"} in this case</span>
          </div>
          {traps.map((t) => {
            const meta = TRAP_MAP[t];
            return (
              <div
                key={t}
                className="rounded-lg border border-amber-500/25 bg-[var(--bg-panel)] px-3 py-2 text-[var(--text-secondary)]"
              >
                <span className="font-semibold text-[var(--text-primary)]">{meta?.label ?? t}: </span>
                <span>{meta?.defenseTip ?? meta?.description}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
