import type { RoadmapSkillNode } from "./recompute.js";
import type {
  Difficulty,
  HistoryEvent,
  ProblemDefinition,
  RoundStartedEvent,
  SkillId,
  SubmissionEvaluatedEvent,
  TrapTag,
} from "@stg/shared";

/**
 * Practice rounds.
 *
 * Round 1 is the "mistake round": everything is allowed and nothing in it is measured.
 * From round 2 on, results feed mastery, trap stats and the Weakness Report.
 * A problem counts as mastered only after a clean solve in a measured round.
 *
 * Pure: no I/O, no clock. A submission's round is derived from its timestamp, so history
 * written before rounds existed is simply round 1 and needs no migration.
 */

export const FIRST_MEASURED_ROUND = 2;

export interface RoundStart {
  round: number;
  /** null for round 1, which starts at the beginning of history. */
  startedAt: string | null;
}

export interface RoundTimeline {
  currentRound: number;
  starts: RoundStart[];
}

/**
 * Turns round markers (possibly from several synced machines) into a clean timeline.
 * Rounds must start in order 2, 3, 4...; the earliest marker for each round wins, so two
 * machines both pressing "Start Round 2" offline still yield one Round 2. A marker that
 * skips a round (e.g. round 4 while round 3 never synced) is ignored rather than guessed.
 */
export function buildRoundTimeline(roundEvents: RoundStartedEvent[]): RoundTimeline {
  const sorted = [...roundEvents].sort(
    (a, b) => a.ts.localeCompare(b.ts) || a.eventId.localeCompare(b.eventId)
  );
  const starts: RoundStart[] = [{ round: 1, startedAt: null }];
  let expected = FIRST_MEASURED_ROUND;
  for (const ev of sorted) {
    if (ev.round !== expected) continue;
    starts.push({ round: ev.round, startedAt: ev.ts });
    expected++;
  }
  return { currentRound: starts[starts.length - 1]!.round, starts };
}

/** The round an event at `ts` belongs to. An event at the exact start instant joins the new round. */
export function roundAt(ts: string, timeline: RoundTimeline): number {
  let round = 1;
  for (const start of timeline.starts) {
    if (start.startedAt === null || ts.localeCompare(start.startedAt) >= 0) {
      round = start.round;
    } else {
      break;
    }
  }
  return round;
}

export function isMeasuredRound(round: number): boolean {
  return round >= FIRST_MEASURED_ROUND;
}

/**
 * Events that count toward stats: everything from measured rounds. Bookmarks are not
 * performance, so they are always kept.
 */
export function filterMeasuredEvents(events: HistoryEvent[], timeline: RoundTimeline): HistoryEvent[] {
  return events.filter(
    (ev) => ev.type === "problem_bookmarked" || isMeasuredRound(roundAt(ev.ts, timeline))
  );
}

// ---------------------------------------------------------------------------
// Per-problem growth
// ---------------------------------------------------------------------------

/**
 * What counts as "clean":
 * - strict: first submit of the round is AC, with no hint and no solution before it.
 * - allow_hint_1: same, but Hint 1 (a pure nudge) is allowed.
 */
export type CleanRule = "strict" | "allow_hint_1";
export const DEFAULT_CLEAN_RULE: CleanRule = "strict";

export type RoundResultStatus = "clean" | "solved" | "unsolved";

export interface ProblemRoundResult {
  round: number;
  status: RoundResultStatus;
  submissions: number;
  /** Non-AC submissions before the first AC; null when never solved in this round. */
  wrongBeforeAc: number | null;
  maxHintTier: 0 | 1 | 2 | 3;
  viewedSolution: boolean;
  trapsHit: TrapTag[];
}

export type GrowthStatus =
  | "mastered" // latest result is clean, in a measured round
  | "improving" // latest measured result is better than the first, but not clean yet
  | "struggling" // latest measured result is no better than the first
  | "not_retried" // only practiced in round 1 so far
  | "not_started";

