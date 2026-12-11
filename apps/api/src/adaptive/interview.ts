import { ulid } from "ulid";
import {
  SKILL_MAP,
  type Dialect,
  type InterviewAttemptEvent,
  type InterviewEvent,
  type ProblemDefinition,
} from "@stg/shared";
import type { RecomputedUserState } from "./recompute.js";
import { isCuratedProblem, type AdaptiveSessionItem } from "./session-builder.js";

export const TIMED_INTERVIEW_SECONDS = 30 * 60; // 30 minutes
export const TIMED_INTERVIEW_COUNT = 3;

export interface TimedInterviewSession {
  sessionId: string;
  mode: "balanced";
  createdAt: string;
  isTimedInterview: true;
  timeLimitSec: number;
  poolSource: "practiced" | "mixed_fallback";
  practicedPoolSize: number;
  items: AdaptiveSessionItem[];
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Picks 3 random curated problems that the learner has mastered or attempted,
 * for a 30-minute timed SQL interview (no hints, no AI Coach).
 *
 * When a learner has attempted fewer than 3 problems so far, fills remaining
 * slots randomly from other curated problems and marks `poolSource: "mixed_fallback"`.
 */
export function buildTimedInterviewSession(
  allProblems: ProblemDefinition[],
  state: RecomputedUserState,
  opts: { count?: number; timeLimitSec?: number; dialect?: Dialect; rng?: () => number } = {},
): TimedInterviewSession {
  const rng = opts.rng ?? Math.random;
  const count = Math.min(Math.max(opts.count ?? TIMED_INTERVIEW_COUNT, 1), 5);
  const timeLimitSec = opts.timeLimitSec ?? TIMED_INTERVIEW_SECONDS;
  const curated = allProblems.filter(isCuratedProblem);

  const practiced = curated.filter((p) => {
    const prog = state.problemProgress[p.id];
    return Boolean(prog && (prog.attempts > 0 || prog.mysqlSolved || prog.postgresSolved));
  });

  const practicedShuffled = shuffleWithRng(practiced, rng);
  const picked: ProblemDefinition[] = practicedShuffled.slice(0, count);
  let poolSource: "practiced" | "mixed_fallback" = "practiced";

  if (picked.length < count) {
    poolSource = "mixed_fallback";
    const pickedIds = new Set(picked.map((p) => p.id));
    const others = shuffleWithRng(
      curated.filter((p) => !pickedIds.has(p.id)),
      rng,
    );
    picked.push(...others.slice(0, count - picked.length));
  }

  const pickDialect = (p: ProblemDefinition): Dialect => {
    if (opts.dialect) return opts.dialect;
    const prog = state.problemProgress[p.id];
    if (prog?.mysqlSolved && !prog?.postgresSolved) return "postgres";
    if (prog?.postgresSolved && !prog?.mysqlSolved) return "mysql";
    return "mysql";
  };

  const items: AdaptiveSessionItem[] = picked.map((p) => ({
    problemId: p.id,
    slug: p.slug,
    title: p.title,
    difficulty: p.difficulty,
    track: p.track,
    primarySkill: p.primarySkill,
    primarySkillName: SKILL_MAP[p.primarySkill]?.name ?? p.primarySkill,
    reason: "spaced_review",
    reasonDetail: "Timed SQL Interview (30 min · no hints)",
    suggestedDialect: pickDialect(p),
  }));

  return {
    sessionId: `int_${ulid()}`,
    mode: "balanced",
    createdAt: new Date().toISOString(),
    isTimedInterview: true,
    timeLimitSec,
    poolSource,
    practicedPoolSize: practiced.length,
    items,
  };
}

export interface InterviewHistorySummary {
  totalAttempts: number;
  totalSolved: number;
  totalQuestions: number;
  averageScorePct: number;
  bestTimeSec: number | null;
  attempts: InterviewAttemptEvent[];
}

export function summarizeInterviewAttempts(events: InterviewEvent[]): InterviewHistorySummary {
  const attempts = events
    .filter((e): e is InterviewAttemptEvent => e.type === "interview_attempt")
    .sort((a, b) => b.ts.localeCompare(a.ts));

  const totalAttempts = attempts.length;
  const totalSolved = attempts.reduce((sum, a) => sum + a.solvedCount, 0);
  const totalQuestions = attempts.reduce((sum, a) => sum + a.totalQuestions, 0);
  const averageScorePct = totalQuestions > 0 ? Math.round((totalSolved / totalQuestions) * 100) : 0;

  const fullSolves = attempts.filter((a) => a.solvedCount === a.totalQuestions);
  const bestTimeSec =
    fullSolves.length > 0 ? Math.min(...fullSolves.map((a) => a.totalTimeSec)) : null;

  return {
    totalAttempts,
    totalSolved,
    totalQuestions,
    averageScorePct,
    bestTimeSec,
    attempts,
  };
}
