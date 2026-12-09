import { describe, expect, it } from "vitest";
import { HINT_PENALTIES, formatHintPenaltyLabel } from "./penalties.js";

describe("HINT_PENALTIES", () => {
  it("defines expected mastery penalty fractions for tiers 0..3", () => {
    expect(HINT_PENALTIES).toEqual({
      0: 0,
      1: 0.1,
      2: 0.25,
      3: 0.45,
    });
  });

  it("formats penalty percentage labels from HINT_PENALTIES", () => {
    expect(formatHintPenaltyLabel(1)).toBe("−10% mastery");
    expect(formatHintPenaltyLabel(2)).toBe("−25% mastery");
    expect(formatHintPenaltyLabel(3)).toBe("−45% mastery");
  });
});
