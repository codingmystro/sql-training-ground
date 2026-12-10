import { describe, expect, it } from "vitest";
import { compareTables } from "./diff.js";

const ordered = { orderSensitive: true, columnNameSensitive: false, floatTolerance: 0 };
const unordered = { orderSensitive: false, columnNameSensitive: false, floatTolerance: 0 };

describe("compareTables side-by-side comparison (display only)", () => {
  it("pairs rows by value, not position, on an ordered problem (problem 038 case)", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[4], [7]],
      actualColumns: ["id"],
      actualRows: [[3], [4], [7]],
      rules: ordered,
    });
    expect(res.passed).toBe(false);
    expect(res.comparison?.actual).toEqual([
      { values: [3], status: "extra" },
      { values: [4], status: "match" },
      { values: [7], status: "match" },
    ]);
    expect(res.comparison?.expected).toEqual([
      { values: [4], status: "match" },
      { values: [7], status: "match" },
    ]);
    expect(res.comparison?.orderOnly).toBe(false);
  });

  it("marks missing expected rows and extra actual rows on an unordered problem", () => {
    const res = compareTables({
      expectedColumns: ["name", "n"],
      expectedRows: [["a", 1], ["b", 2]],
      actualColumns: ["name", "n"],
      actualRows: [["b", 2], ["c", 3]],
      rules: unordered,
    });
    expect(res.comparison?.expected.map((r) => r.status).sort()).toEqual(["match", "missing"]);
    const missing = res.comparison?.expected.find((r) => r.status === "missing");
    expect(missing?.values).toEqual(["a", 1]);
    const extra = res.comparison?.actual.find((r) => r.status === "extra");
    expect(extra?.values).toEqual(["c", 3]);
  });

  it("keeps duplicate counts: a second copy of a row is extra", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[4]],
      actualColumns: ["id"],
      actualRows: [[4], [4]],
      rules: unordered,
    });
    expect(res.comparison?.actual.map((r) => r.status).sort()).toEqual(["extra", "match"]);
  });

  it("flags 'same rows, wrong order' on ordered problems", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[1], [2]],
      actualColumns: ["id"],
      actualRows: [[2], [1]],
      rules: ordered,
    });
    expect(res.passed).toBe(false);
    expect(res.comparison?.orderOnly).toBe(true);
    expect(res.comparison?.actual.every((r) => r.status === "match")).toBe(true);
  });

  it("treats a changed cell as one missing row plus one extra row", () => {
    const res = compareTables({
      expectedColumns: ["id", "total"],
      expectedRows: [[1, 10]],
      actualColumns: ["id", "total"],
      actualRows: [[1, 12]],
      rules: ordered,
    });
    expect(res.comparison?.expected[0]?.status).toBe("missing");
    expect(res.comparison?.actual[0]?.status).toBe("extra");
  });

  it("uses float tolerance when deciding a row is found", () => {
    const res = compareTables({
      expectedColumns: ["v"],
      expectedRows: [[0.3333], [9]],
      actualColumns: ["v"],
      actualRows: [[0.33335]],
      rules: { ...unordered, floatTolerance: 1e-3 },
    });
    const found = res.comparison?.actual[0];
    expect(found?.status).toBe("match");
  });

  it("is not built for passing results or column mismatches", () => {
    const pass = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[1]],
      actualColumns: ["id"],
      actualRows: [[1]],
      rules: ordered,
    });
    expect(pass.comparison).toBeUndefined();
    const cols = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[1]],
      actualColumns: ["id", "x"],
      actualRows: [[1, 2]],
      rules: ordered,
    });
    expect(cols.comparison).toBeUndefined();
  });

  it("caps each side at 200 rows and reports truncation", () => {
    const exp = Array.from({ length: 250 }, (_, i) => [i]);
    const act = Array.from({ length: 250 }, (_, i) => [i + 1]);
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: exp,
      actualColumns: ["id"],
      actualRows: act,
      rules: unordered,
    });
    expect(res.comparison?.expected.length).toBe(200);
    expect(res.comparison?.truncated).toBe(true);
  });
});

import { summarizeComparison } from "./comparison.js";

describe("summarizeComparison", () => {
  it("names the extra row in plain words (problem 038 case)", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[4], [7]],
      actualColumns: ["id"],
      actualRows: [[3], [4], [7]],
      rules: ordered,
    });
    const s = summarizeComparison(res.comparison!);
    expect(s.headline).toBe("2 of your 3 rows are correct. 1 row is extra.");
    expect(s.details).toEqual(["Extra (in your result, should not be): (id = 3)."]);
  });

  it("handles empty results and missing rows", () => {
    const res = compareTables({
      expectedColumns: ["name"],
      expectedRows: [["a"], [null]],
      actualColumns: ["name"],
      actualRows: [],
      rules: unordered,
    });
    const s = summarizeComparison(res.comparison!);
    expect(s.headline).toBe("Your query returned no rows, but 2 rows were expected.");
    expect(s.details[0]).toContain('(name = "a")');
    expect(s.details[0]).toContain("(name = NULL)");
  });

  it("says 'wrong order' when only the order differs", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [[1], [2]],
      actualColumns: ["id"],
      actualRows: [[2], [1]],
      rules: ordered,
    });
    expect(summarizeComparison(res.comparison!).headline).toContain("not in the order");
  });

  it("shortens long lists", () => {
    const res = compareTables({
      expectedColumns: ["id"],
      expectedRows: [],
      actualColumns: ["id"],
      actualRows: [[1], [2], [3], [4], [5]],
      rules: unordered,
    });
    expect(summarizeComparison(res.comparison!).details[0]).toContain("and 2 more");
  });
});
