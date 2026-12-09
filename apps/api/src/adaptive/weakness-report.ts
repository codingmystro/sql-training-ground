import {
  SKILL_MAP,
  TRAP_MAP,
  type Dialect,
  type HistoryEvent,
  type ProblemDefinition,
  type SubmissionEvaluatedEvent,
  type TrapTag,
} from "@stg/shared";
import type { RecomputedUserState } from "./recompute.js";
import type { TrainingTimeline } from "./rounds.js";

function describePracticeMode(t: TrainingTimeline): string {
  const where = t.mode === "training" ? `Dragon Warrior Training, Round ${t.currentRound}` : "Normal Practice";
  return t.currentRound === 0
    ? `${where} (training not started)`
    : `${where} — training Round 1 (mistake round) is excluded from this report`;
}

export interface WeaknessReportInput {
  problems: ProblemDefinition[];
  events: HistoryEvent[];
  userState: RecomputedUserState;
  now: Date;
  /** When set, the header says which practice mode is active and that training round 1 is excluded. */
  timeline?: TrainingTimeline;
}

export const MAX_WEAK_SKILLS = 8;
export const MAX_REPEATED_WRONG_PROBLEMS = 10;
export const MAX_SQL_PREVIEW_LINES = 40;

const FOOTER_LINE =
  "Paste this report to Claude or Antigravity to get targeted practice problems.";

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatEventDate(ts: string): string {
  return ts.slice(0, 10);
}

function formatDialect(dialect: Dialect): string {
  return dialect === "mysql" ? "MySQL 8" : "PostgreSQL 16";
}

function compareEventsChronologically(a: HistoryEvent, b: HistoryEvent): number {
  return a.ts.localeCompare(b.ts) || a.eventId.localeCompare(b.eventId);
}

function truncateSqlLines(
  sql: string,
  maxLines: number = MAX_SQL_PREVIEW_LINES
): { text: string; truncated: boolean; omittedLines: number } {
  const normalized = sql.replace(/\r\n/g, "\n").replace(/\n+$/, "");
  if (normalized.length === 0) {
    return { text: "", truncated: false, omittedLines: 0 };
  }
  const lines = normalized.split("\n");
  if (lines.length <= maxLines) {
    return { text: normalized, truncated: false, omittedLines: 0 };
  }
  return {
    text: lines.slice(0, maxLines).join("\n"),
    truncated: true,
    omittedLines: lines.length - maxLines,
  };
}

