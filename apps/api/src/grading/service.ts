import {
  compareTables,
  reviewQueryStyle,
  type CellValue,
  type PerformanceResult,
  type StyleReport,
  type Dialect,
  type GradingResponse,
  type ProblemDefinition,
  type QueryTableResult,
  type TestCase,
  type TestCaseGradingResult,
  type TrapTag,
  type Verdict,
} from "@stg/shared";
import { validateUserSql } from "./guardrail.js";
import type { SandboxRunner } from "./types.js";
import { runPerformanceCheck, type CachedReferencePerf } from "./performance-check.js";

const MAX_REF_CACHE_ENTRIES = 500;

export interface ExampleTablePreview {
  name: string;
  columns: string[];
  rows: CellValue[][];
}

export interface ProblemExamplePreview {
  testId: string;
  name: string;
  description?: string;
  inputTables: ExampleTablePreview[];
  output: {
    columns: string[];
    rows: CellValue[][];
  };
}

export class GradingService {
  private refCache = new Map<string, QueryTableResult>();
  private exampleCache = new Map<string, ProblemExamplePreview[]>();
  private perfRefCache = new Map<string, CachedReferencePerf>();

  constructor(
    private readonly mysqlRunner: SandboxRunner,
    private readonly pgRunner: SandboxRunner
  ) {}

  getRunner(dialect: Dialect): SandboxRunner {
    return dialect === "mysql" ? this.mysqlRunner : this.pgRunner;
  }

  clearCache(): void {
    this.refCache.clear();
    this.exampleCache.clear();
    this.perfRefCache.clear();
  }

  /**
   * Computes (and caches) LeetCode-style Example Input Tables + Expected Output Table
   * for public test cases using a real sandbox engine. Never throws if Docker is down.
   */
  async getPublicExamplePreviews(problem: ProblemDefinition): Promise<ProblemExamplePreview[]> {
    const cached = this.exampleCache.get(problem.id);
    if (cached) return cached;

    const publicTests = problem.testCases.filter((tc) => tc.visibility === "public").slice(0, 2);
    if (publicTests.length === 0) return [];

    const tableNames = problem.schemaMetadata.tables.map((t) => t.name);
    const results: ProblemExamplePreview[] = [];

    for (const tc of publicTests) {
      let preview: ProblemExamplePreview | null = null;
      for (const dialect of ["postgres", "mysql"] as const) {
        try {
          const runner = this.getRunner(dialect);
          const ddl = dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres;
          const seed = dialect === "mysql" ? tc.seedMysql : tc.seedPostgres;
          const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;

          const res = await runner.runInSandbox({
            ddl,
            seed,
            previewTables: tableNames,
            queries: [{ id: "ref", sql: refSql }],
            maxRows: 30,
          });

          const refOut = res.outcomes["ref"];
          if (res.setupOk && refOut?.ok && refOut.table) {
            const inputTables: ExampleTablePreview[] = tableNames.map((name) => {
              const t = res.inputPreview?.[name];
              return {
                name,
                columns: t?.columns ?? problem.schemaMetadata.tables.find((m) => m.name === name)?.columns.map((c) => c.name) ?? [],
                rows: (t?.rows ?? []).slice(0, 20),
              };
            });

            preview = {
              testId: tc.id,
              name: tc.name,
              description: tc.description,
              inputTables,
              output: {
                columns: refOut.table.columns,
                rows: refOut.table.rows.slice(0, 20),
              },
            };
            break;
          }
        } catch {
          // Try next dialect or gracefully skip
        }
      }

      if (preview) {
        results.push(preview);
      }
    }

    if (results.length > 0) {
      this.exampleCache.set(problem.id, results);
    }
    return results;
  }

