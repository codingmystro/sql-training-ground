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

  // --- Regression tests: SM-2 must measure retention across time, not reps in one sitting ---

  let seq = 0;
  const submission = (
    ts: string,
    dialect: "mysql" | "postgres",
    verdict: "AC" | "WA",
    hintsUsedMaxTier = 0
  ): HistoryEvent => ({
    eventId: `e${++seq}`,
    type: "submission_evaluated",
    ts,
    machineId: "mac",
    problemId: "cur_001",
    dialect,
    sql: "SELECT 1",
    verdict,
    passedTests: verdict === "AC" ? 5 : 2,
    totalTests: 5,
    failedTestIds: [],
    triggeredTraps: [],
    execTimeMs: 10,
    hintsUsedMaxTier,
    durationSec: 60,
  });

  it("does not advance the schedule when the same problem is re-solved before it is due", () => {
    // The app itself offers a Dual-Dialect Challenge right after an AC, so this path is
    // the common case, not an edge case. Re-solving minutes later tests transfer between
    // dialects, not recall over time, so the interval ladder must not move.
    const sameSitting = [
      submission("2026-12-08T10:00:00.000Z", "mysql", "AC"),
      submission("2026-12-08T10:03:00.000Z", "postgres", "AC"),
      submission("2026-12-08T10:06:00.000Z", "mysql", "AC"),
    ];

    const card = computeSrsCards([stubProblem], sameSitting, new Date("2026-12-08T11:00:00.000Z"));

    expect(card.cur_001?.repetitions).toBe(1);
    expect(card.cur_001?.intervalDays).toBe(1);
    expect(card.cur_001?.nextReviewAt).toBe("2026-12-09T10:00:00.000Z");
  });

  it("still flips the suggested dialect even when the schedule does not move", () => {
    const sameSitting = [
      submission("2026-12-08T10:00:00.000Z", "mysql", "AC"),
      submission("2026-12-08T10:03:00.000Z", "postgres", "AC"),
    ];

    const card = computeSrsCards([stubProblem], sameSitting, new Date("2026-12-08T11:00:00.000Z"));

    expect(card.cur_001?.intervalDays).toBe(1);
    expect(card.cur_001?.lastDialect).toBe("postgres");
    expect(card.cur_001?.suggestedDialect).toBe("mysql");
  });

  it("resets the wrong-answer counter between sessions, so a clean solve later earns quality 5", () => {
    // Failed twice a week ago, then solved cleanly first try with no hints today.
    const acrossSessions = [
      submission("2026-12-01T10:00:00.000Z", "mysql", "WA"),
      submission("2026-12-01T10:05:00.000Z", "mysql", "WA"),
      submission("2026-12-08T10:00:00.000Z", "mysql", "AC"),
    ];

    const card = computeSrsCards([stubProblem], acrossSessions, new Date("2026-12-08T11:00:00.000Z"));

    // quality 5 raises the ease factor from the 2.5 default; quality 4 would leave it at 2.5.
    expect(card.cur_001?.easeFactor).toBe(2.6);
  });

  it("still counts wrong answers made in the same sitting", () => {
    const sameSitting = [
      submission("2026-12-08T10:00:00.000Z", "mysql", "WA"),
      submission("2026-12-08T10:05:00.000Z", "mysql", "WA"),
      submission("2026-12-08T10:20:00.000Z", "mysql", "AC"),
    ];

    const card = computeSrsCards([stubProblem], sameSitting, new Date("2026-12-08T11:00:00.000Z"));

    // Two WAs in this sitting => quality 4, which leaves the ease factor unchanged at 2.5.
    expect(card.cur_001?.easeFactor).toBe(2.5);
  });
});