export interface ProblemGrowth {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  primarySkill: SkillId;
  results: ProblemRoundResult[];
  status: GrowthStatus;
}

export interface RoundSummary {
  round: number;
  startedAt: string | null;
  measured: boolean;
  attempted: number;
  clean: number;
  solved: number;
  unsolved: number;
  wrongSubmissions: number;
  trapHits: number;
}

export interface ProfileReport {
  currentRound: number;
  firstMeasuredRound: number;
  cleanRule: CleanRule;
  rounds: RoundSummary[];
  problems: ProblemGrowth[];
  totals: Record<GrowthStatus, number>;
}

function maxHintAllowed(rule: CleanRule): 0 | 1 {
  return rule === "allow_hint_1" ? 1 : 0;
}

/** Evaluates one problem's events inside one round. Events must be chronological. */
export function evaluateRound(
  round: number,
  roundEvents: HistoryEvent[],
  rule: CleanRule = DEFAULT_CLEAN_RULE
): ProblemRoundResult | null {
  const allowed = maxHintAllowed(rule);
  let helpBeforeFirstSubmit = false;
  let firstSubmit: SubmissionEvaluatedEvent | null = null;
  let submissions = 0;
  let wrongBeforeAc = 0;
  let solved = false;
  let maxHintTier: 0 | 1 | 2 | 3 = 0;
  let viewedSolution = false;
  const traps = new Set<TrapTag>();
  let touched = false;

  for (const ev of roundEvents) {
    if (ev.type === "hint_used") {
      touched = true;
      if (ev.tier > maxHintTier) maxHintTier = ev.tier;
      if (!firstSubmit && ev.tier > allowed) helpBeforeFirstSubmit = true;
    } else if (ev.type === "solution_viewed") {
      touched = true;
      viewedSolution = true;
      if (!firstSubmit) helpBeforeFirstSubmit = true;
    } else if (ev.type === "submission_evaluated") {
      touched = true;
      submissions++;
      if (ev.hintsUsedMaxTier > maxHintTier) maxHintTier = ev.hintsUsedMaxTier;
      for (const t of ev.triggeredTraps) traps.add(t);
      if (!firstSubmit) firstSubmit = ev;
      if (!solved) {
        if (ev.verdict === "AC") solved = true;
        else wrongBeforeAc++;
      }
    }
  }

  if (!touched) return null;

  const clean =
    firstSubmit !== null &&
    firstSubmit.verdict === "AC" &&
    !helpBeforeFirstSubmit &&
    firstSubmit.hintsUsedMaxTier <= allowed;

  return {
    round,
    status: clean ? "clean" : solved ? "solved" : "unsolved",
    submissions,
    wrongBeforeAc: solved ? wrongBeforeAc : null,
    maxHintTier,
    viewedSolution,
    trapsHit: [...traps].sort(),
  };
}

const STATUS_RANK: Record<RoundResultStatus, number> = { unsolved: 0, solved: 1, clean: 2 };

/** True when `later` is a strictly better result than `earlier`. */
function isBetter(later: ProblemRoundResult, earlier: ProblemRoundResult): boolean {
  const lr = STATUS_RANK[later.status];
  const er = STATUS_RANK[earlier.status];
  if (lr !== er) return lr > er;
  if (later.status === "solved") {
    // Both solved after help or mistakes: fewer wrong tries, then less help, is growth.
    const lw = later.wrongBeforeAc ?? 0;
    const ew = earlier.wrongBeforeAc ?? 0;
    if (lw !== ew) return lw < ew;
    const lh = later.maxHintTier + (later.viewedSolution ? 4 : 0);
    const eh = earlier.maxHintTier + (earlier.viewedSolution ? 4 : 0);
    return lh < eh;
  }
  return false;
}

export function classifyGrowth(results: ProblemRoundResult[]): GrowthStatus {
  if (results.length === 0) return "not_started";
  const latest = results[results.length - 1]!;
  if (!isMeasuredRound(latest.round)) return "not_retried";
  if (latest.status === "clean") return "mastered";
  return isBetter(latest, results[0]!) ? "improving" : "struggling";
}