  async grade(params: {
    problem: ProblemDefinition;
    dialect: Dialect;
    sql: string;
    mode: "run" | "submit";
    customSeed?: string;
  }): Promise<GradingResponse> {
    const { problem, dialect, sql, mode, customSeed } = params;

    const testCases: TestCase[] =
      mode === "run" && customSeed !== undefined
        ? [
            {
              id: "tc_custom",
              name: "Custom Testcase",
              visibility: "public",
              trapsTested: [],
              description: "User-defined custom seed evaluated against verified reference SQL.",
              seedMysql: customSeed,
              seedPostgres: customSeed,
            },
          ]
        : mode === "run"
          ? problem.testCases.filter((tc) => tc.visibility === "public")
          : problem.testCases;

    const guard = validateUserSql(sql, { allowDml: problem.gradingRules.allowDml });
    if (!guard.ok || !guard.cleanedSql) {
      return {
        mode,
        problemId: problem.id,
        dialect,
        verdict: "SE",
        passedTests: 0,
        totalTests: testCases.length,
        totalExecTimeMs: 0,
        triggeredTraps: [],
        testResults: testCases.map((tc) => ({
          testCaseId: tc.id,
          testCaseName: tc.name,
          visibility: tc.visibility,
          verdict: "SE",
          execTimeMs: 0,
          trapsTested: tc.trapsTested,
          description: tc.description,
          errorMessage: guard.error || "Invalid SQL query.",
        })),
      };
    }

    const userSql = guard.cleanedSql;
    const testResults = await this.evaluateWithConcurrency(
      testCases,
      3,
      (tc) => this.evaluateSingleTestCase(problem, tc, dialect, userSql)
    );

    let passedTests = 0;
    let totalExecTimeMs = 0;
    const triggeredTrapSet = new Set<TrapTag>();
    let overallVerdict: Verdict = "AC";

    const priority: Record<Verdict, number> = {
      AC: 0,
      WA: 1,
      TLE: 2,
      RE: 3,
      SE: 4,
    };

    for (const r of testResults) {
      totalExecTimeMs += r.execTimeMs;
      if (r.verdict === "AC") {
        passedTests++;
      } else {
        if (priority[r.verdict] > priority[overallVerdict]) {
          overallVerdict = r.verdict;
        }
        for (const trap of r.trapsTested) {
          triggeredTrapSet.add(trap);
        }
      }
    }

    let performance: PerformanceResult | undefined;
    let style: StyleReport | undefined;
    if (mode === "submit" && overallVerdict === "AC") {
      const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;
      style = reviewQueryStyle({ userSql, referenceSql: refSql });

      if (problem.performance) {
        const cacheKey = `${problem.id}:${problem.version}:${dialect}`;
        const perf = await runPerformanceCheck({
          problem,
          dialect,
          userSql,
          runner: this.getRunner(dialect),
          cachedReference: this.perfRefCache.get(cacheKey),
          onReference: (ref) => this.perfRefCache.set(cacheKey, ref),
        });
        performance = perf.result;
        if (perf.wrongOnBigData) {
          // The big dataset is one more hidden test: wrong rows there are a wrong answer.
          testResults.push(perf.wrongOnBigData);
          overallVerdict = "WA";
          style = undefined;
        }
      }
    }

    return {
      mode,
      problemId: problem.id,
      dialect,
      verdict: overallVerdict,
      passedTests,
      totalTests: testResults.length,
      totalExecTimeMs,
      triggeredTraps: Array.from(triggeredTrapSet),
      testResults,
      ...(performance ? { performance } : {}),
      ...(style ? { style } : {}),
    };
  }

