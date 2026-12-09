/**
 * Speed check ("Faster and Cleaner SQL", v1.3.0). Pure: parses EXPLAIN ANALYZE output
 * and judges it. Running the queries lives in apps/api.
 *
 * The measure is ROWS READ: how many rows the engine pulled from tables, indexes and
 * intermediate results (CTEs, derived tables) while running the query, summed over every
 * loop. Unlike seconds it does not depend on the machine (Mac vs Windows, Docker load),
 * so the same query gets the same verdict everywhere. It is compared with the reference
 * solution on the same data, never with a fixed number.
 */

/** "fast" is shown as "quick". "average" still counts fully; only "slow" is flagged. */
export type PerformanceStatus = "fast" | "average" | "slow" | "not_measured";

export interface PerformanceResult {
  status: PerformanceStatus;
  /** Rows read by the learner's query (absent when it could not be measured). */
  userRowsRead?: number;
  referenceRowsRead?: number;
  /** userRowsRead / referenceRowsRead, rounded to 1 decimal. */
  ratio?: number;
  /** Above this ratio the answer is slow. */
  budgetRatio: number;
  /** Up to this ratio the answer is quick; between the two it is average. */
  quickRatio: number;
  /** Wall time on the big dataset, for information only (it depends on the machine). */
  userMs?: number;
  referenceMs?: number;
  /** Row count of the largest table in the big dataset, for the message. */
  datasetRows?: number;
  message: string;
}

export const DEFAULT_ROWS_READ_BUDGET = 8;
export const DEFAULT_QUICK_RATIO = 3;

/** Below this many rows read the learner's query is never called slow (noise floor). */
export const MIN_ROWS_READ_FOR_SLOW = 1000;

// ---------------------------------------------------------------------------
// PostgreSQL: EXPLAIN (ANALYZE, FORMAT JSON)
// ---------------------------------------------------------------------------

/**
 * Sums rows read over every scan node of a PostgreSQL JSON plan.
 * A scan's "Actual Rows" counts rows AFTER its filter and is a per-loop average,
 * so rows read = (Actual Rows + Rows Removed by Filter + Rows Removed by Index Recheck) × Actual Loops.
 * Bitmap Index Scan is skipped: its Bitmap Heap Scan parent reads the same rows.
 */
export function pgRowsRead(plan: unknown): number | undefined {
  let root: unknown = plan;
  if (typeof root === "string") {
    try {
      root = JSON.parse(root);
    } catch {
      return undefined;
    }
  }
  const top = Array.isArray(root) ? (root[0] as { Plan?: unknown } | undefined)?.Plan : undefined;
  if (!top || typeof top !== "object") return undefined;

  let total = 0;
  const walk = (node: Record<string, unknown>) => {
    const type = String(node["Node Type"] ?? "");
    if (type.endsWith("Scan") && type !== "Bitmap Index Scan") {
      const num = (k: string) => (typeof node[k] === "number" ? (node[k] as number) : 0);
      const loops = typeof node["Actual Loops"] === "number" ? (node["Actual Loops"] as number) : 1;
      total +=
        (num("Actual Rows") + num("Rows Removed by Filter") + num("Rows Removed by Index Recheck")) * loops;
    }
    const children = node["Plans"];
    if (Array.isArray(children)) {
      for (const c of children) if (c && typeof c === "object") walk(c as Record<string, unknown>);
    }
  };
  walk(top as Record<string, unknown>);
  return Math.round(total);
}

// ---------------------------------------------------------------------------
// MySQL 8: EXPLAIN ANALYZE (tree text)
// ---------------------------------------------------------------------------

/**
 * Access lines in MySQL's EXPLAIN ANALYZE tree (table and index reads; filters are
 * separate "Filter:" nodes above them).
 *
 * MySQL's actual row count on an access line is taken AFTER index condition pushdown:
 * `YEAR(created_at) = 2025` pushed into an index lookup on `status` walks every 'paid'
 * entry but reports only the ones that match. So for each access line we take the larger
 * of the optimizer's estimate (rows it expects to examine per loop) and the actual rows,
 * times the actual loops. The estimate comes from table statistics, so problems with a
 * speed check run ANALYZE TABLE in their big-data seed.
 */
const MYSQL_ACCESS =
  /^\s*->\s*(?:Table scan|Index scan|Index range scan|Index lookup|Single-row index lookup|Covering index scan|Covering index lookup|Covering index range scan|Covering index skip scan|Index skip scan|Full-text index search|Multi-range index scan|Constant row from|Rows fetched before execution)\b/i;