export function buildProfileReport(
  problems: ProblemDefinition[],
  events: HistoryEvent[],
  roundEvents: RoundStartedEvent[],
  options: { cleanRule?: CleanRule } = {}
): ProfileReport {
  const rule = options.cleanRule ?? DEFAULT_CLEAN_RULE;
  const timeline = buildRoundTimeline(roundEvents);
  const problemIds = new Set(problems.map((p) => p.id));

  // problemId -> round -> chronological events
  const grouped = new Map<string, Map<number, HistoryEvent[]>>();
  const ordered = [...events].sort(
    (a, b) => a.ts.localeCompare(b.ts) || a.eventId.localeCompare(b.eventId)
  );
  for (const ev of ordered) {
    if (ev.type === "problem_bookmarked" || ev.type === "problem_skipped") continue;
    if (!problemIds.has(ev.problemId)) continue;
    const round = roundAt(ev.ts, timeline);
    const byRound = grouped.get(ev.problemId) ?? new Map<number, HistoryEvent[]>();
    const list = byRound.get(round) ?? [];
    list.push(ev);
    byRound.set(round, list);
    grouped.set(ev.problemId, byRound);
  }

  const summaries = new Map<number, RoundSummary>(
    timeline.starts.map((s) => [
      s.round,
      {
        round: s.round,
        startedAt: s.startedAt,
        measured: isMeasuredRound(s.round),
        attempted: 0,
        clean: 0,
        solved: 0,
        unsolved: 0,
        wrongSubmissions: 0,
        trapHits: 0,
      },
    ])
  );

  for (const ev of ordered) {
    if (ev.type !== "submission_evaluated" || !problemIds.has(ev.problemId)) continue;
    const summary = summaries.get(roundAt(ev.ts, timeline));
    if (!summary) continue;
    if (ev.verdict !== "AC") summary.wrongSubmissions++;
    summary.trapHits += new Set(ev.triggeredTraps).size;
  }

  const totals: Record<GrowthStatus, number> = {
    mastered: 0,
    improving: 0,
    struggling: 0,
    not_retried: 0,
    not_started: 0,
  };

  const growth: ProblemGrowth[] = problems.map((p) => {
    const byRound = grouped.get(p.id);
    const results: ProblemRoundResult[] = [];
    if (byRound) {
      for (const round of [...byRound.keys()].sort((a, b) => a - b)) {
        const result = evaluateRound(round, byRound.get(round)!, rule);
        if (!result) continue;
        results.push(result);
        const summary = summaries.get(round);
        if (summary) {
          summary.attempted++;
          summary[result.status]++;
        }
      }
    }
    const status = classifyGrowth(results);
    totals[status]++;
    return {
      problemId: p.id,
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      primarySkill: p.primarySkill,
      results,
      status,
    };
  });

  return {
    currentRound: timeline.currentRound,
    firstMeasuredRound: FIRST_MEASURED_ROUND,
    cleanRule: rule,
    rounds: timeline.starts.map((s) => summaries.get(s.round)!),
    problems: growth,
    totals,
  };
}

/**
 * The roadmap mixes both views: unlocking and "in progress" follow everything you have
 * practiced (round 1 included, so the map does not look untouched during the mistake
 * round), while "mastered" and the mastery numbers come from measured rounds only.
 */
export function mergeRoadmapStatus(
  measured: RoadmapSkillNode[],
  all: RoadmapSkillNode[]
): RoadmapSkillNode[] {
  const allById = new Map(all.map((n) => [n.skillId, n]));
  return measured.map((node) => {
    const practiced = allById.get(node.skillId);
    if (node.status === "mastered" || !practiced) return node;
    const status = practiced.status === "mastered" ? "in_progress" : practiced.status;
    return { ...node, status };
  });
}
