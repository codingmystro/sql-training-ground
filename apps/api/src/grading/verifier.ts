import {
  compareTables,
  ProblemDefinitionSchema,
  type Dialect,
  type ProblemDefinition,
  type QueryTableResult,
} from "@stg/shared";
import type { SandboxRunner } from "./types.js";

/**
 * Every problem must prove its tests reject at least this many distinct, realistic mistakes.
 * One buggy query only proves that a single kind of mistake is caught.
 */
export const MIN_BUGGY_QUERIES = 2;

export interface VerificationStageReport {
  stage: "schema_and_seed" | "cross_dialect_parity" | "mutation_check";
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

  return {
    problemId: problem.id,
    slug: problem.slug,
    passed: stage1.passed && stage2.passed && stage3.passed,
    stages: [stage1, stage2, stage3],
    durationMs: Math.round(performance.now() - start),
  };
}
