import {
  compareTables,
  reviewQueryStyle,
  STYLE_RULE_IDS,
  ProblemDefinitionSchema,
  type Dialect,
  type ProblemDefinition,
  type QueryTableResult,
} from "@stg/shared";
import type { SandboxRunner } from "./types.js";
import { runPerformanceCheck, type CachedReferencePerf } from "./performance-check.js";

/**
 * Every problem must prove its tests reject at least this many distinct, realistic mistakes.
 * One buggy query only proves that a single kind of mistake is caught.
 */
export const MIN_BUGGY_QUERIES = 2;

export interface VerificationStageReport {
  stage: "schema_and_seed" | "cross_dialect_parity" | "mutation_check" | "performance_check" | "tidy_check";
  passed: boolean;
  errors: string[];
  details: string[];
}

export interface ProblemVerificationResult {
  problemId: string;
  slug: string;
  passed: boolean;
  stages: VerificationStageReport[];
  durationMs: number;
}

/**
 * 3-Stage Auto-Verification Pipeline (used by both Curriculum CLI and Phase 3 AI Generator):
 * Stage 1: Zod schema + DDL & Seed execution on real MySQL 8 and PostgreSQL 16 across all test cases.
 * Stage 2: Cross-dialect parity check — output(ref_mysql) === output(ref_postgres) on 100% test cases.
 * Stage 3: Mutation / Trap strength check — each buggyQuery must fail its designated mustFailTestIds.
 */