  private async evaluateSingleTestCase(
    problem: ProblemDefinition,
    tc: TestCase,
    dialect: Dialect,
    userSql: string
  ): Promise<TestCaseGradingResult> {
    const runner = this.getRunner(dialect);
    const ddl = dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres;
    const seed = dialect === "mysql" ? tc.seedMysql : tc.seedPostgres;
    const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;
    const isCustom = tc.id === "tc_custom";
    const cacheKey = `${problem.id}:${problem.version}:${dialect}:${tc.id}`;

    const cachedRef = isCustom ? undefined : this.refCache.get(cacheKey);
    const queries = cachedRef
      ? [{ id: "user", sql: userSql }]
      : [
          { id: "ref", sql: refSql },
          { id: "user", sql: userSql },
        ];

    const previewTables = problem.schemaMetadata.tables.map((t) => t.name);
    const sandboxRes = await runner.runInSandbox({
      ddl,
      seed,
      queries,
      previewTables,
    });

    if (!sandboxRes.setupOk) {
      return {
        testCaseId: tc.id,
        testCaseName: tc.name,
        visibility: tc.visibility,
        verdict: "RE",
        execTimeMs: 0,
        trapsTested: tc.trapsTested,
        description: tc.description,
        errorMessage: `Sandbox setup error: ${sandboxRes.setupError ?? "unknown error"}`,
      };
    }

    let expectedTable = cachedRef;
    if (!expectedTable) {
      const refOutcome = sandboxRes.outcomes.ref;
      if (!refOutcome || !refOutcome.ok || !refOutcome.table) {
        return {
          testCaseId: tc.id,
          testCaseName: tc.name,
          visibility: tc.visibility,
          verdict: "RE",
          execTimeMs: 0,
          trapsTested: tc.trapsTested,
          description: tc.description,
          errorMessage: `Reference solution failed on this test case: ${refOutcome?.errorMessage ?? "unknown"}`,
        };
      }
      expectedTable = refOutcome.table;
      if (!isCustom) {
        this.setRefCache(cacheKey, expectedTable);
      }
    }

    const userOutcome = sandboxRes.outcomes.user;
    if (!userOutcome) {
      return {
        testCaseId: tc.id,
        testCaseName: tc.name,
        visibility: tc.visibility,
        verdict: "RE",
        execTimeMs: 0,
        trapsTested: tc.trapsTested,
        description: tc.description,
        errorMessage: "No execution result returned for query.",
      };
    }

    // Decide whether to attach inputPreview (always for public; for failed small hidden tests <= 20 rows total)
    const shouldIncludePreview = (passed: boolean): boolean => {
      if (tc.visibility === "public") return true;
      if (passed || !sandboxRes.inputPreview) return false;
      const totalPreviewRows = Object.values(sandboxRes.inputPreview).reduce(
        (acc, t) => acc + t.rows.length,
        0
      );
      return totalPreviewRows <= 25;
    };

    if (!userOutcome.ok || !userOutcome.table) {
      return {
        testCaseId: tc.id,
        testCaseName: tc.name,
        visibility: tc.visibility,
        verdict: userOutcome.verdict ?? "RE",
        execTimeMs: userOutcome.execTimeMs,
        trapsTested: tc.trapsTested,
        description: tc.description,
        errorMessage: userOutcome.errorMessage,
        inputPreview: shouldIncludePreview(false) ? sandboxRes.inputPreview : undefined,
      };
    }

    const diff = compareTables({
      expectedColumns: expectedTable.columns,
      expectedRows: expectedTable.rows,
      actualColumns: userOutcome.table.columns,
      actualRows: userOutcome.table.rows,
      rules: problem.gradingRules,
    });

    return {
      testCaseId: tc.id,
      testCaseName: tc.name,
      visibility: tc.visibility,
      verdict: diff.passed ? "AC" : "WA",
      execTimeMs: userOutcome.execTimeMs,
      trapsTested: tc.trapsTested,
      description: tc.description,
      diff,
      inputPreview: shouldIncludePreview(diff.passed) ? sandboxRes.inputPreview : undefined,
    };
  }

  private setRefCache(key: string, table: QueryTableResult): void {
    if (this.refCache.size >= MAX_REF_CACHE_ENTRIES) {
      const oldestKey = this.refCache.keys().next().value;
      if (oldestKey) this.refCache.delete(oldestKey);
    }
    this.refCache.set(key, table);
  }

  private async evaluateWithConcurrency<T, R>(
    items: T[],
    limit: number,
    fn: (item: T) => Promise<R>
  ): Promise<R[]> {
    const results = new Array<R>(items.length);
    let nextIdx = 0;

    async function worker(): Promise<void> {
      while (nextIdx < items.length) {
        const idx = nextIdx++;
        results[idx] = await fn(items[idx]!);
      }
    }

    const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }
}
