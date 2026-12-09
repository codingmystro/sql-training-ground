import { describe, expect, it } from "vitest";
import type { HistoryEvent, ProblemDefinition } from "@stg/shared";
import { recomputeUserState } from "./recompute.js";
import { buildAdaptiveSession } from "./session-builder.js";

function makeProblem(id: string, primarySkill: ProblemDefinition["primarySkill"], traps: ProblemDefinition["traps"]): ProblemDefinition {
  return {
    id,
    slug: id,
    version: 1,
    source: "curated",
    title: `Problem ${id}`,
    difficulty: "medium",
    estimatedMinutes: 15,
    primarySkill,
    secondarySkills: [],
    traps,
    track: "sql50_core",
    statementMd: "Test",
    dialectNotes: { mysql: "m", postgres: "p", keyDifferences: [] },
    hints: ["1", "2", "3"],
    schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
    ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
    testCases: [
      { id: "t1", name: "p", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
      { id: "t2", name: "h", visibility: "hidden", trapsTested: traps, seedMysql: "", seedPostgres: "" },
    ],
    gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
    reference: { mysqlSql: "SELECT 1", postgresSql: "SELECT 1", explanationMd: "e", buggyQueries: [] },
  };
}

describe("buildAdaptiveSession", () => {
  const problems = [
    makeProblem("p1", "select_filter_basics", ["empty_table"]),
    makeProblem("p2", "anti_join_missing_records", ["null_not_in"]),
    makeProblem("p3", "join_fanout_dedup", ["join_fanout"]),
    makeProblem("p4", "top_n_per_group", ["tie_breaking"]),
  ];

  it("builds balanced session prioritizing triggered traps and due SM-2 reviews with dialect flip", () => {
    const events: HistoryEvent[] = [
      {
        eventId: "e1",
        type: "submission_evaluated",
        ts: "2026-12-01T10:00:00.000Z",
        machineId: "mac",
        problemId: "p1",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 10,
        hintsUsedMaxTier: 0,
        durationSec: 40,
      },
      {
        eventId: "e2",
        type: "submission_evaluated",
        ts: "2026-12-03T10:00:00.000Z",
        machineId: "mac",
        problemId: "p2",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "WA",
        passedTests: 1,
        totalTests: 2,
        failedTestIds: ["t2"],
        triggeredTraps: ["null_not_in"],
        execTimeMs: 12,
        hintsUsedMaxTier: 0,
        durationSec: 90,
      },
    ];

    const state = recomputeUserState(problems, events, new Date("2026-12-05T10:00:00.000Z"));
    const session = buildAdaptiveSession(problems, state, { mode: "balanced", count: 3 });

    expect(session.items.length).toBe(3);
    // p2 should be picked as weakness_drill because null_not_in was hit
    expect(session.items.some((i) => i.problemId === "p2" && i.reason === "weakness_drill")).toBe(true);
    // p1 should be picked as spaced_review and flip to postgres!
    const p1Item = session.items.find((i) => i.problemId === "p1");
    expect(p1Item?.reason).toBe("spaced_review");
    expect(p1Item?.suggestedDialect).toBe("postgres");
  });

  it("never queues AI-generated (unreviewed) problems, in any mode, even when they are the only unsolved ones", () => {
    const ai = (id: string, skill: ProblemDefinition["primarySkill"], traps: ProblemDefinition["traps"]) => ({
      ...makeProblem(id, skill, traps),
      source: "ai_generated" as const,
    });
    const mixed = [
      makeProblem("c1", "select_filter_basics", ["empty_table"]),
      ai("ai1", "anti_join_missing_records", ["null_not_in"]),
      ai("ai2", "join_fanout_dedup", ["join_fanout"]),
      ai("ai3", "top_n_per_group", ["tie_breaking"]),
    ];
    // The user keeps hitting null_not_in, the trap the AI problem ai1 drills.
    const events: HistoryEvent[] = [
      {
        eventId: "e1",
        type: "submission_evaluated",
        ts: "2026-12-03T10:00:00.000Z",
        machineId: "mac",
        problemId: "c1",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "WA",
        passedTests: 1,
        totalTests: 2,
        failedTestIds: ["t2"],
        triggeredTraps: ["null_not_in"],
        execTimeMs: 12,
        hintsUsedMaxTier: 0,
        durationSec: 90,
      },
    ];
    const state = recomputeUserState(mixed, events, new Date("2026-12-05T10:00:00.000Z"));
    for (const mode of ["balanced", "weakness_drill", "spaced_review", "topic_focus"] as const) {
      const session = buildAdaptiveSession(mixed, state, { mode, count: 10, skillId: "anti_join_missing_records" });
      expect(session.items.map((i) => i.problemId).filter((id) => id.startsWith("ai"))).toEqual([]);
    }
  });
});
