import type { Dialect, HistoryEvent, ProblemDefinition } from "@stg/shared";

export interface ProblemSrsCard {
  problemId: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  lastReviewedAt?: string;
  nextReviewAt?: string;
  isDue: boolean;
  overdueDays: number;
  lastDialect?: Dialect;
  /** Recommends switching to the other dialect on spaced repetition review */
  suggestedDialect: Dialect;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/**
 * Pure Modified SM-2 Spaced Repetition state reconstructed from append-only history events.
 * Includes a cross-dialect twist: once a user solves a problem in one dialect,
 * future review sessions suggest the opposite dialect (MySQL <-> PostgreSQL).
 */
export function computeSrsCards(
  problems: ProblemDefinition[],
  events: HistoryEvent[],
  now: Date = new Date()
): Record<string, ProblemSrsCard> {
  const cards: Record<string, ProblemSrsCard> = {};
  for (const p of problems) {
    cards[p.id] = {
      problemId: p.id,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      isDue: false,
      overdueDays: 0,
      suggestedDialect: "mysql",
    };
  }

  // Track consecutive WAs before an AC for quality calculation
  const priorWa = new Map<string, number>();

  for (const ev of events) {
    if (ev.type !== "submission_evaluated" && ev.type !== "problem_skipped") continue;
    const card = cards[ev.problemId];
    if (!card) continue;

    if (ev.type === "problem_skipped") {
      if (card.repetitions > 0) {
        applySm2(card, 1, ev.ts);
      }
      continue;
    }

    const key = `${ev.problemId}:${ev.dialect}`;
    const waCount = priorWa.get(key) ?? 0;

    if (ev.verdict === "AC") {
      let quality: number;
      if (waCount === 0 && ev.hintsUsedMaxTier === 0) {
        quality = 5;
      } else if (waCount <= 2 && ev.hintsUsedMaxTier <= 1) {
        quality = 4;
      } else {
        quality = 3;
      }

      // Avoid double-counting immediate back-to-back AC submissions within 10 minutes on the same dialect
      const sameRecentReview =
        card.lastReviewedAt &&
        card.lastDialect === ev.dialect &&
        new Date(ev.ts).getTime() - new Date(card.lastReviewedAt).getTime() < 10 * 60 * 1000;

      if (!sameRecentReview) {
        applySm2(card, quality, ev.ts);
      }
      card.lastDialect = ev.dialect;
      card.suggestedDialect = ev.dialect === "mysql" ? "postgres" : "mysql";
      priorWa.set(key, 0);
    } else {
      priorWa.set(key, waCount + 1);
      // If previously mastered and now failing again on a review day, mark quality=2 to shorten interval
      if (card.repetitions > 0 && card.lastReviewedAt) {
        const elapsedDays = (new Date(ev.ts).getTime() - new Date(card.lastReviewedAt).getTime()) / MS_PER_DAY;
        if (elapsedDays >= 0.5) {
          applySm2(card, 2, ev.ts);
        }
      }
    }
  }

  // Evaluate due status relative to `now`
  const nowMs = now.getTime();
  for (const card of Object.values(cards)) {
    if (card.nextReviewAt) {
      const nextMs = new Date(card.nextReviewAt).getTime();
      if (nowMs >= nextMs) {
        card.isDue = true;
        card.overdueDays = Math.max(0, Math.floor((nowMs - nextMs) / MS_PER_DAY));
      } else {
        card.isDue = false;
        card.overdueDays = 0;
      }
    }
  }

  return cards;
}

function applySm2(card: ProblemSrsCard, quality: number, ts: string): void {
  if (quality < 3) {
    card.repetitions = 0;
    card.intervalDays = 1;
  } else {
    if (card.repetitions === 0) {
      card.intervalDays = 1;
    } else if (card.repetitions === 1) {
      card.intervalDays = 6;
    } else {
      card.intervalDays = Math.max(1, Math.round(card.intervalDays * card.easeFactor));
    }
    card.repetitions += 1;
  }

  // Standard SM-2 ease factor update with minimum floor 1.3
  const efDelta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  card.easeFactor = Number(Math.max(1.3, card.easeFactor + efDelta).toFixed(2));
  card.lastReviewedAt = ts;

  const nextDate = new Date(new Date(ts).getTime() + card.intervalDays * MS_PER_DAY);
  card.nextReviewAt = nextDate.toISOString();
}
