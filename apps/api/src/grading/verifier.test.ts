import { describe, expect, it } from "vitest";
import type { SandboxRunParams, SandboxRunResult, SandboxRunner } from "./types.js";
import { MIN_BUGGY_QUERIES, verifyProblem } from "./verifier.js";

// Reference returns [[1]] everywhere; any query containing "BUGGY" returns 0 rows (so it is caught).
const runner: SandboxRunner = {
  checkHealth: async () => ({ ok: true, version: "mock" }),
  sweepOrphans: async () => 0,
  close: async () => undefined,
  runInSandbox: async (params: SandboxRunParams): Promise<SandboxRunResult> => {
    const outcomes: SandboxRunResult["outcomes"] = {};
    for (const q of params.queries) {
      const rows = q.sql.includes("BUGGY") ? [] : [[1]];
      outcomes[q.id] = { id: q.id, ok: true, execTimeMs: 1, table: { columns: ["id"], rows, execTimeMs: 1 } };
    }
    return { setupOk: true, outcomes };
  },
};

function problemWithBuggyCount(n: number) {
  return {
    id: "p",
    slug: "p",
    version: 1,
    source: "curated",
    title: "P",
    difficulty: "easy",
    estimatedMinutes: 5,
    primarySkill: "select_filter_basics",
    secondarySkills: [],
    traps: ["empty_table"],
    track: "sql50_core",
    statementMd: "Return ids.",
    dialectNotes: { mysql: "m", postgres: "p", keyDifferences: [] },
    hints: ["1?", "2", "3"],
    schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
    ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
    testCases: [
      { id: "tc_pub", name: "Pub", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
      { id: "tc_hid", name: "Hid", visibility: "hidden", trapsTested: [], seedMysql: "", seedPostgres: "" },
    ],
    gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
    reference: {
      mysqlSql: "SELECT 1 AS id",
      postgresSql: "SELECT 1 AS id",
      explanationMd: "e",
      buggyQueries: Array.from({ length: n }, (_, i) => ({
        label: `bug ${i}`,
        dialect: "both",
        sql: `SELECT /* BUGGY ${i} */ 1 AS id`,
        trapTag: "empty_table",
        mustFailTestIds: ["tc_pub"],
      })),
    },
  };
}

describe("verifyProblem buggy-query floor", () => {
  it("requires at least 2 buggy queries", () => {
    expect(MIN_BUGGY_QUERIES).toBe(2);
  });

  it.each([0, 1])("fails stage 3 with %i buggy queries", async (n) => {
    const report = await verifyProblem(problemWithBuggyCount(n), { mysql: runner, postgres: runner });
    expect(report.passed).toBe(false);
    const stage3 = report.stages.find((s) => s.stage === "mutation_check");
    expect(stage3?.errors.some((e) => e.includes("at least 2 buggyQueries"))).toBe(true);
  });

  it("passes with 2 buggy queries that are both caught", async () => {
    const report = await verifyProblem(problemWithBuggyCount(2), { mysql: runner, postgres: runner });
    expect(report.passed).toBe(true);
  });
});