function sqlCodeFence(sql: string): string {
  let maxBackticks = 2;
  for (const match of sql.matchAll(/`+/g)) {
    if (match[0].length > maxBackticks) {
      maxBackticks = match[0].length;
    }
  }
  const fence = "`".repeat(maxBackticks + 1);
  return `${fence}sql\n${sql}\n${fence}`;
}

interface RepeatedWrongEntry {
  problem: ProblemDefinition;
  wrongCount: number;
  solvedLater: boolean;
  dialects: Dialect[];
  traps: TrapTag[];
  latestWrong: SubmissionEvaluatedEvent;
}

interface HeavyHelpEntry {
  problem: ProblemDefinition;
  maxHintTier: 0 | 1 | 2 | 3;
  viewedSolution: boolean;
  latestHelpTs: string;
  solvedSince: boolean;
  needsIndependentRetry: boolean;
}

/**
 * Pure Markdown weakness report builder derived strictly from existing
 * event-sourced history and recomputed user state. Performs no I/O and
 * never reads the system clock directly.
 */
export function buildWeaknessReportMarkdown(input: WeaknessReportInput): string {
  const { problems, events, userState, now, timeline } = input;
  const problemById = new Map(problems.map((p) => [p.id, p]));

  // Ignore events whose problem was removed from the curriculum
  const validEvents = events
    .filter((ev) => problemById.has(ev.problemId))
    .sort(compareEventsChronologically);

  const validSubmissions = validEvents.filter(
    (ev): ev is SubmissionEvaluatedEvent => ev.type === "submission_evaluated"
  );

  // Header stats over existing problems
  const attemptedProblemIds = new Set<string>();
  for (const sub of validSubmissions) {
    attemptedProblemIds.add(sub.problemId);
  }
  for (const p of problems) {
    if ((userState.problemProgress[p.id]?.attempts ?? 0) > 0) {
      attemptedProblemIds.add(p.id);
    }
  }

  let acceptedProblemCount = 0;
  for (const p of problems) {
    const prog = userState.problemProgress[p.id];
    if (prog && (prog.mysqlSolved || prog.postgresSolved)) {
      acceptedProblemCount++;
    }
  }

  const exportedDate = formatLocalDate(now);
  let dataRangeLabel = "No attempts yet";
  if (validEvents.length > 0) {
    const firstDate = formatEventDate(validEvents[0]!.ts);
    const lastDate = formatEventDate(validEvents[validEvents.length - 1]!.ts);
    dataRangeLabel = firstDate === lastDate ? firstDate : `${firstDate} to ${lastDate}`;
  }

  const sections: string[] = [];

  // 1. Header
  sections.push(
    [
      "# SQL Training Ground — Weakness Report",
      "",
      `- **Exported:** ${exportedDate}`,
      `- **Problems Attempted / AC:** ${attemptedProblemIds.size} attempted / ${acceptedProblemCount} AC (${problems.length} total)`,
      `- **Data Range:** ${dataRangeLabel}`,
      ...(timeline ? [`- **Practice Mode:** ${describePracticeMode(timeline)}`] : []),
    ].join("\n")
  );

  // 2. Weakest skills (8 lowest mastery among skills attempted >= 1 time)
  const weakestSkills = userState.skillMastery
    .filter((s) => s.attempts >= 1)
    .sort(
      (a, b) =>
        a.masteryScore - b.masteryScore ||
        b.attempts - a.attempts ||
        a.skillId.localeCompare(b.skillId)
    )
    .slice(0, MAX_WEAK_SKILLS);

  if (weakestSkills.length === 0) {
    sections.push(["## Weakest Skills", "", "No attempts yet."].join("\n"));
  } else {
    const rows = weakestSkills.map((s) => {
      const lastPracticed = s.lastPracticedAt ? formatEventDate(s.lastPracticedAt) : "—";
      return `| \`${s.skillId}\` — ${s.name} | ${s.masteryScore}% | ${s.attempts} | ${lastPracticed} |`;
    });
    sections.push(
      [
        "## Weakest Skills",
        "",
        "| Skill | Mastery | Attempts | Last Practiced |",
        "|---|---:|---:|---|",
        ...rows,
      ].join("\n")
    );
  }

  // 3. Most-hit traps
  const hitTraps = userState.trapStats
    .filter((t) => t.hits > 0)
    .sort(
      (a, b) =>
        b.hits - a.hits ||
        b.failRate - a.failRate ||
        a.trapId.localeCompare(b.trapId)
    );

  if (hitTraps.length === 0) {
    sections.push(
      [
        "## Most-Hit Traps",
        "",
        validSubmissions.length === 0 ? "No attempts yet." : "No traps hit yet.",
      ].join("\n")
    );
  } else {
    const rows = hitTraps.map((t) => {
      const hitPct = `${Math.round(t.failRate * 100)}%`;
      const lastHit = t.lastHitAt ? formatEventDate(t.lastHitAt) : "—";
      return `| \`${t.trapId}\` — ${t.label} | ${t.hits} / ${t.exposures} | ${hitPct} | ${lastHit} |`;
    });
    sections.push(
      [
        "## Most-Hit Traps",
        "",
        "| Trap | Hits / Exposures | Hit Rate | Last Hit |",
        "|---|---:|---:|---|",
        ...rows,
      ].join("\n")
    );
  }

  // 4. Problems with repeated wrong answers (>= 2 non-AC, max 10, unsolved first then most wrong)
  const wrongSubsByProblem = new Map<string, SubmissionEvaluatedEvent[]>();
  for (const sub of validSubmissions) {
    if (sub.verdict === "AC") continue;
    const list = wrongSubsByProblem.get(sub.problemId) ?? [];
    list.push(sub);
    wrongSubsByProblem.set(sub.problemId, list);
  }

  const repeatedWrong: RepeatedWrongEntry[] = [];
  for (const [problemId, wrongSubs] of wrongSubsByProblem.entries()) {
    if (wrongSubs.length < 2) continue;
    const problem = problemById.get(problemId);
    if (!problem) continue;

    const dialectSet = new Set<Dialect>();
    const trapSet = new Set<TrapTag>();
    for (const sub of wrongSubs) {
      dialectSet.add(sub.dialect);
      for (const trap of sub.triggeredTraps) {
        trapSet.add(trap);
      }
    }

    const latestWrong = wrongSubs[wrongSubs.length - 1]!;
    const solvedLater = validSubmissions.some(
      (sub) =>
        sub.problemId === problemId &&
        sub.verdict === "AC" &&
        compareEventsChronologically(sub, latestWrong) > 0
    );

    repeatedWrong.push({
      problem,
      wrongCount: wrongSubs.length,
      solvedLater,
      dialects: Array.from(dialectSet),
      traps: Array.from(trapSet),
      latestWrong,
    });
  }

  repeatedWrong.sort(
    (a, b) =>
      Number(a.solvedLater) - Number(b.solvedLater) ||
      b.wrongCount - a.wrongCount ||
      b.latestWrong.ts.localeCompare(a.latestWrong.ts) ||
      a.problem.id.localeCompare(b.problem.id)
  );
  const topRepeatedWrong = repeatedWrong.slice(0, MAX_REPEATED_WRONG_PROBLEMS);

  if (topRepeatedWrong.length === 0) {
    sections.push(
      [
        "## Problems with Repeated Wrong Answers",
        "",
        validSubmissions.length === 0
          ? "No attempts yet."
          : "No problems with 2 or more non-AC submissions.",
      ].join("\n")
    );
  } else {
    const blocks = topRepeatedWrong.map((entry, idx) => {
      const statusLabel = entry.solvedLater ? "Solved later" : "Still unsolved";
      const dialectList = entry.dialects.map(formatDialect).join(", ");
      const trapList =
        entry.traps.length > 0
          ? entry.traps.map((t) => `\`${t}\` (${TRAP_MAP[t]?.label ?? t})`).join(", ")
          : "None";
      const truncated = truncateSqlLines(entry.latestWrong.sql, MAX_SQL_PREVIEW_LINES);
      const sqlBody = truncated.text || "-- (empty query)";

      const lines = [
        `### ${idx + 1}. ${entry.problem.title} (\`${entry.problem.slug}\`)`,
        `- **Status:** ${statusLabel}`,
        `- **Dialect(s):** ${dialectList}`,
        `- **Wrong Attempts:** ${entry.wrongCount} (latest: ${entry.latestWrong.verdict} on ${formatDialect(entry.latestWrong.dialect)}, ${formatEventDate(entry.latestWrong.ts)})`,
        `- **Traps Hit:** ${trapList}`,
        "",
        sqlCodeFence(sqlBody),
      ];
      if (truncated.truncated) {
        lines.push(
          `_Truncated to ${MAX_SQL_PREVIEW_LINES} lines (${truncated.omittedLines} more ${truncated.omittedLines === 1 ? "line" : "lines"} omitted)._`
        );
      }
      return lines.join("\n");
    });

    sections.push(
      ["## Problems with Repeated Wrong Answers", ...blocks].join("\n\n")
    );
  }

  // 5. Needed heavy help (Hint 2–3 or viewed solution)
  const heavyHelpMap = new Map<
    string,
    { maxHintTier: 0 | 1 | 2 | 3; viewedSolution: boolean; latestHelpTs: string }
  >();

  const recordHelp = (
    problemId: string,
    update: { hintTier?: 0 | 1 | 2 | 3; viewedSolution?: boolean; ts: string }
  ) => {
    const existing = heavyHelpMap.get(problemId) ?? {
      maxHintTier: 0 as 0 | 1 | 2 | 3,
      viewedSolution: false,
      latestHelpTs: "",
    };
    if (update.hintTier && update.hintTier > existing.maxHintTier) {
      existing.maxHintTier = update.hintTier;
    }
    if (update.viewedSolution) {
      existing.viewedSolution = true;
    }
    if (update.ts && update.ts.localeCompare(existing.latestHelpTs) > 0) {
      existing.latestHelpTs = update.ts;
    }
    heavyHelpMap.set(problemId, existing);
  };

  for (const ev of validEvents) {
    if (ev.type === "hint_used" && ev.tier >= 2) {
      recordHelp(ev.problemId, { hintTier: ev.tier, ts: ev.ts });
    } else if (ev.type === "submission_evaluated" && ev.hintsUsedMaxTier >= 2) {
      recordHelp(ev.problemId, { hintTier: ev.hintsUsedMaxTier, ts: ev.ts });
    } else if (ev.type === "solution_viewed") {
      recordHelp(ev.problemId, { viewedSolution: true, ts: ev.ts });
    }
  }

  // Also check userState.problemProgress in case viewedSolution was set in state
  for (const p of problems) {
    const prog = userState.problemProgress[p.id];
    if (prog?.viewedSolution && !heavyHelpMap.get(p.id)?.viewedSolution) {
      recordHelp(p.id, { viewedSolution: true, ts: prog.lastAttemptAt ?? "" });
    }
  }

  const heavyHelpEntries: HeavyHelpEntry[] = [];
  for (const [problemId, info] of heavyHelpMap.entries()) {
    if (info.maxHintTier < 2 && !info.viewedSolution) continue;
    const problem = problemById.get(problemId);
    if (!problem) continue;
    const prog = userState.problemProgress[problemId];
    const solvedAny = Boolean(prog && (prog.mysqlSolved || prog.postgresSolved));
    const needsIndependentRetry = Boolean(prog?.needsIndependentRetry);
    heavyHelpEntries.push({
      problem,
      maxHintTier: info.maxHintTier,
      viewedSolution: info.viewedSolution,
      latestHelpTs: info.latestHelpTs,
      solvedSince: solvedAny && !needsIndependentRetry,
      needsIndependentRetry,
    });
  }

  heavyHelpEntries.sort(
    (a, b) =>
      Number(b.viewedSolution) - Number(a.viewedSolution) ||
      b.maxHintTier - a.maxHintTier ||
      b.latestHelpTs.localeCompare(a.latestHelpTs) ||
      a.problem.id.localeCompare(b.problem.id)
  );

  if (heavyHelpEntries.length === 0) {
    sections.push(
      [
        "## Needed Heavy Help",
        "",
        validEvents.length === 0 ? "No attempts yet." : "None.",
      ].join("\n")
    );
  } else {
    const bullets = heavyHelpEntries.map((entry) => {
      const reasons: string[] = [];
      if (entry.maxHintTier >= 2) reasons.push(`Hint ${entry.maxHintTier}`);
      if (entry.viewedSolution) reasons.push("Viewed solution");
      const skillName = SKILL_MAP[entry.problem.primarySkill]?.name ?? entry.problem.primarySkill;
      const status = entry.needsIndependentRetry
        ? "Needs independent retry"
        : entry.solvedSince
          ? "Solved since"
          : "Unsolved";
      return `- **${entry.problem.title}** (\`${entry.problem.slug}\`, ${entry.problem.difficulty}, ${skillName}) — ${reasons.join(" + ")} · ${status}`;
    });
    sections.push(["## Needed Heavy Help", "", ...bullets].join("\n"));
  }

  // 6. Footer
  sections.push(`---\n${FOOTER_LINE}`);

  return `${sections.join("\n\n")}\n`;
}
