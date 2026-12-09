import { ulid } from "ulid";
import {
  SKILL_MAP,
  TRAP_MAP,
  type Dialect,
  type Difficulty,
  type ProblemDefinition,
  type SkillGroupId,
  type SkillId,
  type Track,
  type TrapTag,
} from "@stg/shared";
import type { RecomputedUserState } from "./recompute.js";

export type SessionMode = "balanced" | "weakness_drill" | "spaced_review" | "topic_focus";

export interface BuildSessionOptions {
  mode: SessionMode;
  count?: number;
  track?: Track;
  skillGroup?: SkillGroupId;
  skillId?: SkillId;
  trapId?: TrapTag;
}

export interface AdaptiveSessionItem {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  track: Track;
  primarySkill: SkillId;
  primarySkillName: string;
  reason: "weakness_drill" | "spaced_review" | "roadmap_frontier" | "topic_focus";
  reasonDetail: string;
  suggestedDialect: Dialect;
}

export interface AdaptiveSession {
  sessionId: string;
  mode: SessionMode;
  createdAt: string;
  items: AdaptiveSessionItem[];
  recommendedAiGap?: {
    skillId: SkillId;
    skillName: string;
    traps: TrapTag[];
  };
}

/**
 * Selects an optimal sequence of SQL problems for a training session
 * based on Weakness/Trap profile, SM-2 due reviews, and Roadmap prerequisites.
 */
/** True for human-reviewed problems; AI-generated ones are excluded from queues and mock tests. */
export function isCuratedProblem(p: Pick<ProblemDefinition, "source">): boolean {
  return p.source === "curated";
}