const MYSQL_CROSS_PRODUCT = /^\s*->\s*\w+ (?:semi|anti|outer )?hash join \(no condition\)/i;

const MYSQL_ESTIMATE = /\(cost=[^)]*?rows=([0-9.eE+]+)\)/;
const MYSQL_ACTUAL = /\(actual time=[^)]*?rows=([0-9.eE+]+)\s+loops=([0-9.eE+]+)\)/;

export function mysqlRowsRead(treeText: string): number | undefined {
  if (!treeText.trim()) return undefined;
  let total = 0;
  let sawAccess = false;
  for (const line of treeText.split(/\r?\n/)) {
    if (MYSQL_CROSS_PRODUCT.test(line)) {
      // A hash join without an equality condition builds every pair of rows and filters
      // them afterwards (MySQL's plan for range joins). Each pair is a row examined;
      // PostgreSQL shows the same work as an inner scan repeated per outer row.
      const m = MYSQL_ACTUAL.exec(line);
      if (m) total += Number(m[1]) * Number(m[2]);
      continue;
    }
    if (!MYSQL_ACCESS.test(line)) continue;
    sawAccess = true;
    if (/\(never executed\)/.test(line)) continue;
    const actual = MYSQL_ACTUAL.exec(line);
    if (!actual) continue;
    const actualRows = Number(actual[1]);
    const loops = Number(actual[2]);
    const est = MYSQL_ESTIMATE.exec(line);
    const estimated = est ? Number(est[1]) : 0;
    const perLoop = Math.max(Number.isFinite(actualRows) ? actualRows : 0, Number.isFinite(estimated) ? estimated : 0);
    if (Number.isFinite(loops)) total += perLoop * loops;
  }
  return sawAccess ? Math.round(total) : undefined;
}

// ---------------------------------------------------------------------------
// Verdict
// ---------------------------------------------------------------------------

function fmt(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function judgePerformance(params: {
  userRowsRead?: number;
  referenceRowsRead?: number;
  budgetRatio?: number;
  quickRatio?: number;
  datasetRows?: number;
  userTimedOut?: boolean;
  timeoutMs?: number;
}): PerformanceResult {
  const budgetRatio = params.budgetRatio ?? DEFAULT_ROWS_READ_BUDGET;
  const quickRatio = Math.min(params.quickRatio ?? DEFAULT_QUICK_RATIO, budgetRatio);
  const { userRowsRead, referenceRowsRead, datasetRows } = params;
  const size = datasetRows ? ` on ${fmt(datasetRows)} rows` : "";

  if (params.userTimedOut) {
    const secs = params.timeoutMs ? Math.round(params.timeoutMs / 1000) : undefined;
    return {
      status: "slow",
      budgetRatio,
      quickRatio,
      datasetRows,
      referenceRowsRead,
      message: `Correct, but slow: your query did not finish${secs ? ` within ${secs} s` : ""}${size}. The reference finishes easily, so your query is doing far more work than it needs.`,
    };
  }

  if (userRowsRead === undefined || referenceRowsRead === undefined || referenceRowsRead <= 0) {
    return {
      status: "not_measured",
      budgetRatio,
      quickRatio,
      datasetRows,
      userRowsRead,
      referenceRowsRead,
      message: "The speed check could not measure this query, so it does not count either way.",
    };
  }

  const ratio = Math.round((userRowsRead / referenceRowsRead) * 10) / 10;
  const big = userRowsRead >= MIN_ROWS_READ_FOR_SLOW;
  const slow = big && userRowsRead > referenceRowsRead * budgetRatio;
  const average = !slow && big && userRowsRead > referenceRowsRead * quickRatio;
  const read = `your query read ${fmt(userRowsRead)} rows${size}; the reference read ${fmt(referenceRowsRead)}`;

  return {
    status: slow ? "slow" : average ? "average" : "fast",
    userRowsRead,
    referenceRowsRead,
    ratio,
    budgetRatio,
    quickRatio,
    datasetRows,
    message: slow
      ? `Correct, but slow: ${read} (${ratio} times more; slow starts above ${budgetRatio} times).`
      : average
        ? `Average speed: ${read} (${ratio} times more). It counts fully; up to ${quickRatio} times is quick.`
        : `Quick: ${read}.`,
  };
}