export async function verifyProblem(
  rawProblem: unknown,
  runners: { mysql: SandboxRunner; postgres: SandboxRunner }
): Promise<ProblemVerificationResult> {
  const start = performance.now();
  const parsed = ProblemDefinitionSchema.safeParse(rawProblem);
  if (!parsed.success) {
    return {
      problemId: (rawProblem as { id?: string })?.id ?? "unknown",
      slug: (rawProblem as { slug?: string })?.slug ?? "unknown",
      passed: false,
      durationMs: Math.round(performance.now() - start),
      stages: [
        {
          stage: "schema_and_seed",
          passed: false,
          errors: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`),
          details: [],
        },
      ],
    };
  }

  const problem: ProblemDefinition = parsed.data;
  const stage1: VerificationStageReport = {
    stage: "schema_and_seed",
    passed: true,
    errors: [],
    details: [],
  };
  const stage2: VerificationStageReport = {
    stage: "cross_dialect_parity",
    passed: true,
    errors: [],
    details: [],
  };
  const stage3: VerificationStageReport = {
    stage: "mutation_check",
    passed: true,
    errors: [],
    details: [],
  };

  const expectedByTestId = new Map<string, QueryTableResult>();

  // Stage 1 & Stage 2: Execute DDL + Seed + Reference SQL on BOTH real engines for every test case
  for (const tc of problem.testCases) {
    const [mysqlRes, pgRes] = await Promise.all([
      runners.mysql.runInSandbox({
        ddl: problem.ddl.mysql,
        seed: tc.seedMysql,
        queries: [{ id: "ref", sql: problem.reference.mysqlSql }],
      }),
      runners.postgres.runInSandbox({
        ddl: problem.ddl.postgres,
        seed: tc.seedPostgres,
        queries: [{ id: "ref", sql: problem.reference.postgresSql }],
      }),
    ]);

    if (!mysqlRes.setupOk) {
      stage1.passed = false;
      stage1.errors.push(`[${tc.id}] MySQL DDL/seed failed: ${mysqlRes.setupError}`);
    }
    if (!pgRes.setupOk) {
      stage1.passed = false;
      stage1.errors.push(`[${tc.id}] Postgres DDL/seed failed: ${pgRes.setupError}`);
    }

    if (!mysqlRes.setupOk || !pgRes.setupOk) continue;
    stage1.details.push(`[${tc.id}] DDL & seed valid on MySQL 8 & PG 16`);

    const mysqlRef = mysqlRes.outcomes.ref;
    const pgRef = pgRes.outcomes.ref;

    if (!mysqlRef?.ok || !mysqlRef.table) {
      stage2.passed = false;
      stage2.errors.push(`[${tc.id}] ref_mysql failed: ${mysqlRef?.errorMessage ?? "unknown"}`);
      continue;
    }
    if (!pgRef?.ok || !pgRef.table) {
      stage2.passed = false;
      stage2.errors.push(`[${tc.id}] ref_postgres failed: ${pgRef?.errorMessage ?? "unknown"}`);
      continue;
    }

    const parityDiff = compareTables({
      expectedColumns: mysqlRef.table.columns,
      expectedRows: mysqlRef.table.rows,
      actualColumns: pgRef.table.columns,
      actualRows: pgRef.table.rows,
      rules: problem.gradingRules,
      crossDialectBool: true,
    });

    if (!parityDiff.passed) {
      stage2.passed = false;
      stage2.errors.push(
        `[${tc.id}] Cross-dialect parity mismatch (${parityDiff.reason}): ${parityDiff.message}`
      );
    } else {
      expectedByTestId.set(tc.id, mysqlRef.table);
      stage2.details.push(
        `[${tc.id}] MySQL == Postgres (${mysqlRef.table.rows.length} rows, ${mysqlRef.table.columns.length} cols)`
      );
    }
  }

  // Sanity check: at least 1 public test case produces non-empty output
  const publicTests = problem.testCases.filter((tc) => tc.visibility === "public");
  const hasNonEmptyPublic = publicTests.some(
    (tc) => (expectedByTestId.get(tc.id)?.rows.length ?? 0) > 0
  );
  if (stage1.passed && stage2.passed && !hasNonEmptyPublic) {
    stage2.passed = false;
    stage2.errors.push("All public test cases produced 0 rows — add at least one non-empty public example.");
  }

  // Stage 3: Mutation / Trap strength verification
  if (stage1.passed && stage2.passed) {
    if (problem.reference.buggyQueries.length < MIN_BUGGY_QUERIES) {
      stage3.passed = false;
      stage3.errors.push(
        `Problem must define at least ${MIN_BUGGY_QUERIES} buggyQueries to verify hidden test strength (found ${problem.reference.buggyQueries.length}).`
      );
    }

    for (const buggy of problem.reference.buggyQueries) {
      const dialects: Dialect[] =
        buggy.dialect === "both" ? ["mysql", "postgres"] : [buggy.dialect];

      for (const dialect of dialects) {
        const runner = dialect === "mysql" ? runners.mysql : runners.postgres;
        for (const targetTestId of buggy.mustFailTestIds) {
          const tc = problem.testCases.find((t) => t.id === targetTestId);
          if (!tc) {
            stage3.passed = false;
            stage3.errors.push(
              `Buggy query "${buggy.label}" references missing testCaseId "${targetTestId}".`
            );
            continue;
          }
          const expected = expectedByTestId.get(tc.id);
          if (!expected) continue;

          const runRes = await runner.runInSandbox({
            ddl: dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres,
            seed: dialect === "mysql" ? tc.seedMysql : tc.seedPostgres,
            queries: [{ id: "buggy", sql: buggy.sql }],
          });
          const out = runRes.outcomes.buggy;

          // A buggy query can fail via WA or runtime error (e.g. division by zero / strict group by)
          if (out?.ok && out.table) {
            const diff = compareTables({
              expectedColumns: expected.columns,
              expectedRows: expected.rows,
              actualColumns: out.table.columns,
              actualRows: out.table.rows,
              rules: problem.gradingRules,
              crossDialectBool: true,
            });
            if (diff.passed) {
              stage3.passed = false;
              stage3.errors.push(
                `Mutation check FAILED: buggy query "${buggy.label}" (${dialect}) unexpectedly PASSED test "${tc.id}"!`
              );
            } else {
              stage3.details.push(
                `Buggy "${buggy.label}" (${dialect}) caught by "${tc.id}" (WA: ${diff.reason})`
              );
            }
          } else {
            // Failed with RE/SE/TLE — also counts as caught unless accidental syntax typo
            if (out?.verdict === "SE") {
              stage3.passed = false;
              stage3.errors.push(
                `Buggy query "${buggy.label}" (${dialect}) has a SQL syntax error instead of a logical/runtime trap: ${out.errorMessage}`
              );
            } else {
              stage3.details.push(
                `Buggy "${buggy.label}" (${dialect}) caught by "${tc.id}" (${out?.verdict ?? "RE"})`
              );
            }
          }
        }
      }
    }
  }

  const stages = [stage1, stage2, stage3];
  if (problem.performance && stage1.passed && stage2.passed) {
    stages.push(await verifyPerformance(problem, runners, expectedByTestId));
  }
  if (problem.tidy && stage1.passed && stage2.passed) {
    stages.push(await verifyTidy(problem, runners, expectedByTestId));
  }

  return {
    problemId: problem.id,
    slug: problem.slug,
    passed: stages.every((s) => s.passed),
    stages,
    durationMs: Math.round(performance.now() - start),
  };
}

/**
 * Stage 4 (only for problems with a speed check):
 * - the big dataset loads on both engines and the reference gives the same rows on both;
 * - the reference is judged "fast" against itself (sanity check of the measurement);
 * - every slowQuery is CORRECT on all normal tests (otherwise it would be a buggy query)
 *   and is judged "slow" on the big dataset, on every dialect it targets;
 * - every fastQuery (another reasonable right answer) is correct and judged "fast".
 */
async function verifyPerformance(
  problem: ProblemDefinition,
  runners: { mysql: SandboxRunner; postgres: SandboxRunner },
  expectedByTestId: Map<string, QueryTableResult>
): Promise<VerificationStageReport> {
  const stage: VerificationStageReport = { stage: "performance_check", passed: true, errors: [], details: [] };
  const spec = problem.performance!;
  const refs: Partial<Record<Dialect, CachedReferencePerf>> = {};

  for (const dialect of ["mysql", "postgres"] as const) {
    const runner = dialect === "mysql" ? runners.mysql : runners.postgres;
    const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;
    const self = await runPerformanceCheck({
      problem,
      dialect,
      userSql: refSql,
      runner,
      onReference: (r) => (refs[dialect] = r),
    });
    if (self.result.status !== "fast" || !refs[dialect]) {
      stage.passed = false;
      stage.errors.push(`[${dialect}] reference on the big dataset: ${self.result.message}`);
    } else {
      stage.details.push(`[${dialect}] reference reads ${refs[dialect]!.rowsRead} rows on the big dataset`);
    }
  }

  const my = refs.mysql?.table;
  const pg = refs.postgres?.table;
  if (my && pg) {
    if (my.truncated || pg.truncated) {
      stage.passed = false;
      stage.errors.push("Reference output on the big dataset is too large to compare; shrink the dataset or the output.");
    } else {
      const parity = compareTables({
        expectedColumns: my.columns,
        expectedRows: my.rows,
        actualColumns: pg.columns,
        actualRows: pg.rows,
        rules: problem.gradingRules,
        crossDialectBool: true,
      });
      if (!parity.passed) {
        stage.passed = false;
        stage.errors.push(`Big dataset: MySQL and PostgreSQL references disagree (${parity.reason}): ${parity.message}`);
      } else {
        stage.details.push(`Big dataset: MySQL == Postgres (${my.rows.length} rows)`);
      }
    }
  }
  if (!stage.passed) return stage;

  const candidates = [
    ...spec.slowQueries.map((q) => ({ ...q, expect: "slow" as const })),
    ...spec.fastQueries.map((q) => ({ ...q, expect: "fast" as const })),
  ];
  for (const slow of candidates) {
    const kind = slow.expect === "slow" ? "Slow" : "Fast";
    const dialects: Dialect[] = slow.dialect === "both" ? ["mysql", "postgres"] : [slow.dialect];
    for (const dialect of dialects) {
      const runner = dialect === "mysql" ? runners.mysql : runners.postgres;
      let correct = true;
      for (const tc of problem.testCases) {
        const expected = expectedByTestId.get(tc.id);
        if (!expected) continue;
        const run = await runner.runInSandbox({
          ddl: dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres,
          seed: dialect === "mysql" ? tc.seedMysql : tc.seedPostgres,
          queries: [{ id: "slow", sql: slow.sql }],
        });
        const out = run.outcomes.slow;
        const ok =
          out?.ok &&
          out.table &&
          compareTables({
            expectedColumns: expected.columns,
            expectedRows: expected.rows,
            actualColumns: out.table.columns,
            actualRows: out.table.rows,
            rules: problem.gradingRules,
            crossDialectBool: true,
          }).passed;
        if (!ok) {
          correct = false;
          stage.passed = false;
          stage.errors.push(
            `${kind} query "${slow.label}" (${dialect}) is not correct on "${tc.id}" (${out?.errorMessage ?? "wrong rows"}); it must be a right answer.`
          );
          break;
        }
      }
      if (!correct) continue;

      const perf = await runPerformanceCheck({
        problem,
        dialect,
        userSql: slow.sql,
        runner,
        cachedReference: refs[dialect],
      });
      if (perf.wrongOnBigData) {
        stage.passed = false;
        stage.errors.push(`${kind} query "${slow.label}" (${dialect}) gives different rows on the big dataset.`);
      } else if (perf.result.status !== slow.expect) {
        stage.passed = false;
        stage.errors.push(`${kind} query "${slow.label}" (${dialect}) was judged "${perf.result.status}": ${perf.result.message}`);
      } else {
        stage.details.push(`${kind} "${slow.label}" (${dialect}) judged ${slow.expect}: ${perf.result.message}`);
      }
    }
  }
  return stage;
}

/**
 * Stage 5 (only for "tidy this query" lessons):
 * - the starter query is a RIGHT answer on every test, on both engines (the lesson is
 *   about readability, never about fixing a bug);
 * - its neatness review lists every rule in targetRules, and the reference has no notes.
 */
async function verifyTidy(
  problem: ProblemDefinition,
  runners: { mysql: SandboxRunner; postgres: SandboxRunner },
  expectedByTestId: Map<string, QueryTableResult>
): Promise<VerificationStageReport> {
  const stage: VerificationStageReport = { stage: "tidy_check", passed: true, errors: [], details: [] };
  const tidy = problem.tidy!;
  const known = new Set<string>(STYLE_RULE_IDS);
  for (const r of tidy.targetRules) {
    if (!known.has(r)) {
      stage.passed = false;
      stage.errors.push(`Unknown target rule "${r}".`);
    }
  }

  for (const dialect of ["mysql", "postgres"] as const) {
    const runner = dialect === "mysql" ? runners.mysql : runners.postgres;
    const refSql = dialect === "mysql" ? problem.reference.mysqlSql : problem.reference.postgresSql;

    const refReview = reviewQueryStyle({ userSql: refSql, referenceSql: refSql });
    if (refReview.notes.length > 0) {
      stage.passed = false;
      stage.errors.push(`[${dialect}] reference is not neat against itself.`);
    }
    const review = reviewQueryStyle({ userSql: tidy.starterSql, referenceSql: refSql });
    const found = new Set<string>(review.notes.map((n) => n.rule));
    for (const r of tidy.targetRules) {
      if (!found.has(r)) {
        stage.passed = false;
        stage.errors.push(`[${dialect}] starter does not trigger "${r}" (got: ${[...found].join(", ") || "none"}).`);
      }
    }

    for (const tc of problem.testCases) {
      const expected = expectedByTestId.get(tc.id);
      if (!expected) continue;
      const run = await runner.runInSandbox({
        ddl: dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres,
        seed: dialect === "mysql" ? tc.seedMysql : tc.seedPostgres,
        queries: [{ id: "starter", sql: tidy.starterSql }],
      });
      const out = run.outcomes.starter;
      const ok =
        out?.ok &&
        out.table &&
        compareTables({
          expectedColumns: expected.columns,
          expectedRows: expected.rows,
          actualColumns: out.table.columns,
          actualRows: out.table.rows,
          rules: problem.gradingRules,
          crossDialectBool: true,
        }).passed;
      if (!ok) {
        stage.passed = false;
        stage.errors.push(`[${dialect}] starter query is wrong on "${tc.id}" (${out?.errorMessage ?? "rows differ"}).`);
      }
    }
    if (stage.passed) stage.details.push(`[${dialect}] starter correct; notes: ${[...found].join(", ")}`);
  }
  return stage;
}
