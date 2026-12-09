import {
  compareTables,
  judgePerformance,
  mysqlRowsRead,
  pgRowsRead,
  type Dialect,
  type PerformanceResult,
  type ProblemDefinition,
  type QueryTableResult,
  type TestCaseGradingResult,
} from "@stg/shared";
import type { SandboxRunner } from "./types.js";

/** Per-query limit on the big dataset. Generous: the reference must finish easily. */
export const PERF_QUERY_TIMEOUT_MS = 10_000;
/** Big-dataset results are compared in full, so allow far more rows than a normal run. */
const PERF_MAX_ROWS = 300_000;

export const BIG_DATA_TEST_ID = "tc_perf_big_data";

export interface CachedReferencePerf {
  table: QueryTableResult;
  rowsRead: number;
  execTimeMs?: number;
}

export interface PerformanceCheckOutcome {
  result: PerformanceResult;
  /** Present when the learner's rows differ from the reference on the big dataset. */
  wrongOnBigData?: TestCaseGradingResult;
}

export function explainSql(dialect: Dialect, sql: string): string {
  return dialect === "postgres" ? `EXPLAIN (ANALYZE, FORMAT JSON) ${sql}` : `EXPLAIN ANALYZE ${sql}`;
}

export function rowsReadFromExplain(dialect: Dialect, table: QueryTableResult | undefined): number | undefined {
  const cell = table?.rows[0]?.[0];
  if (cell === undefined || cell === null) return undefined;
  if (dialect === "postgres") return pgRowsRead(cell);
  // MySQL returns the whole tree in one cell; some drivers split it across rows.
  const text = (table?.rows ?? []).map((r) => String(r[0] ?? "")).join("\n");
  return mysqlRowsRead(text);
}

/**
 * Runs the learner's query on the problem's big dataset (only called after every normal
 * test passed). Checks the rows again, then compares rows read with the reference.
 */
export async function runPerformanceCheck(params: {
  problem: ProblemDefinition;
  dialect: Dialect;
  userSql: string;
  runner: SandboxRunner;
  cachedReference?: CachedReferencePerf;
  onReference?: (ref: CachedReferencePerf) => void;
}): Promise<PerformanceCheckOutcome> {
  const { problem, dialect, userSql, runner, cachedReference, onReference } = params;
  const spec = problem.performance;
  if (!spec) {
    return { result: judgePerformance({}) };
  }
  const budgetRatio = spec.maxRowsReadRatio;
  const quickRatio = spec.quickRowsReadRatio;
  const datasetRows = spec.datasetRows;
  const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;

  const queries = [
    ...(cachedReference
      ? []
      : [
          { id: "ref", sql: refSql, timeoutMs: PERF_QUERY_TIMEOUT_MS },
          { id: "ref_plan", sql: explainSql(dialect, refSql), timeoutMs: PERF_QUERY_TIMEOUT_MS, onlyIfOk: "ref" },
        ]),
    { id: "user", sql: userSql, timeoutMs: PERF_QUERY_TIMEOUT_MS },
    { id: "user_plan", sql: explainSql(dialect, userSql), timeoutMs: PERF_QUERY_TIMEOUT_MS, onlyIfOk: "user" },
  ];

  const res = await runner.runInSandbox({
    ddl: dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres,
    seed: dialect === "mysql" ? spec.seedMysql : spec.seedPostgres,
    queries,
    maxRows: PERF_MAX_ROWS,
  });

  const notMeasured = (why: string): PerformanceCheckOutcome => ({
    result: { ...judgePerformance({ budgetRatio, quickRatio, datasetRows }), message: `The speed check could not run (${why}), so it does not count either way.` },
  });

  if (!res.setupOk) return notMeasured(`big dataset setup failed: ${res.setupError ?? "unknown"}`);

  let reference = cachedReference;
  if (!reference) {
    const refOut = res.outcomes.ref;
    const refRows = rowsReadFromExplain(dialect, res.outcomes.ref_plan?.table);
    if (!refOut?.ok || !refOut.table || refRows === undefined) {
      return notMeasured("the reference did not run on the big dataset");
    }
    reference = { table: refOut.table, rowsRead: refRows, execTimeMs: refOut.execTimeMs };
    onReference?.(reference);
  }

  const userOut = res.outcomes.user;
  if (!userOut?.ok || !userOut.table) {
    if (userOut?.verdict === "TLE") {
      return {
        result: judgePerformance({
          userTimedOut: true,
          timeoutMs: PERF_QUERY_TIMEOUT_MS,
          referenceRowsRead: reference.rowsRead,
          budgetRatio,
          quickRatio,
          datasetRows,
        }),
      };
    }
    return notMeasured(userOut?.errorMessage ?? "your query failed on the big dataset");
  }

  if (!reference.table.truncated && !userOut.table.truncated) {
    const diff = compareTables({
      expectedColumns: reference.table.columns,
      expectedRows: reference.table.rows,
      actualColumns: userOut.table.columns,
      actualRows: userOut.table.rows,
      rules: problem.gradingRules,
    });
    if (!diff.passed) {
      return {
        result: {
          ...judgePerformance({ budgetRatio, quickRatio, datasetRows }),
          message: "Your rows differ from the reference on the big dataset, so speed was not judged.",
        },
        wrongOnBigData: {
          testCaseId: BIG_DATA_TEST_ID,
          testCaseName: "Large dataset (hidden)",
          visibility: "hidden",
          verdict: "WA",
          execTimeMs: userOut.execTimeMs,
          trapsTested: [],
          description: spec.description,
          diff: { ...diff, rows: diff.rows.slice(0, 20), truncatedDiff: diff.rows.length > 20 || diff.truncatedDiff },
        },
      };
    }
  }

  const userRows = rowsReadFromExplain(dialect, res.outcomes.user_plan?.table);
  if (userRows === undefined && res.outcomes.user_plan?.verdict === "TLE") {
    return {
      result: judgePerformance({
        userTimedOut: true,
        timeoutMs: PERF_QUERY_TIMEOUT_MS,
        referenceRowsRead: reference.rowsRead,
        budgetRatio,
        quickRatio,
        datasetRows,
      }),
    };
  }
  return {
    result: {
      ...judgePerformance({
        userRowsRead: userRows,
        referenceRowsRead: reference.rowsRead,
        budgetRatio,
        quickRatio,
        datasetRows,
      }),
      userMs: userOut.execTimeMs,
      referenceMs: reference.execTimeMs,
    },
  };
}
