import { describe, expect, it } from "vitest";
import type { BusinessCase } from "@stg/shared";
import type { AIProvider } from "../ai/provider.js";
import { gradeBusinessCase, summarizeCaseProgress } from "./cases.js";

const SAMPLE_CASE: BusinessCase = {
  id: "case_01_test",
  slug: "weekly-orders-drop",
  order: 1,
  title: "Weekly Orders Dropped 20%",
  difficulty: "medium",
  estimatedMinutes: 20,
  promptMd: "Weekly orders dropped 20% last month. Find out why.",
  contextMd: "Use the tables to investigate.",
  schemaMetadata: {
    tables: [{ name: "orders", columns: [{ name: "order_id", type: "INT", nullable: false, isPrimaryKey: true }] }],
  },
  ddl: { mysql: "CREATE TABLE orders (order_id INT);", postgres: "CREATE TABLE orders (order_id INT);" },
  seed: { mysql: "", postgres: "" },
  checkpoints: [
    {
      id: "cp_region",
      label: "Isolated the drop to the South region",
      criteria: "Identified that South region drove almost all of the drop while other regions stayed flat.",
      hintQuestion: "Have you compared weekly completed orders across different geographic segments?",
      keywordGroups: [["south"], ["region", "drop", "declined", "fell"]],
    },
    {
      id: "cp_gateway",
      label: "Found Wallet payment failures spiked",
      criteria: "Connected the South drop to Wallet payment failures rising sharply.",
      hintQuestion: "Did fewer customers attempt orders, or did something fail after the order was placed?",
      keywordGroups: [["wallet"], ["fail", "failed", "payment", "gateway"]],
    },
  ],
  verificationQuery: { mysql: "SELECT COUNT(*) FROM orders", postgres: "SELECT COUNT(*) FROM orders" },
};

describe("Open-Ended Business Cases grading", () => {
  it("shows hit checkpoints and never reveals missing checkpoints directly (AI leak guard)", async () => {
    const provider: AIProvider = {
      name: "gemini",
      model: "gemini-3.5-flash",
      isConfigured: () => true,
      generateText: async () => "",
      generateJson: async <T>() =>
        ({
          hitCheckpoints: [{ id: "cp_region", evidence: "Found South region dropped." }],
          // Leaky hint that names the missing checkpoint directly!
          hintQuestions: ["Check why Wallet payment failures spiked!"],
          interviewerSummary: "You found South, now check Wallet payment failures.",
        }) as T,
    };

    const res = await gradeBusinessCase(
      {
        businessCase: SAMPLE_CASE,
        conclusion: "Orders fell sharply in the South region while North and West were flat.",
        queries: [{ sql: "SELECT region, COUNT(*) FROM orders GROUP BY region", rowCount: 4 }],
      },
      provider,
    );

    expect(res.hitCheckpoints).toHaveLength(1);
    expect(res.hitCheckpoints[0]?.id).toBe("cp_region");
    expect(res.missingCount).toBe(1);
    expect(res.completed).toBe(false);
    // Leaky AI hint & summary MUST be replaced with the safe curated hint question
    expect(res.hintQuestions[0]).toBe(SAMPLE_CASE.checkpoints[1]!.hintQuestion);
    expect(res.hintQuestions[0]?.toLowerCase()).not.toContain("wallet");
    expect(res.interviewerSummary.toLowerCase()).not.toContain("wallet");
  });

  it("works cleanly in offline fallback mode and returns only safe hint questions for missed checkpoints", async () => {
    const offlineProvider: AIProvider = {
      name: "gemini",
      model: "gemini-3.5-flash",
      isConfigured: () => false,
      generateText: async () => "",
      generateJson: async () => {
        throw new Error("should not call");
      },
    };

    const partial = await gradeBusinessCase(
      {
        businessCase: SAMPLE_CASE,
        conclusion: "The drop happened in the South region.",
        queries: [{ sql: "SELECT region, COUNT(*) FROM orders GROUP BY region" }],
      },
      offlineProvider,
    );
    expect(partial.mode).toBe("offline_fallback");
    expect(partial.hitCheckpoints.map((h) => h.id)).toEqual(["cp_region"]);
    expect(partial.hintQuestions).toEqual([SAMPLE_CASE.checkpoints[1]!.hintQuestion]);
    expect(partial.completed).toBe(false);

    const full = await gradeBusinessCase(
      {
        businessCase: SAMPLE_CASE,
        conclusion: "The drop is concentrated in the South region because Wallet payments started failing.",
        queries: [{ sql: "SELECT region, payment_method, status FROM orders JOIN payments ON ..." }],
      },
      offlineProvider,
    );
    expect(full.hitCheckpoints).toHaveLength(2);
    expect(full.missingCount).toBe(0);
    expect(full.hintQuestions).toEqual([]);
    expect(full.completed).toBe(true);
  });

  it("tracks best checkpoint progress across multiple evaluations", () => {
    const prog = summarizeCaseProgress([
      {
        eventId: "c1",
        type: "case_evaluated",
        ts: "2026-12-09T10:00:00Z",
        machineId: "m1",
        caseId: "case_01_test",
        slug: "weekly-orders-drop",
        hitCheckpointIds: ["cp_region"],
        totalCheckpoints: 2,
        queryCount: 3,
      },
      {
        eventId: "c2",
        type: "case_evaluated",
        ts: "2026-12-09T10:20:00Z",
        machineId: "m1",
        caseId: "case_01_test",
        slug: "weekly-orders-drop",
        hitCheckpointIds: ["cp_region", "cp_gateway"],
        totalCheckpoints: 2,
        queryCount: 5,
      },
    ]);

    expect(prog["case_01_test"]).toEqual({
      bestHitCount: 2,
      attempts: 2,
      completed: true,
    });
  });
});
