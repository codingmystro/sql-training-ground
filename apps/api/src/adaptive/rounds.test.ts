import { describe, expect, it } from "vitest";
import type {
  HistoryEvent,
  ProblemDefinition,
  RoundStartedEvent,
  SubmissionEvaluatedEvent,
  TrapTag,
} from "@stg/shared";
import {
  buildProfileReport,
  buildRoundTimeline,
  classifyGrowth,
  evaluateRound,
  filterMeasuredEvents,
  mergeRoadmapStatus,
  roundAt,
} from "./rounds.js";
import { recomputeUserState, type RoadmapSkillNode } from "./recompute.js";

function problem(id: string): ProblemDefinition {
  return {
    id,
    slug: `slug-${id}`,
    version: 1,
    source: "curated",
    title: `Problem ${id}`,
    difficulty: "easy",
    estimatedMinutes: 10,
    primarySkill: "anti_join_missing_records",
    secondarySkills: [],
    traps: ["null_not_in"],
    track: "sql50_core",
    statementMd: "x",
    dialectNotes: { mysql: "", postgres: "", keyDifferences: [] },
    hints: ["h1", "h2", "h3"],
    schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
    ddl: { mysql: "", postgres: "" },
    testCases: [{ id: "t1", name: "p", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" }],
    gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
    reference: { mysqlSql: "", postgresSql: "", explanationMd: "", buggyQueries: [] },
  };
}

let seq = 0;
function sub(
  problemId: string,
  ts: string,
  verdict: "AC" | "WA",
  opts: { hint?: 0 | 1 | 2 | 3; traps?: TrapTag[] } = {}
): SubmissionEvaluatedEvent {
  seq++;
  return {
    eventId: `s${String(seq).padStart(4, "0")}`,
    type: "submission_evaluated",
    ts,
    machineId: "mac",
    problemId,
    dialect: "mysql",
    sql: "SELECT 1",
    verdict,
    passedTests: verdict === "AC" ? 1 : 0,
    totalTests: 1,
    failedTestIds: verdict === "AC" ? [] : ["t1"],
    triggeredTraps: opts.traps ?? [],
    execTimeMs: 1,
    hintsUsedMaxTier: opts.hint ?? 0,
    durationSec: 0,
  };
}

function hint(problemId: string, ts: string, tier: 1 | 2 | 3): HistoryEvent {
  seq++;
  return { eventId: `h${seq}`, type: "hint_used", ts, machineId: "mac", problemId, dialect: "mysql", tier };
}

function solution(problemId: string, ts: string): HistoryEvent {
  seq++;
  return { eventId: `v${seq}`, type: "solution_viewed", ts, machineId: "mac", problemId, dialect: "mysql" };
}

function roundStart(round: number, ts: string, eventId = `r${round}-${ts}`, machineId = "mac"): RoundStartedEvent {
  return { eventId, type: "round_started", ts, machineId, round };
}

describe("buildRoundTimeline", () => {
  it("is round 1 with no markers", () => {
    const tl = buildRoundTimeline([]);
    expect(tl.currentRound).toBe(1);
    expect(tl.starts).toEqual([{ round: 1, startedAt: null }]);
  });

  it("keeps the earliest marker when two machines start the same round", () => {
    const tl = buildRoundTimeline([
      roundStart(2, "2026-12-10T09:00:00.000Z", "b", "pc"),
      roundStart(2, "2026-12-10T08:00:00.000Z", "a", "mac"),
    ]);
    expect(tl.currentRound).toBe(2);
    expect(tl.starts[1]).toEqual({ round: 2, startedAt: "2026-12-10T08:00:00.000Z" });
  });

  it("ignores a marker that skips a round", () => {
    const tl = buildRoundTimeline([roundStart(3, "2026-12-10T08:00:00.000Z")]);
    expect(tl.currentRound).toBe(1);
  });

  it("assigns an event at the exact start instant to the new round", () => {
    const tl = buildRoundTimeline([roundStart(2, "2026-12-10T08:00:00.000Z")]);
    expect(roundAt("2026-12-10T07:59:59.999Z", tl)).toBe(1);
    expect(roundAt("2026-12-10T08:00:00.000Z", tl)).toBe(2);
    expect(roundAt("2027-01-01T00:00:00.000Z", tl)).toBe(2);
  });
});

describe("evaluateRound", () => {
  it("is clean only when the first submit is AC with no help", () => {
    const r = evaluateRound(2, [sub("p", "2026-12-10T08:00:00.000Z", "AC")]);
    expect(r?.status).toBe("clean");
    expect(r?.wrongBeforeAc).toBe(0);
  });

  it("a wrong first submit is solved, not clean, and counts wrong tries", () => {
    const r = evaluateRound(2, [
      sub("p", "2026-12-10T08:00:00.000Z", "WA"),
      sub("p", "2026-12-10T08:01:00.000Z", "WA"),
      sub("p", "2026-12-10T08:02:00.000Z", "AC"),
      sub("p", "2026-12-10T08:03:00.000Z", "WA"), // after AC: not "before AC"
    ]);
    expect(r?.status).toBe("solved");
    expect(r?.wrongBeforeAc).toBe(2);
    expect(r?.submissions).toBe(4);
  });

  it("hint 1 breaks clean under strict but not under allow_hint_1", () => {
    const events = [hint("p", "2026-12-10T08:00:00.000Z", 1), sub("p", "2026-12-10T08:01:00.000Z", "AC", { hint: 1 })];
    expect(evaluateRound(2, events, "strict")?.status).toBe("solved");
    expect(evaluateRound(2, events, "allow_hint_1")?.status).toBe("clean");
  });

  it("hint 2 breaks clean under both rules", () => {
    const events = [hint("p", "2026-12-10T08:00:00.000Z", 2), sub("p", "2026-12-10T08:01:00.000Z", "AC", { hint: 2 })];
    expect(evaluateRound(2, events, "allow_hint_1")?.status).toBe("solved");
  });

  it("viewing the solution before the first submit breaks clean", () => {
    const r = evaluateRound(2, [solution("p", "2026-12-10T08:00:00.000Z"), sub("p", "2026-12-10T08:01:00.000Z", "AC")]);
    expect(r?.status).toBe("solved");
    expect(r?.viewedSolution).toBe(true);
  });

  it("looking at hints after a clean AC keeps it clean", () => {
    const r = evaluateRound(2, [sub("p", "2026-12-10T08:00:00.000Z", "AC"), hint("p", "2026-12-10T08:05:00.000Z", 3)]);
    expect(r?.status).toBe("clean");
    expect(r?.maxHintTier).toBe(3);
  });

  it("only peeking (no submit) is unsolved; no events is null", () => {
    expect(evaluateRound(2, [solution("p", "2026-12-10T08:00:00.000Z")])?.status).toBe("unsolved");
    expect(evaluateRound(2, [])).toBeNull();
  });
});

describe("classifyGrowth", () => {
  const r = (round: number, status: "clean" | "solved" | "unsolved", wrong: number | null = 0) => ({
    round,
    status,
    submissions: 1,
    wrongBeforeAc: status === "unsolved" ? null : wrong,
    maxHintTier: 0 as const,
    viewedSolution: false,
    trapsHit: [],
  });

  it("covers every status", () => {
    expect(classifyGrowth([])).toBe("not_started");
    expect(classifyGrowth([r(1, "clean")])).toBe("not_retried"); // round 1 never masters
    expect(classifyGrowth([r(1, "unsolved"), r(2, "clean")])).toBe("mastered");
    expect(classifyGrowth([r(1, "unsolved"), r(2, "solved", 3)])).toBe("improving");
    expect(classifyGrowth([r(1, "solved", 4), r(2, "solved", 1)])).toBe("improving");
    expect(classifyGrowth([r(1, "solved", 1), r(2, "solved", 1)])).toBe("struggling");
    expect(classifyGrowth([r(1, "unsolved"), r(2, "unsolved")])).toBe("struggling");
  });

  it("loses mastered when a later round is not clean", () => {
    expect(classifyGrowth([r(1, "unsolved"), r(2, "clean"), r(3, "solved", 1)])).toBe("improving");
    expect(classifyGrowth([r(1, "solved", 0), r(2, "clean"), r(3, "unsolved")])).toBe("struggling");
  });

  it("stays mastered when the current round has not reached the problem yet", () => {
    // Round 3 started, but this problem was last practiced (cleanly) in round 2.
    expect(classifyGrowth([r(1, "unsolved"), r(2, "clean")])).toBe("mastered");
  });
});

describe("filterMeasuredEvents", () => {
  it("drops round-1 performance but keeps bookmarks", () => {
    const tl = buildRoundTimeline([roundStart(2, "2026-12-10T08:00:00.000Z")]);
    const bookmark: HistoryEvent = {
      eventId: "b1",
      type: "problem_bookmarked",
      ts: "2026-12-01T00:00:00.000Z",
      machineId: "mac",
      problemId: "p1",
      bookmarked: true,
    };
    const early = sub("p1", "2026-12-09T08:00:00.000Z", "WA");
    const late = sub("p1", "2026-12-10T09:00:00.000Z", "AC");
    expect(filterMeasuredEvents([bookmark, early, late], tl)).toEqual([bookmark, late]);
  });

  it("round-1 mistakes never reach mastery or trap stats", () => {
    const p = problem("p1");
    const events = [
      sub("p1", "2026-12-09T08:00:00.000Z", "WA", { traps: ["null_not_in"] }),
      sub("p1", "2026-12-09T08:01:00.000Z", "WA", { traps: ["null_not_in"] }),
      sub("p1", "2026-12-10T09:00:00.000Z", "AC"),
    ];
    const tl = buildRoundTimeline([roundStart(2, "2026-12-10T08:00:00.000Z")]);
    const now = new Date("2026-12-10T10:00:00.000Z");
    const measured = recomputeUserState([p], filterMeasuredEvents(events, tl), now);
    const all = recomputeUserState([p], events, now);

    const trap = (s: typeof measured) => s.trapStats.find((t) => t.trapId === "null_not_in")!;
    expect(trap(all).hits).toBe(2);
    expect(trap(measured).hits).toBe(0);

    const skill = (s: typeof measured) => s.skillMastery.find((k) => k.skillId === "anti_join_missing_records")!;
    expect(skill(measured).masteryScore).toBeGreaterThan(skill(all).masteryScore);
  });
});

describe("buildProfileReport", () => {
  it("builds per-round results, round summaries and totals", () => {
    const problems = [problem("p1"), problem("p2"), problem("p3")];
    const events: HistoryEvent[] = [
      // Round 1
      sub("p1", "2026-12-09T08:00:00.000Z", "WA", { traps: ["null_not_in"] }),
      sub("p1", "2026-12-09T08:01:00.000Z", "AC"),
      sub("p2", "2026-12-09T09:00:00.000Z", "AC"),
      // Round 2
      sub("p1", "2026-12-11T08:00:00.000Z", "AC"),
    ];
    const report = buildProfileReport(problems, events, [roundStart(2, "2026-12-10T00:00:00.000Z")]);

    expect(report.currentRound).toBe(2);
    expect(report.rounds.map((r) => [r.round, r.measured, r.attempted, r.clean, r.solved, r.wrongSubmissions, r.trapHits])).toEqual([
      [1, false, 2, 1, 1, 1, 1],
      [2, true, 1, 1, 0, 0, 0],
    ]);

    const byId = new Map(report.problems.map((p) => [p.problemId, p]));
    expect(byId.get("p1")?.status).toBe("mastered");
    expect(byId.get("p1")?.results.map((r) => r.status)).toEqual(["solved", "clean"]);
    expect(byId.get("p2")?.status).toBe("not_retried");
    expect(byId.get("p3")?.status).toBe("not_started");
    expect(report.totals).toEqual({ mastered: 1, improving: 0, struggling: 0, not_retried: 1, not_started: 1 });
  });

  it("ignores events for problems no longer in the curriculum", () => {
    const report = buildProfileReport([problem("p1")], [sub("gone", "2026-12-09T08:00:00.000Z", "WA")], []);
    expect(report.rounds[0]!.wrongSubmissions).toBe(0);
  });
});

describe("mergeRoadmapStatus", () => {
  const node = (status: RoadmapSkillNode["status"]): RoadmapSkillNode =>
    ({ skillId: "anti_join_missing_records", status }) as RoadmapSkillNode;

  it("takes progress from all rounds but mastered only from measured rounds", () => {
    expect(mergeRoadmapStatus([node("locked")], [node("in_progress")])[0]!.status).toBe("in_progress");
    expect(mergeRoadmapStatus([node("available")], [node("mastered")])[0]!.status).toBe("in_progress");
    expect(mergeRoadmapStatus([node("mastered")], [node("mastered")])[0]!.status).toBe("mastered");
  });
});
