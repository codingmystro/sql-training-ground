import { describe, expect, it } from "vitest";
import type { ProblemDefinition } from "@stg/shared";
import type { AIGenerateParams, AIProvider } from "./provider.js";
import { buildExplainAnswerPrompt, reviewApproachExplanation } from "./interview-explain.js";

const SAMPLE_PROBLEM: ProblemDefinition = {
  id: "cur_test_left",
  slug: "test-left",
  version: 1,
  source: "curated",
  title: "Customers and Order Counts",
  difficulty: "easy",
  estimatedMinutes: 8,
  primarySkill: "inner_left_join_basics",
  secondarySkills: ["group_by_having"],
  traps: ["left_join_where_trap"],
  track: "sql50_core",
  statementMd: "List every customer and how many completed orders they placed.",
  constraintsMd: "Include customers with 0 completed orders.",
  dialectNotes: {
    mysql: "SECRET_DIALECT_NOTE_MYSQL",
    postgres: "SECRET_DIALECT_NOTE_PG",
    keyDifferences: [],
  },
  hints: ["What happens to customers with no orders?", "SECRET_HINT_2", "SECRET_HINT_3"],
  schemaMetadata: {
    tables: [
      { name: "customers", columns: [{ name: "customer_id", type: "INT", nullable: false, isPrimaryKey: true }] },
      { name: "orders", columns: [{ name: "order_id", type: "INT", nullable: false, isPrimaryKey: true }, { name: "customer_id", type: "INT", nullable: false }] },
    ],
  },
  ddl: {
    mysql: "CREATE TABLE customers (customer_id INT PRIMARY KEY); CREATE TABLE orders (order_id INT PRIMARY KEY, customer_id INT);",
    postgres: "CREATE TABLE customers (customer_id INT PRIMARY KEY); CREATE TABLE orders (order_id INT PRIMARY KEY, customer_id INT);",
  },
  testCases: [
    { id: "tc1", name: "basic", visibility: "public", trapsTested: [], seedMysql: "", seedPostgres: "" },
    { id: "tc2", name: "hidden", visibility: "hidden", trapsTested: [], seedMysql: "", seedPostgres: "" },
  ],
  gradingRules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
  reference: {
    mysqlSql: "SELECT c.customer_id, COALESCE(COUNT(o.order_id), 0) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
    postgresSql: "SELECT c.customer_id, COALESCE(COUNT(o.order_id), 0) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
    explanationMd: "SECRET_REF_EXPLANATION",
    buggyQueries: [],
  },
};

function makeFakeProvider(responses: unknown[], configured = true): {
  provider: AIProvider;
  prompts: AIGenerateParams[];
} {
  const prompts: AIGenerateParams[] = [];
  let idx = 0;
  const provider: AIProvider = {
    name: "gemini",
    model: "gemini-3.5-flash",
    isConfigured: () => configured,
    generateText: async (p) => {
      prompts.push(p);
      return String(responses[idx++] ?? "");
    },
    generateJson: async <T>(p: AIGenerateParams) => {
      prompts.push(p);
      return responses[idx++] as T;
    },
  };
  return { provider, prompts };
}

describe("Explain Your Answer (interview-explain)", () => {
  it("never includes reference SQL, hints, or dialect notes in the prompt", () => {
    const prompt = buildExplainAnswerPrompt({
      problem: SAMPLE_PROBLEM,
      dialect: "postgres",
      userSql: "SELECT c.customer_id, COUNT(o.order_id) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
      explanation: "I joined customers to orders and counted the order ids per customer.",
    });

    expect(prompt).not.toContain("COALESCE");
    expect(prompt).not.toContain("SECRET_REF_EXPLANATION");
    expect(prompt).not.toContain("SECRET_HINT_2");
    expect(prompt).not.toContain("SECRET_DIALECT_NOTE");
    expect(prompt).toContain("I joined customers to orders");
  });

  it("returns structured AI interviewer feedback when clean", async () => {
    const { provider, prompts } = makeFakeProvider([
      {
        whatWasClear: "You clearly described joining customers to orders and grouping per customer.",
        whatWasMissing: "You didn't explain why you used a left join instead of an inner join to keep zero-order customers.",
        followUpQuestion: "What would happen if you used COUNT(*) instead of counting order_id?",
      },
    ]);

    const res = await reviewApproachExplanation(
      {
        problem: SAMPLE_PROBLEM,
        dialect: "mysql",
        userSql: "SELECT c.customer_id, COUNT(o.order_id) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
        explanation: "I joined customers to orders and grouped by customer_id to get each customer's count.",
      },
      provider,
    );

    expect(res.mode).toBe("ai");
    expect(res.leakBlocked).toBeUndefined();
    expect(res.whatWasClear).toContain("grouping per customer");
    expect(res.followUpQuestion).toContain("COUNT(*)");
    expect(prompts).toHaveLength(1);
  });

  it("blocks and retries if the model leaks a reference SQL keyword the learner never used", async () => {
    const { provider, prompts } = makeFakeProvider([
      {
        whatWasClear: "Nice grouping.",
        whatWasMissing: "You could wrap it in `COALESCE` to be safe.",
        followUpQuestion: "How do nulls behave?",
      },
      {
        whatWasClear: "Nice grouping by customer.",
        whatWasMissing: "Try mentioning why keeping unmatched customers matters.",
        followUpQuestion: "What if orders had cancelled rows too?",
      },
    ]);

    const res = await reviewApproachExplanation(
      {
        problem: SAMPLE_PROBLEM,
        dialect: "mysql",
        userSql: "SELECT c.customer_id, COUNT(o.order_id) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
        explanation: "I grouped orders by customer.",
      },
      provider,
    );

    expect(prompts).toHaveLength(2);
    expect(res.mode).toBe("ai");
    expect(res.whatWasMissing).not.toContain("COALESCE");
  });

  it("falls back cleanly offline and flags unmentioned LEFT JOIN reasoning", async () => {
    const { provider } = makeFakeProvider([], false);
    const res = await reviewApproachExplanation(
      {
        problem: SAMPLE_PROBLEM,
        dialect: "postgres",
        userSql: "SELECT c.customer_id, COUNT(o.order_id) AS cnt FROM customers c LEFT JOIN orders o ON o.customer_id = c.customer_id GROUP BY c.customer_id",
        explanation: "I grouped by customer_id to get order totals.",
      },
      provider,
    );

    expect(res.mode).toBe("offline_fallback");
    expect(res.whatWasMissing).toContain("LEFT JOIN");
    expect(res.followUpQuestion.length).toBeGreaterThan(10);
  });
});
