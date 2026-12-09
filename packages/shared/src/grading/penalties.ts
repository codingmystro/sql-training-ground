export type HintTier = 0 | 1 | 2 | 3;

/**
 * Mastery quality penalty applied when a problem is solved after unlocking hints.
 * Shared between API mastery calculation (`recompute.ts`) and Web Coach UI so
 * displayed percentages stay automatically in sync with grading penalties.
 */
export const HINT_PENALTIES = {
  0: 0,
  1: 0.1,
  2: 0.25,
  3: 0.45,
} as const satisfies Record<HintTier, number>;

export function formatHintPenaltyLabel(tier: 1 | 2 | 3): string {
  return `−${Math.round(HINT_PENALTIES[tier] * 100)}% mastery`;
}