export function buildAdaptiveSession(
  allProblems: ProblemDefinition[],
  state: RecomputedUserState,
  options: BuildSessionOptions
): AdaptiveSession {
  // Practice queues only draw from human-reviewed problems. AI-generated problems are
  // verified by machine only, so they stay available in the list but are never queued.
  const problems = allProblems.filter(isCuratedProblem);
  const count = Math.min(Math.max(options.count ?? 4, 1), 10);
  const pickedIds = new Set<string>();
  const items: AdaptiveSessionItem[] = [];

  const masteryBySkill = new Map(state.skillMastery.map((s) => [s.skillId, s]));
  const roadmapBySkill = new Map(state.roadmap.map((r) => [r.skillId, r]));
  const trapHitsById = new Map(state.trapStats.map((t) => [t.trapId, t]));

  const pickDialect = (p: ProblemDefinition): Dialect => {
    const prog = state.problemProgress[p.id];
    const srs = state.srsCards[p.id];
    if (prog?.mysqlSolved && !prog?.postgresSolved) return "postgres";
    if (prog?.postgresSolved && !prog?.mysqlSolved) return "mysql";
    return srs?.suggestedDialect ?? "mysql";
  };

  const pushProblem = (
    p: ProblemDefinition,
    reason: AdaptiveSessionItem["reason"],
    reasonDetail: string
  ): boolean => {
    if (pickedIds.has(p.id) || items.length >= count) return false;
    pickedIds.add(p.id);
    items.push({
      problemId: p.id,
      slug: p.slug,
      title: p.title,
      difficulty: p.difficulty,
      track: p.track,
      primarySkill: p.primarySkill,
      primarySkillName: SKILL_MAP[p.primarySkill]?.name ?? p.primarySkill,
      reason,
      reasonDetail,
      suggestedDialect: pickDialect(p),
    });
    return true;
  };

  // Helper rankings
  const scoreWeakness = (p: ProblemDefinition): number => {
    const prog = state.problemProgress[p.id];
    const skillM = masteryBySkill.get(p.primarySkill)?.masteryScore ?? 0;
    const trapScore = p.traps.reduce((sum, t) => sum + (trapHitsById.get(t)?.hits ?? 0) * 18, 0);
    const unsolvedBonus = !(prog?.mysqlSolved || prog?.postgresSolved) ? 35 : !(prog?.mysqlSolved && prog?.postgresSolved) ? 15 : 0;
    return (100 - skillM) + trapScore + unsolvedBonus;
  };

  const getWeaknessCandidates = () =>
    [...problems].sort((a, b) => scoreWeakness(b) - scoreWeakness(a));

  const getDueCandidates = () =>
    [...problems]
      .filter((p) => state.srsCards[p.id]?.isDue)
      .sort((a, b) => {
        const ca = state.srsCards[a.id]!;
        const cb = state.srsCards[b.id]!;
        return cb.overdueDays - ca.overdueDays || ca.easeFactor - cb.easeFactor;
      });

  const getFrontierCandidates = () =>
    [...problems]
      .filter((p) => {
        const prog = state.problemProgress[p.id];
        const solvedBoth = Boolean(prog?.mysqlSolved && prog?.postgresSolved);
        const rm = roadmapBySkill.get(p.primarySkill);
        return !solvedBoth && (rm?.status === "available" || rm?.status === "in_progress");
      })
      .sort((a, b) => {
        const oa = SKILL_MAP[a.primarySkill]?.order ?? 99;
        const ob = SKILL_MAP[b.primarySkill]?.order ?? 99;
        const solvedA = state.problemProgress[a.id]?.mysqlSolved || state.problemProgress[a.id]?.postgresSolved ? 1 : 0;
        const solvedB = state.problemProgress[b.id]?.mysqlSolved || state.problemProgress[b.id]?.postgresSolved ? 1 : 0;
        return solvedA - solvedB || oa - ob;
      });

  if (options.mode === "topic_focus") {
    const filtered = problems.filter((p) => {
      if (options.track && p.track !== options.track) return false;
      if (options.skillGroup && SKILL_MAP[p.primarySkill]?.group !== options.skillGroup) return false;
      if (options.skillId && p.primarySkill !== options.skillId && !p.secondarySkills.includes(options.skillId)) {
        return false;
      }
      if (options.trapId && !p.traps.includes(options.trapId)) return false;
      return true;
    });
    const sorted = filtered.sort((a, b) => scoreWeakness(b) - scoreWeakness(a));
    for (const p of sorted) {
      const focusLabel = options.skillId
        ? `Focused on ${SKILL_MAP[options.skillId]?.name}`
        : options.trapId
          ? `Drilling trap: ${TRAP_MAP[options.trapId]?.label}`
          : options.track === "advanced"
            ? "Advanced SQL Focus"
            : "Topic Focus";
      pushProblem(p, "topic_focus", focusLabel);
    }
  } else if (options.mode === "weakness_drill") {
    for (const p of getWeaknessCandidates()) {
      const topHitTrap = p.traps.find((t) => (trapHitsById.get(t)?.hits ?? 0) > 0);
      const detail = topHitTrap
        ? `Targets frequent trap: ${TRAP_MAP[topHitTrap]?.label}`
        : `Low mastery skill (${masteryBySkill.get(p.primarySkill)?.masteryScore ?? 0}%)`;
      pushProblem(p, "weakness_drill", detail);
    }
  } else if (options.mode === "spaced_review") {
    for (const p of getDueCandidates()) {
      const card = state.srsCards[p.id]!;
      const detail =
        card.overdueDays > 0
          ? `Overdue by ${card.overdueDays}d · Switch to ${card.suggestedDialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"}`
          : `Due today · Switch to ${card.suggestedDialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"}`;
      pushProblem(p, "spaced_review", detail);
    }
    // Fallback: solved in only 1 dialect -> great for cross-dialect reinforcement
    if (items.length < count) {
      const singleDialectSolved = problems.filter((p) => {
        const prog = state.problemProgress[p.id];
        return Boolean(prog && (prog.mysqlSolved !== prog.postgresSolved));
      });
      for (const p of singleDialectSolved) {
        pushProblem(p, "spaced_review", `Cross-dialect reinforcement (${pickDialect(p) === "mysql" ? "MySQL 8" : "PG 16"})`);
      }
    }
  } else {
    // Balanced mode: ~50% Weakness/Trap Drill, ~25% Spaced Review, ~25% Roadmap Frontier
    const reviewQuota = Math.max(1, Math.round(count * 0.25));
    const frontierQuota = Math.max(1, Math.round(count * 0.25));
    const weaknessQuota = Math.max(1, count - reviewQuota - frontierQuota);

    let addedWeak = 0;
    for (const p of getWeaknessCandidates()) {
      if (addedWeak >= weaknessQuota) break;
      const topHitTrap = p.traps.find((t) => (trapHitsById.get(t)?.hits ?? 0) > 0);
      const detail = topHitTrap
        ? `Trap Drill: ${TRAP_MAP[topHitTrap]?.label}`
        : `Weakest skill (${masteryBySkill.get(p.primarySkill)?.masteryScore ?? 0}%)`;
      if (pushProblem(p, "weakness_drill", detail)) addedWeak++;
    }

    let addedReview = 0;
    for (const p of getDueCandidates()) {
      if (addedReview >= reviewQuota) break;
      const card = state.srsCards[p.id]!;
      if (
        pushProblem(
          p,
          "spaced_review",
          `Due review · Try ${card.suggestedDialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"}`
        )
      ) {
        addedReview++;
      }
    }

    let addedFrontier = 0;
    for (const p of getFrontierCandidates()) {
      if (addedFrontier >= frontierQuota) break;
      if (
        pushProblem(
          p,
          "roadmap_frontier",
          `Next unlocked skill: ${SKILL_MAP[p.primarySkill]?.name ?? p.primarySkill}`
        )
      ) {
        addedFrontier++;
      }
    }

    // Fill remaining slots from frontier -> weakness
    for (const p of [...getFrontierCandidates(), ...getWeaknessCandidates()]) {
      if (items.length >= count) break;
      pushProblem(p, "roadmap_frontier", `Next recommended: ${SKILL_MAP[p.primarySkill]?.name ?? p.primarySkill}`);
    }
  }

  // Suggest AI Problem Generation if user has exhausted unsolved problems in their weakest skill
  const weakestSkill = [...state.skillMastery]
    .filter((s) => s.totalProblems > 0)
    .sort((a, b) => a.masteryScore - b.masteryScore)[0];
  const topTraps = state.trapStats.filter((t) => t.hits > 0).slice(0, 2).map((t) => t.trapId);

  return {
    sessionId: `ses_${ulid()}`,
    mode: options.mode,
    createdAt: new Date().toISOString(),
    items,
    recommendedAiGap: weakestSkill
      ? {
          skillId: weakestSkill.skillId,
          skillName: weakestSkill.name,
          traps: topTraps.length > 0 ? topTraps : ["null_comparison", "empty_table"],
        }
      : undefined,
  };
}
