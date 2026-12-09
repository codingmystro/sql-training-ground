import {
  HINT_PENALTIES,
  SKILL_MAP,
  SKILLS,
  TRAPS,
  type Dialect,
  type Difficulty,
  type HistoryEvent,
  type ProblemDefinition,
  type SkillGroupId,
  type SkillId,
  type SubmissionEvaluatedEvent,
  type Track,
  type TrapTag,
} from "@stg/shared";
import { computeSrsCards, type ProblemSrsCard } from "./srs.js";

const WARMUP_PRIORITY_SLUGS: Record<string, number> = {
  "large-countries-overview": 1,
  "authors-viewing-own-articles": 2,
  "priority-recyclable-products-boolean-logic": 3,
  "customer-referee-null-logic": 4,
  "high-spending-paid-customers": 5,
  "classes-with-five-distinct-students": 6,
  "valid-corporate-emails": 7,
  "department-headcount-summary": 8,
};

/**
 * Deterministic learning order:
 * 1) Beginner (easy) — gentle 1-table warm-ups first, then basic GROUP BY & LEFT JOIN
 * 2) Intermediate (medium) — ordered by skill progression
 * 3) Advanced (hard) — ordered by skill progression
 */
export function sortProblemsForCourse(problems: ProblemDefinition[]): ProblemDefinition[] {
  const diffRank: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
  return [...problems].sort((a, b) => {
    const da = diffRank[a.difficulty];
    const db = diffRank[b.difficulty];
    if (da !== db) return da - db;

    if (a.difficulty === "easy") {
      const wa = WARMUP_PRIORITY_SLUGS[a.slug] ?? 99;
      const wb = WARMUP_PRIORITY_SLUGS[b.slug] ?? 99;
      if (wa !== wb) return wa - wb;
    }

    const sa = SKILL_MAP[a.primarySkill]?.order ?? 999;
    const sb = SKILL_MAP[b.primarySkill]?.order ?? 999;
    if (sa !== sb) return sa - sb;

    return a.id.localeCompare(b.id);
  });
}

export interface ProblemProgress {
  problemId: string;
  mysqlSolved: boolean;
  postgresSolved: boolean;
  /** v1.3.0: AC that also passed the big-data speed check ("Faster and Cleaner SQL" course). */
  mysqlFast: boolean;
  postgresFast: boolean;
  /** v1.3.0: AC with no neatness notes ("tidy this query" lessons). */
  mysqlNeat: boolean;
  postgresNeat: boolean;
  attempts: number;
  lastAttemptAt?: string;
  viewedSolution: boolean;
  needsIndependentRetry: boolean;
  submissions: SubmissionEvaluatedEvent[];
}

export interface SkillMasterySummary {
  skillId: SkillId;
  name: string;
  group: SkillGroupId;
  groupLabel: string;
  track: Track;
  order: number;
  summary: string;
  prerequisites: SkillId[];
  masteryScore: number; // 0..100
  solvedProblems: number;
  totalProblems: number;
  attempts: number;
  lastPracticedAt?: string;
}

export interface RoadmapSkillNode extends SkillMasterySummary {
  status: "locked" | "available" | "in_progress" | "mastered";
}

export interface DueReviewItem {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  primarySkill: SkillId;
  overdueDays: number;
  easeFactor: number;
  intervalDays: number;
  suggestedDialect: Dialect;
  lastReviewedAt?: string;
}

export interface TrapStat {
  trapId: TrapTag;
  label: string;
  defenseTip: string;
  exposures: number;
  hits: number;
  failRate: number; // 0..1
  lastHitAt?: string;
}

export interface RecomputedUserState {
  problemProgress: Record<string, ProblemProgress>;
  srsCards: Record<string, ProblemSrsCard>;
  dueReviews: DueReviewItem[];
  skillMastery: SkillMasterySummary[];
  roadmap: RoadmapSkillNode[];
  trapStats: TrapStat[];
  kpis: {
    totalProblems: number;
    solvedAnyCount: number;
    solvedMysqlCount: number;
    solvedPostgresCount: number;
    solvedBothCount: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    streakDays: number;
    overallMastery: number;
    dueReviewsCount: number;
  };
  recentSubmissions: Array<
    SubmissionEvaluatedEvent & {
      problemTitle: string;
      problemSlug: string;
    }
  >;
}

