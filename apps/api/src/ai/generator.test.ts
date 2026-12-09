import { describe, expect, it } from "vitest";
import { extractJsonObject, type AIProvider } from "./provider.js";
import { generateVerifiedProblem, type GenerationProgressEvent } from "./generator.js";
import type { SandboxRunParams, SandboxRunResult, SandboxRunner } from "../grading/types.js";

function createMockRunner(): SandboxRunner {
  return {
    checkHealth: async () => ({ ok: true, version: "mock-1.0" }),
    sweepOrphans: async () => 0,
    close: async () => undefined,
    runInSandbox: async (params: SandboxRunParams): Promise<SandboxRunResult> => {
      const outcomes: SandboxRunResult["outcomes"] = {};
      for (const q of params.queries) {
        if (q.sql.includes("BUGGY")) {
          // Simulate buggy query failing hidden test (empty seed) vs passing public
          const isHidden = params.seed.includes("NULL");
          outcomes[q.id] = {
            id: q.id,
            ok: true,
            execTimeMs: 3,
            table: {
              columns: ["id"],
              rows: isHidden ? [] : [[1]],
              execTimeMs: 3,
            },
          };
        } else {
          outcomes[q.id] = {
            id: q.id,
            ok: true,
            execTimeMs: 2,
            table: {
              columns: ["id"],
              rows: [[1]],
              execTimeMs: 2,
            },
          };
        }
      }
      return { setupOk: true, outcomes };
    },
  };
}

describe("AI Provider & 3-Stage Self-Healing Generator", () => {
  it("extracts JSON cleanly even when wrapped in markdown fences", () => {
    const parsed = extractJsonObject<{ ok: boolean }>('Here is JSON:\n```json\n{"ok": true}\n```');
    expect(parsed.ok).toBe(true);
  });

  it("retries automatically when attempt 1 fails schema/verification and succeeds on attempt 2", async () => {
    let calls = 0;
    const mockProvider: AIProvider = {
      name: "mock",
      model: "mock-v1",
      isConfigured: () => true,
      generateText: async () => "ok",
      generateJson: async <T>() => {
        calls++;
        if (calls === 1) {
          // Attempt 1 intentionally missing buggyQueries -> fails Stage 3!
          return {
            title: "Bad Draft",
            slug: "bad-draft",
            difficulty: "easy",
            estimatedMinutes: 10,
            secondarySkills: [],
            traps: ["null_not_in"],
            statementMd: "Test",
            dialectNotes: { mysql: "m", postgres: "p", keyDifferences: [] },
            hints: ["1", "2", "3"],
            schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
            ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
            testCases: [
              { id: "tc_pub", name: "Pub", visibility: "public", trapsTested: [], seedMysql: "INSERT 1", seedPostgres: "INSERT 1" },
              { id: "tc_hid", name: "Hid", visibility: "hidden", trapsTested: ["null_not_in"], seedMysql: "INSERT NULL", seedPostgres: "INSERT NULL" },
            ],
            gradingRules: { orderSensitive: true, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
            reference: { mysqlSql: "SELECT 1 AS id", postgresSql: "SELECT 1 AS id", explanationMd: "e", buggyQueries: [] },
          } as T;
        }
        // Attempt 2 fixes Stage 3 by including a real buggy query that fails tc_hid
        return {
          title: "Healed Problem",
          slug: "healed-problem",
          difficulty: "easy",
          estimatedMinutes: 10,
          secondarySkills: [],
          traps: ["null_not_in"],
          statementMd: "Find ids.",
          dialectNotes: { mysql: "m", postgres: "p", keyDifferences: [] },
          hints: ["1", "2", "3"],
          schemaMetadata: { tables: [{ name: "t", columns: [{ name: "id", type: "INT", nullable: false }] }] },
          ddl: { mysql: "CREATE TABLE t (id INT);", postgres: "CREATE TABLE t (id INT);" },
          testCases: [
            { id: "tc_pub", name: "Pub", visibility: "public", trapsTested: [], seedMysql: "INSERT 1", seedPostgres: "INSERT 1" },
            { id: "tc_hid", name: "Hid", visibility: "hidden", trapsTested: ["null_not_in"], seedMysql: "INSERT NULL", seedPostgres: "INSERT NULL" },
          ],
          gradingRules: { orderSensitive: true, columnNameSensitive: true, floatTolerance: 1e-5, allowDml: false },
          reference: {
            mysqlSql: "SELECT 1 AS id",
            postgresSql: "SELECT 1 AS id",
            explanationMd: "e",
            buggyQueries: [
              { label: "Buggy NOT IN", dialect: "both", sql: "SELECT /* BUGGY */ 1 AS id", trapTag: "null_not_in", mustFailTestIds: ["tc_hid"] },
              { label: "Buggy inner join", dialect: "both", sql: "SELECT /* BUGGY */ 2 AS id", trapTag: "null_not_in", mustFailTestIds: ["tc_hid"] },
            ],
          },
        } as T;
      },
    };

    const events: GenerationProgressEvent[] = [];
    const runner = createMockRunner();
    const res = await generateVerifiedProblem({
      request: { skillId: "anti_join_missing_records", traps: ["null_not_in"], difficulty: "easy" },
      provider: mockProvider,
      runners: { mysql: runner, postgres: runner },
      onProgress: (ev) => events.push(ev),
    });

    expect(calls).toBe(2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.problem.source).toBe("ai_generated");
      expect(res.problem.verificationMeta?.checksum).toBeTruthy();
    }
    expect(events.some((e) => e.type === "completed")).toBe(true);
  });
});
