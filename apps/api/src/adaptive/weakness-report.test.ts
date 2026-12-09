import { describe, expect, it } from "vitest";
import type { HistoryEvent, ProblemDefinition, SkillId, TrapTag } from "@stg/shared";
import { recomputeUserState } from "./recompute.js";
import {
  buildWeaknessReportMarkdown,
  formatLocalDate,
  MAX_REPEATED_WRONG_PROBLEMS,
  MAX_SQL_PREVIEW_LINES,
  MAX_WEAK_SKILLS,
} from "./weakness-report.js";

function makeProblem(
  id: string,
  slug: string,
  title: string,
  primarySkill: SkillId,
  traps: TrapTag[] = [],
  difficulty: "easy" | "medium" | "hard" = "medium"
): ProblemDefinition {
  return {
    id,
    slug,
    version: 1,
    source: "curated",
    title,
    difficulty,
    estimatedMinutes: 15,
    primarySkill,
    secondarySkills: [],
    traps,
    track: "sql50_core",
    statementMd: `Statement for ${title}`,
    dialectNotes: { mysql: "MySQL note", postgres: "PG note", keyDifferences: [] },
    hints: ["h1", "h2", "h3"],
    schemaMetadata: {
      tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }],
    },
    ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
    testCases: [
      { id: "t1", name: "Public", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
    ],
    gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
    reference: {
      mysqlSql: "SELECT id FROM t",
      postgresSql: "SELECT id FROM t",
      explanationMd: "Select ids",
      buggyQueries: [],
    },
  };
}

function makeSub(
  overrides: Partial<Extract<HistoryEvent, { type: "submission_evaluated" }>> & {
    eventId: string;
    ts: string;
    problemId: string;
  }
): Extract<HistoryEvent, { type: "submission_evaluated" }> {
  return {
    type: "submission_evaluated",
    machineId: "test-machine",
    dialect: "mysql",
    sql: "SELECT 1;",
    verdict: "WA",
    passedTests: 0,
    totalTests: 2,
    failedTestIds: ["t1"],
    triggeredTraps: [],
    execTimeMs: 10,
    hintsUsedMaxTier: 0,
    durationSec: 60,
    ...overrides,
  };
}