/**
 * Pure deterministic state reconstruction from event-sourced JSONL logs.
 * Rebuilds Mastery Scores, Modified SM-2 Spaced Repetition, Roadmap prerequisite states,
 * Trap Profiler, Solution-Viewed flags, and KPIs safely on every startup or sync update.
 */
export function recomputeUserState(
  problems: ProblemDefinition[],
  events: HistoryEvent[],
  now: Date = new Date()
): RecomputedUserState {
  const problemById = new Map(problems.map((p) => [p.id, p]));
  const problemProgress: Record<string, ProblemProgress> = {};

  for (const p of problems) {
    problemProgress[p.id] = {
      problemId: p.id,
      mysqlSolved: false,
      postgresSolved: false,
      mysqlFast: false,
      postgresFast: false,
      mysqlNeat: false,
      postgresNeat: false,
      attempts: 0,
      viewedSolution: false,
      needsIndependentRetry: false,
      submissions: [],
    };
  }

  const orderedEvents = [...events].sort((a, b) => a.ts.localeCompare(b.ts));
  const submissions = orderedEvents.filter(
    (e): e is SubmissionEvaluatedEvent => e.type === "submission_evaluated"
  );

  // Track trap exposures & hits
  const trapExposures = new Map<TrapTag, number>();
  const trapHits = new Map<TrapTag, number>();
  const trapLastHit = new Map<TrapTag, string>();

  // Track per-skill performance
  const skillScores = new Map<SkillId, number[]>();
  const skillAttempts = new Map<SkillId, number>();
  const skillLastPracticed = new Map<SkillId, string>();
  const skillSolvedProblems = new Map<SkillId, Set<string>>();

  // Track prior WA count per problem+dialect and solution-view timestamps
  const priorWaByKey = new Map<string, number>();
  const lastSolutionViewedMs = new Map<string, number>();
  const ASSISTED_WINDOW_MS = 2 * 60 * 60 * 1000; // 2 hours

  for (const ev of orderedEvents) {
    if (ev.type === "solution_viewed") {
      const prog = problemProgress[ev.problemId] ?? {
        problemId: ev.problemId,
        mysqlSolved: false,
        postgresSolved: false,
        mysqlFast: false,
        postgresFast: false,
        mysqlNeat: false,
        postgresNeat: false,
        attempts: 0,
        viewedSolution: false,
        needsIndependentRetry: false,
        submissions: [],
      };
      problemProgress[ev.problemId] = prog;
      prog.viewedSolution = true;
      // Only flag as needing independent retry if they haven't already solved it cleanly
      if (!prog.mysqlSolved && !prog.postgresSolved) {
        prog.needsIndependentRetry = true;
      }
      lastSolutionViewedMs.set(ev.problemId, new Date(ev.ts).getTime());
      continue;
    }

    if (ev.type !== "submission_evaluated") continue;
    const sub = ev;
    const prob = problemById.get(sub.problemId);
    const prog = problemProgress[sub.problemId] ?? {
      problemId: sub.problemId,
      mysqlSolved: false,
      postgresSolved: false,
      mysqlFast: false,
      postgresFast: false,
      mysqlNeat: false,
      postgresNeat: false,
      attempts: 0,
      viewedSolution: false,
      needsIndependentRetry: false,
      submissions: [],
    };
    problemProgress[sub.problemId] = prog;

    prog.attempts++;
    prog.lastAttemptAt = sub.ts;
    prog.submissions.push(sub);

    const key = `${sub.problemId}:${sub.dialect}`;
    const priorWa = priorWaByKey.get(key) ?? 0;

    const subTimeMs = new Date(sub.ts).getTime();
    const viewedMs = lastSolutionViewedMs.get(sub.problemId);
    const wasSolutionAssisted =
      viewedMs !== undefined && subTimeMs >= viewedMs && subTimeMs - viewedMs <= ASSISTED_WINDOW_MS;

    if (sub.verdict === "AC") {
      if (sub.dialect === "mysql") prog.mysqlSolved = true;
      if (sub.dialect === "postgres") prog.postgresSolved = true;
      if (sub.styleNotes === 0) {
        if (sub.dialect === "mysql") prog.mysqlNeat = true;
        if (sub.dialect === "postgres") prog.postgresNeat = true;
      }
      if (sub.performanceStatus === "fast") {
        if (sub.dialect === "mysql") prog.mysqlFast = true;
        if (sub.dialect === "postgres") prog.postgresFast = true;
      }
      priorWaByKey.set(key, 0);

      if (wasSolutionAssisted) {
        prog.needsIndependentRetry = true;
      } else {
        // Solved cleanly without peeking at the solution in this sitting
        prog.needsIndependentRetry = false;
      }
    } else {
      priorWaByKey.set(key, priorWa + 1);
    }

    if (!prob) continue;

    // Trap exposures: count problem traps on every submission
    const uniqueProblemTraps = new Set(prob.traps);
    for (const trap of uniqueProblemTraps) {
      trapExposures.set(trap, (trapExposures.get(trap) ?? 0) + 1);
    }
    for (const hitTrap of new Set(sub.triggeredTraps)) {
      trapHits.set(hitTrap, (trapHits.get(hitTrap) ?? 0) + 1);
      trapLastHit.set(hitTrap, sub.ts);
      if (!uniqueProblemTraps.has(hitTrap)) {
        trapExposures.set(hitTrap, (trapExposures.get(hitTrap) ?? 0) + 1);
      }
    }

    // Compute attempt quality Q in [0, 1]
    let quality = 0;
    if (sub.verdict === "AC") {
      const waPenalty = 0.08 * Math.min(priorWa, 4);
      const hintPenalty = HINT_PENALTIES[sub.hintsUsedMaxTier] ?? 0;
      quality = Math.max(0.3, 1.0 - waPenalty - hintPenalty);
      if (wasSolutionAssisted) {
        quality = Math.min(quality, 0.35);
      }
    }

    const impactedSkills: SkillId[] = [prob.primarySkill, ...prob.secondarySkills];
    for (const skillId of new Set(impactedSkills)) {
      skillAttempts.set(skillId, (skillAttempts.get(skillId) ?? 0) + 1);
      skillLastPracticed.set(skillId, sub.ts);
      const list = skillScores.get(skillId) ?? [];
      list.push(quality);
      skillScores.set(skillId, list);

      if (sub.verdict === "AC" && !wasSolutionAssisted) {
        const solvedSet = skillSolvedProblems.get(skillId) ?? new Set<string>();
        solvedSet.add(prob.id);
        skillSolvedProblems.set(skillId, solvedSet);
      }
    }
  }

  // Count total available problems per skill
  const problemsPerSkill = new Map<SkillId, number>();
  for (const p of problems) {
    for (const skillId of new Set<SkillId>([p.primarySkill, ...p.secondarySkills])) {
      problemsPerSkill.set(skillId, (problemsPerSkill.get(skillId) ?? 0) + 1);
    }
  }

  // Build 34-skill Mastery Summary
  const skillMastery: SkillMasterySummary[] = SKILLS.map((skill) => {
    const scores = skillScores.get(skill.id) ?? [];
    const solvedSet = skillSolvedProblems.get(skill.id) ?? new Set<string>();
    const totalProblems = problemsPerSkill.get(skill.id) ?? 0;
    const lastTs = skillLastPracticed.get(skill.id);

    let mastery = 0;
    if (scores.length > 0) {
      let ewma = scores[0]!;
      for (let i = 1; i < scores.length; i++) {
        ewma = 0.45 * scores[i]! + 0.55 * ewma;
      }

      const targetBreadth = Math.min(Math.max(totalProblems, 1), 3);
      const breadthFactor = Math.min(1, 0.55 + 0.45 * (solvedSet.size / targetBreadth));
      mastery = ewma * breadthFactor * 100;

      if (lastTs) {
        const daysSince = (now.getTime() - new Date(lastTs).getTime()) / (1000 * 60 * 60 * 24);
        if (daysSince > 14) {
          const decay = Math.min(20, (daysSince - 14) * 0.7);
          mastery = Math.max(0, mastery - decay);
        }
      }
    }

    return {
      skillId: skill.id,
      name: skill.name,
      group: skill.group,
      groupLabel: skill.groupLabel,
      track: skill.track,
      order: skill.order,
      summary: skill.summary,
      prerequisites: [...skill.prerequisites],
      masteryScore: Math.round(mastery),
      solvedProblems: solvedSet.size,
      totalProblems,
      attempts: skillAttempts.get(skill.id) ?? 0,
      lastPracticedAt: lastTs,
    };
  });

  // Build Roadmap prerequisite status graph
  const masteryBySkill = new Map(skillMastery.map((s) => [s.skillId, s]));
  const roadmap: RoadmapSkillNode[] = skillMastery.map((skill) => {
    const prereqsMet = skill.prerequisites.every((pid) => {
      const pre = masteryBySkill.get(pid);
      return Boolean(pre && (pre.masteryScore >= 60 || pre.solvedProblems >= 1));
    });

    let status: RoadmapSkillNode["status"];
    if (skill.masteryScore >= 80 && skill.solvedProblems >= 1) {
      status = "mastered";
    } else if (skill.attempts > 0 || skill.solvedProblems > 0) {
      status = "in_progress";
    } else if (prereqsMet) {
      status = "available";
    } else {
      status = "locked";
    }

    return { ...skill, status };
  });

  // Spaced Repetition (Modified SM-2)
  const srsCards = computeSrsCards(problems, events, now);
  const dueReviews: DueReviewItem[] = problems
    .filter((p) => srsCards[p.id]?.isDue)
    .map((p) => {
      const card = srsCards[p.id]!;
      return {
        problemId: p.id,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        primarySkill: p.primarySkill,
        overdueDays: card.overdueDays,
        easeFactor: card.easeFactor,
        intervalDays: card.intervalDays,
        suggestedDialect: card.suggestedDialect,
        lastReviewedAt: card.lastReviewedAt,
      };
    })
    .sort((a, b) => b.overdueDays - a.overdueDays || a.easeFactor - b.easeFactor);

  // Build Trap Stats sorted by hits & fail rate
  const trapStats: TrapStat[] = TRAPS.map((trap) => {
    const exposures = trapExposures.get(trap.id) ?? 0;
    const hits = trapHits.get(trap.id) ?? 0;
    return {
      trapId: trap.id,
      label: trap.label,
      defenseTip: trap.defenseTip,
      exposures,
      hits,
      failRate: exposures > 0 ? Number((hits / exposures).toFixed(3)) : 0,
      lastHitAt: trapLastHit.get(trap.id),
    };
  }).sort((a, b) => b.hits - a.hits || b.failRate - a.failRate);

  // KPIs
  let solvedAnyCount = 0;
  let solvedMysqlCount = 0;
  let solvedPostgresCount = 0;
  let solvedBothCount = 0;

  for (const p of problems) {
    const prog = problemProgress[p.id];
    if (!prog) continue;
    if (prog.mysqlSolved) solvedMysqlCount++;
    if (prog.postgresSolved) solvedPostgresCount++;
    if (prog.mysqlSolved || prog.postgresSolved) solvedAnyCount++;
    if (prog.mysqlSolved && prog.postgresSolved) solvedBothCount++;
  }

  const acceptedSubmissions = submissions.filter((s) => s.verdict === "AC").length;
  const streakDays = computeStreakDays(submissions, now);

  const activeSkills = skillMastery.filter((s) => s.totalProblems > 0);
  const overallMastery =
    activeSkills.length > 0
      ? Math.round(activeSkills.reduce((acc, s) => acc + s.masteryScore, 0) / activeSkills.length)
      : 0;

  for (const prog of Object.values(problemProgress)) {
    prog.submissions.sort((a, b) => b.ts.localeCompare(a.ts));
  }

  const recentSubmissions = [...submissions]
    .sort((a, b) => b.ts.localeCompare(a.ts))
    .slice(0, 20)
    .map((s) => {
      const p = problemById.get(s.problemId);
      return {
        ...s,
        problemTitle: p?.title ?? s.problemId,
        problemSlug: p?.slug ?? s.problemId,
      };
    });

  return {
    problemProgress,
    srsCards,
    dueReviews,
    skillMastery,
    roadmap,
    trapStats,
    kpis: {
      totalProblems: problems.length,
      solvedAnyCount,
      solvedMysqlCount,
      solvedPostgresCount,
      solvedBothCount,
      totalSubmissions: submissions.length,
      acceptedSubmissions,
      streakDays,
      overallMastery,
      dueReviewsCount: dueReviews.length,
    },
    recentSubmissions,
  };
}

function computeStreakDays(submissions: SubmissionEvaluatedEvent[], now: Date): number {
  const activeDates = new Set(submissions.map((s) => s.ts.slice(0, 10)));
  if (activeDates.size === 0) return 0;

  const cursor = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayStr = cursor.toISOString().slice(0, 10);
  if (!activeDates.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let streak = 0;
  while (activeDates.has(cursor.toISOString().slice(0, 10))) {
    streak++;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}
