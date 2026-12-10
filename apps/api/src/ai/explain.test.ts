import { describe, expect, it } from "vitest";
import { compareTables, type ProblemDefinition } from "@stg/shared";
import { buildExplainPrompt, explainFailure, findSolutionLeak, type ExplainFailureRequest } from "./explain.js";
import type { AIProvider } from "./provider.js";

const REF = "SELECT DISTINCT author_id AS id\nFROM article_views\nWHERE author_id = viewer_id\nORDER BY id ASC;";
const USER_SQL = "SELECT author_id AS id FROM article_views ORDER BY id";

const problem = {
  id: "cur_038",
  title: "Authors Who Viewed Their Own Articles",
  statementMd: "Find all authors who viewed at least one of their own articles. Return `id`, ordered by id.",
  constraintsMd: "The table may contain duplicate rows.",
  ddl: { mysql: "CREATE TABLE article_views (...)", postgres: "CREATE TABLE article_views (...)" },
  reference: { mysqlSql: REF, postgresSql: REF, explanationMd: "SPOILER-EXPLANATION" },
  hints: ["SPOILER-HINT-1", "SPOILER-HINT-2", "SPOILER-HINT-3"],
  dialectNotes: { mysql: "SPOILER-NOTE", postgres: "SPOILER-NOTE", keyDifferences: [] },
  testCases: [{ id: "tc1", name: "Mixed Self Views", description: "Author 4 viewed their own article twice." }],
} as unknown as ProblemDefinition;

const comparison = compareTables({
  expectedColumns: ["id"],
  expectedRows: [[4], [7]],
  actualColumns: ["id"],
  actualRows: [[3], [4], [7]],
  rules: { orderSensitive: true, columnNameSensitive: false, floatTolerance: 0 },
}).comparison!;

const req: ExplainFailureRequest = {
  problem,
  dialect: "mysql",
  userSql: USER_SQL,
  testCaseId: "tc1",
  verdict: "WA",
  comparison,
  inputPreview: { article_views: { columns: ["article_id", "author_id", "viewer_id"], rows: [[1, 3, 5]] } },
};

function fakeProvider(replies: string[]): AIProvider & { prompts: string[] } {
  const prompts: string[] = [];
  return {
    name: "fake",
    model: "m",
    prompts,
    isConfigured: () => true,
    generateText: async (p) => {
      prompts.push(p.systemPrompt + "\n" + p.userPrompt);
      return replies.shift() ?? "";
    },
    generateJson: async () => ({}) as never,
  };
}

describe("explain prompt", () => {
  it("never contains the reference SQL, hints or dialect notes", () => {
    const prompt = buildExplainPrompt(req);
    expect(prompt).not.toContain("WHERE author_id = viewer_id");
    expect(prompt).not.toContain("SPOILER");
    expect(prompt).toContain(USER_SQL);
    expect(prompt).toContain("(id = 3) <- EXTRA");
    expect(prompt).toContain("Author 4 viewed their own article twice.");
    expect(prompt).toContain("1 | 3 | 5");
  });
});

describe("findSolutionLeak", () => {
  const allowed = problem.statementMd;
  const leak = (reply: string) => findSolutionLeak(reply, [REF], allowed, USER_SQL);

  it("passes a plain explanation that talks about rows", () => {
    const ok =
      "Your query lists every author that appears in article_views. Author 3 is there because people viewed their articles, but author 3 never viewed their own. Which rows of the table actually show an author reading their own article?";
    expect(leak(ok)).toBeNull();
  });
  it("allows quoting the learner's own query, split by clause, with comments on what it does", () => {
    const ok = [
      "**What your query does**",
      "```sql",
      "SELECT author_id AS id   -- takes the author of every row",
      "FROM article_views",
      "ORDER BY id;             -- sorts the ids",
      "```",
      "Every row is kept, so author 3 shows up.",
    ].join("\n");
    expect(leak(ok)).toBeNull();
  });
  it("blocks code that is not the learner's own", () => {
    expect(leak("Try:\n```sql\nSELECT 1\n```")).toContain("not the learner's");
    expect(leak("```sql\nSELECT author_id AS id\nFROM article_views\nWHERE author_id = viewer_id\n```")).toContain(
      "WHERE author_id = viewer_id"
    );
    expect(leak("SELECT id FROM t")).toBe("query line");
    expect(leak("```sql\nSELECT author_id AS id")).toBe("unclosed code block");
  });
  it("checks comments inside quoted code like prose", () => {
    const sneaky = "```sql\nFROM article_views -- needs author_id = viewer_id here\n```";
    expect(leak(sneaky)).toContain("author_id = viewer_id");
  });
  it("blocks a technique keyword the learner has not used", () => {
    expect(leak("You should add DISTINCT.")).toContain("distinct");
    expect(leak("Think about `distinct` values.")).toContain("distinct");
  });
  it("allows plain-English use of a common word", () => {
    expect(leak("Each distinct author should appear once.")).toBeNull();
  });
  it("blocks a condition copied from the reference", () => {
    expect(leak("You need author_id = viewer_id.")).toContain("author_id = viewer_id");
  });
  it("allows fragments the learner already wrote or the statement shows", () => {
    expect(leak("Your ORDER BY id is fine.")).toBeNull();
    const statementAllows = allowed + " (`author_id = viewer_id`)";
    expect(findSolutionLeak("Remember author_id = viewer_id.", [REF], statementAllows, USER_SQL)).toBeNull();
  });
});

describe("explainFailure", () => {
  it("returns the AI reply when it is clean", async () => {
    const p = fakeProvider(["Author 3 only had other people viewing. What should count?"]);
    const res = await explainFailure(req, p);
    expect(res.mode).toBe("ai");
    expect(res.contentMd).toContain("Author 3");
  });

  it("retries once after a leak, then accepts a clean reply", async () => {
    const p = fakeProvider(["Just add DISTINCT and WHERE author_id = viewer_id.", "Author 3 never viewed their own article."]);
    const res = await explainFailure(req, p);
    expect(res.mode).toBe("ai");
    expect(p.prompts).toHaveLength(2);
    expect(p.prompts[1]).toContain("gave away part of the solution");
    expect(p.prompts[1]).toContain("Quote only the learner's own code");
  });

  it("falls back offline when the AI leaks twice", async () => {
    const p = fakeProvider(["Use DISTINCT.", "```sql\nSELECT DISTINCT author_id\n```"]);
    const res = await explainFailure(req, p);
    expect(res.mode).toBe("offline_fallback");
    expect(res.leakBlocked).toBe(true);
    expect(res.contentMd).not.toMatch(/DISTINCT|viewer_id/);
    expect(res.contentMd).toContain("(id = 3)");
  });

  it("works offline with no key, naming the extra row", async () => {
    const offline: AIProvider = { ...fakeProvider([]), isConfigured: () => false };
    const res = await explainFailure(req, offline);
    expect(res.mode).toBe("offline_fallback");
    expect(res.contentMd).toContain("Look at the input rows behind (id = 3)");
  });

  it("falls back when the AI call throws", async () => {
    const broken: AIProvider = {
      ...fakeProvider([]),
      generateText: async () => {
        throw new Error("Gemini API error (429) at ?key=SECRET123");
      },
    };
    const res = await explainFailure(req, broken);
    expect(res.mode).toBe("offline_fallback");
    expect(res.aiError).toContain("429");
    expect(res.aiError).not.toContain("SECRET123");
  });
});
