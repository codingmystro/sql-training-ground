import { describe, expect, it } from "vitest";
import type { HistoryEvent, ProblemDefinition } from "@stg/shared";
import { recomputeUserState } from "./recompute.js";

const mockProblem: ProblemDefinition = {
  id: "cur_001",
  slug: "test-problem",
  version: 1,
  source: "curated",
  title: "Test Problem",
  difficulty: "easy",
  estimatedMinutes: 10,
  primarySkill: "anti_join_missing_records",
  secondarySkills: ["null_three_valued_logic"],
  traps: ["null_not_in", "empty_table"],
  track: "sql50_core",
  statementMd: "Find customers without orders.",
  dialectNotes: { mysql: "MySQL note", postgres: "PG note", keyDifferences: [] },
  hints: ["h1", "h2", "h3"],
  schemaMetadata: {
    tables: [{ name: "users", columns: [{ name: "id", type: "INT", nullable: false }] }],
  },
  ddl: { mysql: "CREATE TABLE users (id INT);", postgres: "CREATE TABLE users (id INT);" },
  testCases: [
    { id: "t1", name: "Public", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
    { id: "t2", name: "Hidden", visibility: "hidden", trapsTested: ["null_not_in"], seedMysql: "", seedPostgres: "" },
  ],
  gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
  reference: {
    mysqlSql: "SELECT id FROM users",
    postgresSql: "SELECT id FROM users",
    explanationMd: "Select ids",
    buggyQueries: [],
  },
};

describe("recomputeUserState", () => {
  it("tracks dual-dialect solves, trap hits, streak, and skill mastery from JSONL events", () => {
    const events: HistoryEvent[] = [
      {
        eventId: "01A",
        type: "submission_evaluated",
        ts: "2026-12-07T10:00:00.000Z",
        machineId: "macbook",
        problemId: "cur_001",
        dialect: "mysql",
        sql: "SELECT id FROM users WHERE id NOT IN (SELECT user_id FROM orders)",
        verdict: "WA",
        passedTests: 1,
        totalTests: 2,
        failedTestIds: ["t2"],
        triggeredTraps: ["null_not_in"],
        execTimeMs: 12,
        hintsUsedMaxTier: 0,
        durationSec: 120,
      },
      {
        eventId: "01B",
        type: "submission_evaluated",
        ts: "2026-12-07T10:05:00.000Z",
        machineId: "win-pc",
        problemId: "cur_001",
        dialect: "mysql",
        sql: "SELECT id FROM users",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 10,
        hintsUsedMaxTier: 0,
        durationSec: 180,
      },
      {
        eventId: "01C",
        type: "submission_evaluated",
        ts: "2026-12-08T09:00:00.000Z",
        machineId: "macbook",
        problemId: "cur_001",
        dialect: "postgres",
        sql: "SELECT id FROM users",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 8,
        hintsUsedMaxTier: 0,
        durationSec: 60,
      },
    ];

    const state = recomputeUserState([mockProblem], events, new Date("2026-12-08T12:00:00.000Z"));
    expect(state.kpis.solvedMysqlCount).toBe(1);
    expect(state.kpis.solvedPostgresCount).toBe(1);
    expect(state.kpis.solvedBothCount).toBe(1);
    expect(state.kpis.streakDays).toBe(2);

    const nullTrap = state.trapStats.find((t) => t.trapId === "null_not_in");
    expect(nullTrap?.hits).toBe(1);
    expect(nullTrap?.exposures).toBe(3);

    const skill = state.skillMastery.find((s) => s.skillId === "anti_join_missing_records");
    expect(skill?.masteryScore).toBeGreaterThan(50);
  });

  it("flags needsIndependentRetry after viewing solution and clears it on later independent AC", () => {
    const assistedEvents: HistoryEvent[] = [
      {
        eventId: "02A",
        type: "solution_viewed",
        ts: "2026-12-08T10:00:00.000Z",
        machineId: "macbook",
        problemId: "cur_001",
        dialect: "mysql",
      },
      {
        eventId: "02B",
        type: "submission_evaluated",
        ts: "2026-12-08T10:05:00.000Z",
        machineId: "macbook",
        problemId: "cur_001",
        dialect: "mysql",
        sql: "SELECT id FROM users",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 9,
        hintsUsedMaxTier: 0,
        durationSec: 60,
      },
    ];

    const assistedState = recomputeUserState([mockProblem], assistedEvents, new Date("2026-12-08T12:00:00.000Z"));
    expect(assistedState.problemProgress["cur_001"]?.viewedSolution).toBe(true);
    expect(assistedState.problemProgress["cur_001"]?.needsIndependentRetry).toBe(true);

    // Solving independently next day without viewing solution clears the retry flag
    const laterIndependentEvents: HistoryEvent[] = [
      ...assistedEvents,
      {
        eventId: "02C",
        type: "submission_evaluated",
        ts: "2026-12-09T10:00:00.000Z",
        machineId: "macbook",
        problemId: "cur_001",
        dialect: "mysql",
        sql: "SELECT id FROM users",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 8,
        hintsUsedMaxTier: 0,
        durationSec: 45,
      },
    ];

    const masteredState = recomputeUserState([mockProblem], laterIndependentEvents, new Date("2026-12-09T12:00:00.000Z"));
    expect(masteredState.problemProgress["cur_001"]?.needsIndependentRetry).toBe(false);
  });
});

describe("speed check progress", () => {
  const base = {
    type: "submission_evaluated" as const,
    machineId: "mac",
    problemId: "cur_001",
    sql: "SELECT 1",
    passedTests: 2,
    totalTests: 2,
    failedTestIds: [],
    triggeredTraps: [],
    execTimeMs: 1,
    hintsUsedMaxTier: 0 as const,
    durationSec: 0,
  };
  it("counts a slow AC as solved but not fast; only a fast AC sets the fast flag for that dialect", () => {
    const events: HistoryEvent[] = [
      { ...base, eventId: "a", ts: "2026-12-09T10:00:00.000Z", dialect: "mysql", verdict: "AC", performanceStatus: "slow" },
      { ...base, eventId: "b", ts: "2026-12-09T10:01:00.000Z", dialect: "postgres", verdict: "AC", performanceStatus: "fast" },
    ];
    const prog = recomputeUserState([mockProblem], events).problemProgress["cur_001"]!;
    expect(prog.mysqlSolved).toBe(true);
    expect(prog.mysqlFast).toBe(false);
    expect(prog.postgresSolved).toBe(true);
    expect(prog.postgresFast).toBe(true);
  });
  it("old events without a speed result never count as fast", () => {
    const events: HistoryEvent[] = [
      { ...base, eventId: "c", ts: "2026-12-09T10:00:00.000Z", dialect: "mysql", verdict: "AC" },
    ];
    const prog = recomputeUserState([mockProblem], events).problemProgress["cur_001"]!;
    expect(prog.mysqlSolved).toBe(true);
    expect(prog.mysqlFast).toBe(false);
  });
  it("marks a dialect neat only for an AC with zero neatness notes", () => {
    const events: HistoryEvent[] = [
      { ...base, eventId: "d", ts: "2026-12-09T10:00:00.000Z", dialect: "mysql", verdict: "AC", styleNotes: 2 },
      { ...base, eventId: "e", ts: "2026-12-09T10:01:00.000Z", dialect: "postgres", verdict: "AC", styleNotes: 0 },
      { ...base, eventId: "f", ts: "2026-12-09T10:02:00.000Z", dialect: "mysql", verdict: "WA", styleNotes: 0 },
    ];
    const prog = recomputeUserState([mockProblem], events).problemProgress["cur_001"]!;
    expect(prog.mysqlNeat).toBe(false);
    expect(prog.postgresNeat).toBe(true);
  });
});
