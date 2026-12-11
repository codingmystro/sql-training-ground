import { describe, expect, it } from "vitest";
import type { InterviewEvent, ProblemDefinition } from "@stg/shared";
import { recomputeUserState } from "./recompute.js";
import {
  buildTimedInterviewSession,
  summarizeInterviewAttempts,
  TIMED_INTERVIEW_SECONDS,
} from "./interview.js";

function makeProblem(id: string, source: "curated" | "ai_generated" = "curated"): ProblemDefinition {
  return {
    id,
    slug: id,
    version: 1,
    source,
    title: `Problem ${id}`,
    difficulty: "medium",
    estimatedMinutes: 10,
    primarySkill: "inner_left_join_basics",
    secondarySkills: [],
    traps: ["left_join_where_trap"],
    track: "sql50_core",
    statementMd: "Return rows.",
    dialectNotes: { mysql: "MySQL", postgres: "PG", keyDifferences: [] },
    hints: ["Question?", "Approach", "Outline"],
    schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
    ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
    testCases: [
      { id: "tc1", name: "t1", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
      { id: "tc2", name: "t2", visibility: "hidden", trapsTested: [], seedMysql: "", seedPostgres: "" },
    ],
    gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
    reference: {
      mysqlSql: "SELECT id FROM t",
      postgresSql: "SELECT id FROM t",
      explanationMd: "Simple select.",
      buggyQueries: [],
    },
  };
}

describe("Timed Interview Mode", () => {
  const problems = [
    makeProblem("p1"),
    makeProblem("p2"),
    makeProblem("p3"),
    makeProblem("p4"),
    makeProblem("p5"),
    makeProblem("ai1", "ai_generated"),
  ];

  it("picks 3 random problems strictly from mastered/attempted curated problems when >= 3 exist", () => {
    const state = recomputeUserState(problems, [
      {
        eventId: "e1",
        type: "submission_evaluated",
        ts: "2026-12-01T10:00:00Z",
        machineId: "m1",
        problemId: "p1",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 5,
        hintsUsedMaxTier: 0,
        durationSec: 60,
      },
      {
        eventId: "e2",
        type: "submission_evaluated",
        ts: "2026-12-01T10:05:00Z",
        machineId: "m1",
        problemId: "p3",
        dialect: "postgres",
        sql: "SELECT 1",
        verdict: "WA",
        passedTests: 1,
        totalTests: 2,
        failedTestIds: ["tc2"],
        triggeredTraps: [],
        execTimeMs: 5,
        hintsUsedMaxTier: 0,
        durationSec: 90,
      },
      {
        eventId: "e3",
        type: "submission_evaluated",
        ts: "2026-12-01T10:10:00Z",
        machineId: "m1",
        problemId: "p5",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 5,
        hintsUsedMaxTier: 0,
        durationSec: 45,
      },
      {
        eventId: "e4",
        type: "submission_evaluated",
        ts: "2026-12-01T10:12:00Z",
        machineId: "m1",
        problemId: "ai1",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 5,
        hintsUsedMaxTier: 0,
        durationSec: 30,
      },
    ]);

    const session = buildTimedInterviewSession(problems, state, { rng: () => 0.42 });
    expect(session.isTimedInterview).toBe(true);
    expect(session.timeLimitSec).toBe(TIMED_INTERVIEW_SECONDS);
    expect(session.poolSource).toBe("practiced");
    expect(session.practicedPoolSize).toBe(3);
    expect(session.items).toHaveLength(3);
    expect(new Set(session.items.map((i) => i.problemId))).toEqual(new Set(["p1", "p3", "p5"]));
    // Never includes ai_generated
    expect(session.items.some((i) => i.problemId === "ai1")).toBe(false);
  });

  it("falls back cleanly to unattempted curated problems when learner has < 3 attempted", () => {
    const state = recomputeUserState(problems, [
      {
        eventId: "e1",
        type: "submission_evaluated",
        ts: "2026-12-01T10:00:00Z",
        machineId: "m1",
        problemId: "p2",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 2,
        totalTests: 2,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 5,
        hintsUsedMaxTier: 0,
        durationSec: 60,
      },
    ]);

    const session = buildTimedInterviewSession(problems, state, { rng: () => 0.1 });
    expect(session.poolSource).toBe("mixed_fallback");
    expect(session.practicedPoolSize).toBe(1);
    expect(session.items).toHaveLength(3);
    expect(session.items.some((i) => i.problemId === "p2")).toBe(true);
  });

  it("summarizes interview attempt history newest-first with average score and best full-solve time", () => {
    const events: InterviewEvent[] = [
      {
        eventId: "int_1",
        type: "interview_attempt",
        ts: "2026-12-08T10:00:00Z",
        machineId: "m1",
        sessionId: "s1",
        timeLimitSec: 1800,
        totalTimeSec: 1400,
        timedOut: false,
        solvedCount: 2,
        totalQuestions: 3,
        results: [
          { problemId: "p1", slug: "p1", title: "P1", difficulty: "easy", solved: true, verdict: "AC", timeSpentSec: 300, speedTier: "quick" },
          { problemId: "p2", slug: "p2", title: "P2", difficulty: "medium", solved: true, verdict: "AC", timeSpentSec: 500, speedTier: "average" },
          { problemId: "p3", slug: "p3", title: "P3", difficulty: "hard", solved: false, verdict: "WA", timeSpentSec: 600, speedTier: "not_measured" },
        ],
      },
      {
        eventId: "int_2",
        type: "interview_attempt",
        ts: "2026-12-10T10:00:00Z",
        machineId: "m1",
        sessionId: "s2",
        timeLimitSec: 1800,
        totalTimeSec: 950,
        timedOut: false,
        solvedCount: 3,
        totalQuestions: 3,
        results: [
          { problemId: "p1", slug: "p1", title: "P1", difficulty: "easy", solved: true, verdict: "AC", timeSpentSec: 200, speedTier: "quick" },
          { problemId: "p2", slug: "p2", title: "P2", difficulty: "medium", solved: true, verdict: "AC", timeSpentSec: 350, speedTier: "quick" },
          { problemId: "p3", slug: "p3", title: "P3", difficulty: "hard", solved: true, verdict: "AC", timeSpentSec: 400, speedTier: "slow" },
        ],
      },
    ];

    const summary = summarizeInterviewAttempts(events);
    expect(summary.totalAttempts).toBe(2);
    expect(summary.totalSolved).toBe(5);
    expect(summary.totalQuestions).toBe(6);
    expect(summary.averageScorePct).toBe(83);
    expect(summary.bestTimeSec).toBe(950);
    expect(summary.attempts[0]?.eventId).toBe("int_2");
  });
});
