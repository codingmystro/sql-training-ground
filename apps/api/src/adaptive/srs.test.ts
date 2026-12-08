import { describe, expect, it } from "vitest";
import type { HistoryEvent, ProblemDefinition } from "@stg/shared";
import { computeSrsCards } from "./srs.js";

const stubProblem = {
  id: "cur_001",
  slug: "p1",
} as ProblemDefinition;

describe("computeSrsCards (Modified SM-2)", () => {
  it("schedules 1-day then 6-day intervals and suggests cross-dialect flip", () => {
    const events: HistoryEvent[] = [
      {
        eventId: "1",
        type: "submission_evaluated",
        ts: "2026-12-01T10:00:00.000Z",
        machineId: "mac",
        problemId: "cur_001",
        dialect: "mysql",
        sql: "SELECT 1",
        verdict: "AC",
        passedTests: 5,
        totalTests: 5,
        failedTestIds: [],
        triggeredTraps: [],
        execTimeMs: 10,
        hintsUsedMaxTier: 0,
        durationSec: 60,
      },
    ];

    const day2 = computeSrsCards([stubProblem], events, new Date("2026-12-02T12:00:00.000Z"));
    expect(day2.cur_001?.intervalDays).toBe(1);
    expect(day2.cur_001?.isDue).toBe(true);
    expect(day2.cur_001?.suggestedDialect).toBe("postgres");

    // Complete review on day 2 in PostgreSQL -> interval jumps to 6 days, suggests mysql next
    events.push({
      eventId: "2",
      type: "submission_evaluated",
      ts: "2026-12-02T12:30:00.000Z",
      machineId: "win",
      problemId: "cur_001",
      dialect: "postgres",
      sql: "SELECT 1",
      verdict: "AC",
      passedTests: 5,
      totalTests: 5,
      failedTestIds: [],
      triggeredTraps: [],
      execTimeMs: 9,
      hintsUsedMaxTier: 0,
      durationSec: 50,
    });

    const day3 = computeSrsCards([stubProblem], events, new Date("2026-12-03T12:00:00.000Z"));
    expect(day3.cur_001?.repetitions).toBe(2);
    expect(day3.cur_001?.intervalDays).toBe(6);
    expect(day3.cur_001?.isDue).toBe(false);
    expect(day3.cur_001?.suggestedDialect).toBe("mysql");

    const day9 = computeSrsCards([stubProblem], events, new Date("2026-12-09T12:00:00.000Z"));
    expect(day9.cur_001?.isDue).toBe(true);
  });
});
