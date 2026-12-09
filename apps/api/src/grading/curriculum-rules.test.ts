import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Regression guard for the curated curriculum. Reads the problem JSON files only (no database).
 * Rules come from docs/reviews/2026-12-09-claude-final-pass-brief.md, sections A, B and C.
 */
const PROBLEMS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../packages/curriculum/problems");

interface RawProblem {
  statementMd: string;
  constraintsMd?: string;
  hints: string[];
  reference: { buggyQueries: unknown[] };
}

const files = fs
  .readdirSync(PROBLEMS_DIR)
  .filter((f) => f.endsWith(".json"))
  .sort();
const problems = files.map((file) => ({
  file,
  p: JSON.parse(fs.readFileSync(path.join(PROBLEMS_DIR, file), "utf8")) as RawProblem,
}));

// "Trap:" / "**Tip:**" style call-out blocks explain the solution, so they never belong in public text.
const CALLOUT = /\b(trap|tip)s?\b\**\s*:/i;

describe("curated curriculum rules", () => {
  it("finds the problem files", () => {
    expect(problems.length).toBeGreaterThanOrEqual(69);
  });

  it("Hint 1 is one guiding question: ends with '?' and has no code (backticks)", () => {
    const bad = problems
      .filter(({ p }) => {
        const h = (p.hints[0] ?? "").trim();
        return !h.endsWith("?") || h.includes("`");
      })
      .map(({ file }) => file);
    expect(bad).toEqual([]);
  });

  it("statementMd and constraintsMd contain no 'Trap:' or 'Tip:' call-outs", () => {
    const bad = problems
      .filter(({ p }) => CALLOUT.test(p.statementMd) || CALLOUT.test(p.constraintsMd ?? ""))
      .map(({ file }) => file);
    expect(bad).toEqual([]);
  });

  it("every problem has at least 2 buggy queries", () => {
    const bad = problems.filter(({ p }) => p.reference.buggyQueries.length < 2).map(({ file }) => file);
    expect(bad).toEqual([]);
  });

  it("the call-out rule catches the patterns it is meant to catch", () => {
    expect(CALLOUT.test("**Trap:** use UNION ALL")).toBe(true);
    expect(CALLOUT.test("**Optimization Tip:** avoid YEAR()")).toBe(true);
    expect(CALLOUT.test("Critical Trap: cycles")).toBe(true);
    expect(CALLOUT.test("Each trip has one driver.")).toBe(false);
  });
});
