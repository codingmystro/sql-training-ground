import type { RoadmapSkillNode } from "./recompute.js";
import type {
  Difficulty,
  HistoryEvent,
  ProblemDefinition,
  TrainingEvent,
  SkillId,
  SubmissionEvaluatedEvent,
  TrapTag,
} from "@stg/shared";

/**
 * Two practice modes.
 *
 * - Normal Practice: works as the app always has; every result counts toward stats.
 *   All history from before training existed is Normal Practice.
 * - Dragon Warrior Training: practice in rounds. Round 1 is the "mistake round": nothing
 *   in it is measured. From round 2 on, results feed mastery, trap stats and the Weakness
 *   Report. A problem is mastered only after a clean solve in a measured round.
 *   Leaving training and coming back resumes the same round.
 *
 * Pure: no I/O, no clock. An event's mode and round are derived from its timestamp.
 */

export const FIRST_MEASURED_ROUND = 2;

export type PracticeMode = "normal" | "training";

export interface RoundStart {
  round: number;
  startedAt: string;
}

/** A stretch of time with one mode (and, in training, one round). */
interface Segment {
  from: string;
  round: number | null; // null = Normal Practice
}

export interface TrainingTimeline {
  mode: PracticeMode;
  /** 0 until training is entered for the first time. */
  currentRound: number;
  starts: RoundStart[];
  segments: Segment[];
}

/**
 * Turns markers (possibly from several synced machines) into a clean timeline, applied
 * in time order. Rounds must go 2, 3, 4...; a duplicate (two machines both pressing
 * "Start Round 2" offline) or a skipped round is ignored rather than guessed. Starting a
 * round only counts once training has begun, and it also switches into training.
 */
export function buildTrainingTimeline(trainingEvents: TrainingEvent[]): TrainingTimeline {
  const sorted = [...trainingEvents].sort(
    (a, b) => a.ts.localeCompare(b.ts) || a.eventId.localeCompare(b.eventId)
  );
  let mode: PracticeMode = "normal";
  let round = 0;
  const starts: RoundStart[] = [];
  const segments: Segment[] = [];
  const mark = (ts: string) => segments.push({ from: ts, round: mode === "training" ? round : null });

  for (const ev of sorted) {
    if (ev.type === "training_mode") {
      const next: PracticeMode = ev.enabled ? "training" : "normal";
      if (next === mode) continue;
      mode = next;
      if (mode === "training" && round === 0) {
        round = 1;
        starts.push({ round: 1, startedAt: ev.ts });
      }
      mark(ev.ts);
    } else {
      if (round === 0 || ev.round !== round + 1) continue;
      round = ev.round;
      mode = "training";
      starts.push({ round, startedAt: ev.ts });
      mark(ev.ts);
    }
  }
  return { mode, currentRound: round, starts, segments };
}

/**
 * The training round an event at `ts` belongs to, or null for Normal Practice.
 * An event at the exact instant of a switch belongs to the new mode/round.
 */
export function roundAt(ts: string, timeline: TrainingTimeline): number | null {
  let round: number | null = null;
  for (const seg of timeline.segments) {
    if (ts.localeCompare(seg.from) >= 0) round = seg.round;
    else break;
  }
  return round;
}

export function isMeasuredRound(round: number | null): boolean {
  return round === null || round >= FIRST_MEASURED_ROUND;
}

/**
 * Events that count toward stats: Normal Practice plus measured training rounds.
 * Only round 1 of training is left out. Bookmarks are not performance, so they are kept.
 */
export function filterMeasuredEvents(events: HistoryEvent[], timeline: TrainingTimeline): HistoryEvent[] {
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
 *   A correct-but-slow answer still counts as clean (you solved it on your own); it is
 *   flagged with `slow` so the Profile can show "clean · slow" as something to speed up.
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
  /** The first submit was correct but slow on the speed check's big data. */
  slow?: boolean;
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
  startedAt: string;
  measured: boolean;
  attempted: number;
  clean: number;
  solved: number;
  unsolved: number;
  wrongSubmissions: number;
  trapHits: number;
}

export interface ProfileReport {
  mode: PracticeMode;
  /** 0 until training is entered for the first time. */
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
    ...(firstSubmit?.verdict === "AC" && firstSubmit.performanceStatus === "slow" ? { slow: true } : {}),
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
  if (latest.round < FIRST_MEASURED_ROUND) return "not_retried";
  if (latest.status === "clean") return "mastered";
  return isBetter(latest, results[0]!) ? "improving" : "struggling";
}

export function buildProfileReport(
  problems: ProblemDefinition[],
  events: HistoryEvent[],
  trainingEvents: TrainingEvent[],
  options: { cleanRule?: CleanRule } = {}
): ProfileReport {
  const rule = options.cleanRule ?? DEFAULT_CLEAN_RULE;
  const timeline = buildTrainingTimeline(trainingEvents);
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
    if (round === null) continue; // Normal Practice is not part of training growth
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
    const round = roundAt(ev.ts, timeline);
    const summary = round === null ? undefined : summaries.get(round);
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
    mode: timeline.mode,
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