describe("buildWeaknessReportMarkdown", () => {
  const fixedNow = new Date(2026, 11, 9, 12, 0, 0);

  it("produces a valid report with 'No attempts yet' when history is empty", () => {
    const problems = [
      makeProblem("p1", "missing-orders", "Customers Without Orders", "anti_join_missing_records", ["null_not_in"]),
    ];
    const events: HistoryEvent[] = [];
    const userState = recomputeUserState(problems, events, fixedNow);

    const md = buildWeaknessReportMarkdown({ problems, events, userState, now: fixedNow });

    expect(md).toContain("# SQL Training Ground — Weakness Report");
    expect(md).toContain("- **Exported:** 2026-12-09");
    expect(md).toContain("- **Problems Attempted / AC:** 0 attempted / 0 AC (1 total)");
    expect(md).toContain("- **Data Range:** No attempts yet");
    expect(md).toContain("## Weakest Skills");
    expect(md).toContain("## Most-Hit Traps");
    expect(md).toContain("## Problems with Repeated Wrong Answers");
    expect(md).toContain("## Needed Heavy Help");
    expect(md.trimEnd().endsWith("Paste this report to Claude or Antigravity to get targeted practice problems.")).toBe(true);
  });

  it("ignores events for problems deleted from the curriculum without crashing", () => {
    const existing = makeProblem("p1", "existing-prob", "Existing Problem", "null_three_valued_logic", ["null_comparison"]);
    const events: HistoryEvent[] = [
      makeSub({
        eventId: "01DEL1",
        ts: "2026-12-01T10:00:00.000Z",
        problemId: "deleted_999",
        verdict: "WA",
        triggeredTraps: ["null_not_in"],
        sql: "SELECT * FROM ghost_table;",
      }),
      makeSub({
        eventId: "01DEL2",
        ts: "2026-12-01T10:05:00.000Z",
        problemId: "deleted_999",
        verdict: "WA",
        hintsUsedMaxTier: 3,
        sql: "SELECT * FROM ghost_table_2;",
      }),
      {
        eventId: "01DEL3",
        type: "solution_viewed",
        ts: "2026-12-01T10:06:00.000Z",
        machineId: "test-machine",
        problemId: "deleted_999",
        dialect: "mysql",
      },
      {
        eventId: "01DEL4",
        type: "hint_used",
        ts: "2026-12-01T10:07:00.000Z",
        machineId: "test-machine",
        problemId: "deleted_999",
        dialect: "mysql",
        tier: 3,
      },
    ];

    const userState = recomputeUserState([existing], events, fixedNow);
    const md = buildWeaknessReportMarkdown({ problems: [existing], events, userState, now: fixedNow });

    expect(md).not.toContain("deleted_999");
    expect(md).not.toContain("ghost_table");
    expect(md).toContain("- **Problems Attempted / AC:** 0 attempted / 0 AC (1 total)");
    expect(md).toContain("- **Data Range:** No attempts yet");
  });

  it("truncates very long latest wrong SQL to 40 lines and leaves 40-line SQL intact", () => {
    const probLong = makeProblem("p1", "long-query", "Long Query Problem", "cte_multi_step", ["join_fanout"]);
    const probExact = makeProblem("p2", "exact-40", "Exact 40 Lines Problem", "group_by_having", []);
    const probSingleWa = makeProblem("p3", "single-wa", "Single WA Problem", "select_filter_basics", []);

    const longSql = Array.from({ length: 65 }, (_, i) => `SELECT ${i + 1} AS line_${i + 1} -- row`).join("\n");
    const exact40Sql = Array.from({ length: 40 }, (_, i) => `SELECT ${i + 1} AS exact_${i + 1}`).join("\n");

    const events: HistoryEvent[] = [
      makeSub({
        eventId: "01A",
        ts: "2026-12-05T08:00:00.000Z",
        problemId: "p1",
        verdict: "WA",
        sql: "SELECT 0;",
      }),
      makeSub({
        eventId: "01B",
        ts: "2026-12-05T08:05:00.000Z",
        problemId: "p1",
        verdict: "WA",
        sql: longSql,
      }),
      makeSub({
        eventId: "01C",
        ts: "2026-12-05T08:06:00.000Z",
        problemId: "p2",
        verdict: "WA",
        sql: "SELECT 0;",
      }),
      makeSub({
        eventId: "01D",
        ts: "2026-12-05T08:07:00.000Z",
        problemId: "p2",
        verdict: "RE",
        sql: exact40Sql,
      }),
      makeSub({
        eventId: "01E",
        ts: "2026-12-05T08:08:00.000Z",
        problemId: "p3",
        verdict: "WA",
        sql: "SELECT 'only_one_wa';",
      }),
    ];

    const problems = [probLong, probExact, probSingleWa];
    const userState = recomputeUserState(problems, events, fixedNow);
    const md = buildWeaknessReportMarkdown({ problems, events, userState, now: fixedNow });

    const codeBlocks = Array.from(md.matchAll(/```sql\n([\s\S]*?)\n```/g));
    expect(codeBlocks).toHaveLength(2);
    // p2 has newer latestWrong.ts so it appears first (both have wrongCount=2), p1 second
    const exactLines = codeBlocks[0]![1]!.split("\n");
    expect(exactLines).toHaveLength(40);
    expect(exactLines[39]).toBe("SELECT 40 AS exact_40");

    const truncatedLines = codeBlocks[1]![1]!.split("\n");
    expect(truncatedLines).toHaveLength(MAX_SQL_PREVIEW_LINES);
    expect(truncatedLines[0]).toBe("SELECT 1 AS line_1 -- row");
    expect(truncatedLines[39]).toBe("SELECT 40 AS line_40 -- row");
    expect(md).not.toContain("line_41");
    expect(md).toContain("Truncated to 40 lines (25 more lines omitted).");
    expect(md).not.toContain("only_one_wa");
  });

  it("limits weakest skills to 8, repeated wrong problems to 10 (most wrong first), and captures heavy help", () => {
    const skillIds: SkillId[] = [
      "select_filter_basics",
      "null_three_valued_logic",
      "string_pattern_matching",
      "date_range_boundaries",
      "inner_left_join_basics",
      "anti_join_missing_records",
      "self_join_pairs",
      "group_by_having",
      "conditional_aggregation",
      "cte_multi_step",
      "top_n_per_group",
    ];

    const problems = skillIds.map((skillId, idx) =>
      makeProblem(
        `p_${String(idx + 1).padStart(2, "0")}`,
        `prob-${idx + 1}`,
        `Problem ${idx + 1}`,
        skillId,
        idx % 2 === 0 ? ["null_not_in"] : ["left_join_where_trap"]
      )
    );

    const events: HistoryEvent[] = [];
    // Create 11 problems with varying wrong counts (problem 11 has 12 WAs, problem 1 has 2 WAs)
    problems.forEach((prob, idx) => {
      const wrongCount = idx + 2;
      for (let w = 0; w < wrongCount; w++) {
        events.push(
          makeSub({
            eventId: `01W_${String(idx).padStart(2, "0")}_${String(w).padStart(2, "0")}`,
            ts: `2026-12-${String(1 + (idx % 8)).padStart(2, "0")}T10:${String(w).padStart(2, "0")}:00.000Z`,
            problemId: prob.id,
            dialect: w % 2 === 0 ? "mysql" : "postgres",
            verdict: "WA",
            triggeredTraps: prob.traps,
            sql: `SELECT '${prob.id}_attempt_${w + 1}';`,
          })
        );
      }
      // Give the last 2 problems an AC with different hint tiers so mastery varies
      if (idx >= 9) {
        events.push(
          makeSub({
            eventId: `01AC_${idx}`,
            ts: `2026-12-08T12:00:00.000Z`,
            problemId: prob.id,
            dialect: "postgres",
            verdict: "AC",
            passedTests: 2,
            failedTestIds: [],
            hintsUsedMaxTier: idx === 10 ? 2 : 0,
            sql: `SELECT 'ac_${prob.id}';`,
          })
        );
      }
    });

    // Heavy help via hint_used (tier 3) on p_01, solution_viewed on p_02, and Hint 1 only on p_03 (should NOT be in heavy help)
    events.push(
      {
        eventId: "02H1",
        type: "hint_used",
        ts: "2026-12-07T09:00:00.000Z",
        machineId: "test-machine",
        problemId: "p_01",
        dialect: "mysql",
        tier: 3,
      },
      {
        eventId: "02SOL",
        type: "solution_viewed",
        ts: "2026-12-07T09:30:00.000Z",
        machineId: "test-machine",
        problemId: "p_02",
        dialect: "mysql",
      },
      {
        eventId: "02H_LIGHT",
        type: "hint_used",
        ts: "2026-12-07T09:45:00.000Z",
        machineId: "test-machine",
        problemId: "p_03",
        dialect: "mysql",
        tier: 1,
      }
    );

    const userState = recomputeUserState(problems, events, fixedNow);
    const md = buildWeaknessReportMarkdown({ problems, events, userState, now: fixedNow });

    // Check section ordering
    const idxWeak = md.indexOf("## Weakest Skills");
    const idxTraps = md.indexOf("## Most-Hit Traps");
    const idxWrong = md.indexOf("## Problems with Repeated Wrong Answers");
    const idxHelp = md.indexOf("## Needed Heavy Help");
    const idxFooter = md.indexOf("Paste this report to Claude or Antigravity to get targeted practice problems.");
    expect(idxWeak).toBeGreaterThan(0);
    expect(idxTraps).toBeGreaterThan(idxWeak);
    expect(idxWrong).toBeGreaterThan(idxTraps);
    expect(idxHelp).toBeGreaterThan(idxWrong);
    expect(idxFooter).toBeGreaterThan(idxHelp);

    // Weakest skills capped at 8 rows
    const weakestSection = md.slice(idxWeak, idxTraps);
    const skillRows = weakestSection
      .split("\n")
      .filter((line) => line.startsWith("| `"));
    expect(skillRows).toHaveLength(MAX_WEAK_SKILLS);

    // Repeated wrong problems capped at 10: Still unsolved problems (p_09..p_01) come BEFORE Solved later (p_11, p_10)
    const wrongSection = md.slice(idxWrong, idxHelp);
    const problemHeadings = wrongSection
      .split("\n")
      .filter((line) => line.startsWith("### "));
    expect(problemHeadings).toHaveLength(MAX_REPEATED_WRONG_PROBLEMS);
    expect(problemHeadings[0]).toContain("Problem 9");
    expect(problemHeadings[8]).toContain("Problem 1");
    expect(problemHeadings[9]).toContain("Problem 11");
    expect(wrongSection).not.toContain("### 11.");
    expect(wrongSection).not.toContain("Problem 10");
    expect(wrongSection).toContain("- **Status:** Still unsolved");
    expect(wrongSection).toContain("- **Status:** Solved later");
    expect(wrongSection).toContain("SELECT 'p_11_attempt_12';");

    // Heavy help includes p_01 (Hint 3), p_02 (Viewed solution), p_11 (hintsUsedMaxTier: 2, Solved since), excludes p_03 (Hint 1 only)
    const helpSection = md.slice(idxHelp, idxFooter);
    expect(helpSection).toContain("Problem 1");
    expect(helpSection).toContain("Hint 3");
    expect(helpSection).toContain("Problem 2");
    expect(helpSection).toContain("Viewed solution");
    expect(helpSection).toContain("Problem 11");
    expect(helpSection).toContain("Hint 2");
    expect(helpSection).toContain("Solved since");
    expect(helpSection).not.toContain("Solved cleanly since");
    expect(helpSection).not.toContain("Problem 3");

    // Traps table includes both traps with counts
    const trapSection = md.slice(idxTraps, idxWrong);
    expect(trapSection).toContain("`null_not_in`");
    expect(trapSection).toContain("`left_join_where_trap`");
  });

  it("marks problems solved earlier then failing later as Still unsolved and sorts them before Solved later", () => {
    const pSolvedLater = makeProblem("p1", "solved-later", "Solved Later", "select_filter_basics", []);
    const pRegressed = makeProblem("p2", "regressed", "Regressed On Review", "group_by_having", []);

    const events: HistoryEvent[] = [
      // p1: 4 WAs, then solved later with AC
      makeSub({ eventId: "01A1", ts: "2026-12-01T10:00:00.000Z", problemId: "p1", verdict: "WA" }),
      makeSub({ eventId: "01A2", ts: "2026-12-01T10:05:00.000Z", problemId: "p1", verdict: "WA" }),
      makeSub({ eventId: "01A3", ts: "2026-12-01T10:10:00.000Z", problemId: "p1", verdict: "WA" }),
      makeSub({ eventId: "01A4", ts: "2026-12-01T10:15:00.000Z", problemId: "p1", verdict: "WA" }),
      makeSub({ eventId: "01A5", ts: "2026-12-01T10:20:00.000Z", problemId: "p1", verdict: "AC", passedTests: 2, failedTestIds: [] }),
      // p2: AC earlier on MySQL, then 2 WAs later on PostgreSQL without a newer AC
      makeSub({ eventId: "01B1", ts: "2026-12-02T10:00:00.000Z", problemId: "p2", dialect: "mysql", verdict: "AC", passedTests: 2, failedTestIds: [] }),
      makeSub({ eventId: "01B2", ts: "2026-12-05T10:00:00.000Z", problemId: "p2", dialect: "postgres", verdict: "WA" }),
      makeSub({ eventId: "01B3", ts: "2026-12-05T10:05:00.000Z", problemId: "p2", dialect: "postgres", verdict: "WA" }),
    ];

    const problems = [pSolvedLater, pRegressed];
    const userState = recomputeUserState(problems, events, fixedNow);
    const md = buildWeaknessReportMarkdown({ problems, events, userState, now: fixedNow });

    const idxRegressed = md.indexOf("### 1. Regressed On Review");
    const idxSolvedLater = md.indexOf("### 2. Solved Later");
    expect(idxRegressed).toBeGreaterThan(0);
    expect(idxSolvedLater).toBeGreaterThan(idxRegressed);
    expect(md.slice(idxRegressed, idxSolvedLater)).toContain("- **Status:** Still unsolved");
    expect(md.slice(idxSolvedLater)).toContain("- **Status:** Solved later");
  });

  it("uses local calendar date for Exported header and formatLocalDate", () => {
    const earlyLocalMorning = new Date(2026, 11, 9, 0, 30, 0);
    expect(formatLocalDate(earlyLocalMorning)).toBe("2026-12-09");

    const problems = [makeProblem("p1", "local-date", "Local Date", "select_filter_basics", [])];
    const userState = recomputeUserState(problems, [], earlyLocalMorning);
    const md = buildWeaknessReportMarkdown({ problems, events: [], userState, now: earlyLocalMorning });
    expect(md).toContain("- **Exported:** 2026-12-09");
  });

  it("uses a longer Markdown code fence when latest wrong SQL contains triple backticks", () => {
    const prob = makeProblem("p1", "fence-test", "Fence Test", "select_filter_basics", []);
    const trickySql = "-- note ```inline fence```\nSELECT 1;";
    const events: HistoryEvent[] = [
      makeSub({ eventId: "01F1", ts: "2026-12-08T10:00:00.000Z", problemId: "p1", verdict: "WA", sql: "SELECT 0;" }),
      makeSub({ eventId: "01F2", ts: "2026-12-08T10:05:00.000Z", problemId: "p1", verdict: "WA", sql: trickySql }),
    ];

    const userState = recomputeUserState([prob], events, fixedNow);
    const md = buildWeaknessReportMarkdown({ problems: [prob], events, userState, now: fixedNow });

    expect(md).toContain("````sql\n-- note ```inline fence```\nSELECT 1;\n````");
  });
});
