import { describe, expect, it } from "vitest";
import type { ProblemDefinition } from "@stg/shared";
import { getCoachHint } from "./coach.js";
import type { AIProvider } from "./provider.js";

const offline: AIProvider = {
  name: "none",
  model: "none",
  isConfigured: () => false,
  generateText: async () => "",
  generateJson: async () => ({}) as never,
};

const problem = {
  id: "p",
  title: "P",
  hints: ["What happens to a guest order?", "Use NOT EXISTS.", "SELECT ..."],
  dialectNotes: { mysql: "SPOILER: use NOT EXISTS", postgres: "SPOILER: anti join", keyDifferences: [] },
} as unknown as ProblemDefinition;

describe("offline coach hints", () => {
  it("Hint 1 shows only the nudge: no dialect note and no trap defense tips", async () => {
    const res = await getCoachHint(
      { problem, dialect: "mysql", userSql: "", tier: 1, triggeredTraps: ["null_not_in"] },
      offline
    );
    expect(res.contentMd).toContain("What happens to a guest order?");
    expect(res.contentMd).not.toContain("SPOILER");
    expect(res.contentMd).not.toContain("Traps Detected");
  });

  it("Hint 2 still adds the dialect note and trap tips", async () => {
    const res = await getCoachHint(
      { problem, dialect: "postgres", userSql: "", tier: 2, triggeredTraps: ["null_not_in"] },
      offline
    );
    expect(res.contentMd).toContain("Use NOT EXISTS.");
    expect(res.contentMd).toContain("SPOILER: anti join");
    expect(res.contentMd).toContain("Traps Detected");
  });
});
