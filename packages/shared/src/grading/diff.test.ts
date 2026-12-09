import { describe, expect, it } from "vitest";
import { cellsEqual, normalizeCell } from "./normalizer.js";
import { compareTables, matchRows } from "./diff.js";

describe("normalizeCell & cellsEqual", () => {
  it("keeps NULL strictly distinct from empty string", () => {
    const n = normalizeCell(null);
    const e = normalizeCell("");
    expect(n.kind).toBe("null");
    expect(e.kind).toBe("string");
    expect(cellsEqual(n, e)).toBe(false);
    expect(cellsEqual(n, normalizeCell(undefined))).toBe(true);
  });

  it("compares numeric strings and numbers within float tolerance", () => {
    const a = normalizeCell("12.5000");
    const b = normalizeCell(12.5);
    const c = normalizeCell("12.500001");
    expect(cellsEqual(a, b, { floatTolerance: 1e-5 })).toBe(true);
    expect(cellsEqual(a, c, { floatTolerance: 1e-5 })).toBe(true);
    expect(cellsEqual(a, normalizeCell(12.51), { floatTolerance: 1e-5 })).toBe(false);
  });

  it("preserves leading-zero codes as strings instead of numbers", () => {
    const a = normalizeCell("00123");
    const b = normalizeCell("123");
    expect(a.kind).toBe("string");
    expect(b.kind).toBe("number");
    expect(cellsEqual(a, b)).toBe(false);
  });

  it("normalizes ISO timestamp formats consistently", () => {
    const a = normalizeCell("2025-01-31T14:30:00.000Z");
    const b = normalizeCell("2025-01-31 14:30:00");
    expect(cellsEqual(a, b)).toBe(true);
  });

  it("handles cross-dialect boolean vs tinyint(1) when enabled", () => {
    const pgBool = normalizeCell(true);
    const mysqlInt = normalizeCell(1);
    expect(cellsEqual(pgBool, mysqlInt, { crossDialectBool: false })).toBe(false);
    expect(cellsEqual(pgBool, mysqlInt, { crossDialectBool: true })).toBe(true);
  });
});

describe("compareTables", () => {
  it("detects column name mismatch when columnNameSensitive is true", () => {
    const res = compareTables({
      expectedColumns: ["customer_id", "total_spent"],
      expectedRows: [[1, "100.00"]],
      actualColumns: ["customer_id", "total"],
      actualRows: [[1, 100]],
      rules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5 },
    });
    expect(res.passed).toBe(false);
    expect(res.reason).toBe("column_name_mismatch");
  });

  it("supports order-insensitive multiset equality while preserving duplicate multiplicities", () => {
    const passRes = compareTables({
      expectedColumns: ["id", "val"],
      expectedRows: [
        [1, "a"],
        [2, "b"],
        [1, "a"],
      ],
      actualColumns: ["id", "val"],
      actualRows: [
        [2, "b"],
        [1, "a"],
        [1, "a"],
      ],
      rules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5 },
    });
    expect(passRes.passed).toBe(true);

    const failDup = compareTables({
      expectedColumns: ["id", "val"],
      expectedRows: [
        [1, "a"],
        [1, "a"],
        [2, "b"],
      ],
      actualColumns: ["id", "val"],
      actualRows: [
        [1, "a"],
        [2, "b"],
        [2, "b"],
      ],
      rules: { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5 },
    });
    expect(failDup.passed).toBe(false);
    expect(failDup.rows[0]?.status).toBe("modified");
  });

  it("produces cell-level diff on order-sensitive mismatch and missing/extra rows", () => {
    const res = compareTables({
      expectedColumns: ["user_id", "amount"],
      expectedRows: [
        [1, "100.00"],
        [2, "0.00"],
      ],
      actualColumns: ["user_id", "amount"],
      actualRows: [[1, "200.00"]],
      rules: { orderSensitive: true, columnNameSensitive: true, floatTolerance: 1e-5 },
    });
    expect(res.passed).toBe(false);
    expect(res.reason).toBe("row_count_mismatch");
    expect(res.rows[0]?.status).toBe("modified");
    expect(res.rows[0]?.cells[0]?.status).toBe("match");
    expect(res.rows[0]?.cells[1]?.status).toBe("mismatch");
    expect(res.rows[1]?.status).toBe("missing");
  });

  it("passes empty table vs empty table with matching columns", () => {
    const res = compareTables({
      expectedColumns: ["id", "name"],
      expectedRows: [],
      actualColumns: ["id", "name"],
      actualRows: [],
      rules: { orderSensitive: true, columnNameSensitive: true, floatTolerance: 1e-5 },
    });
    expect(res.passed).toBe(true);
  });

  describe("order-insensitive verdict does not depend on sort order", () => {
    const rules = { orderSensitive: false, columnNameSensitive: true, floatTolerance: 1e-5 };

    it("passes same rows in a different order even when sort keys collide under ICU", () => {
      // Without the \u001f separator both keys read "3:a3:b3:c". localeCompare ignores \u001f,
      // returned 0, the stable sort kept input order, and positional comparison failed.
      const res = compareTables({
        expectedColumns: ["c1", "c2"],
        expectedRows: [
          ["a3:b", "c"],
          ["a", "b3:c"],
        ],
        actualColumns: ["c1", "c2"],
        actualRows: [
          ["a", "b3:c"],
          ["a3:b", "c"],
        ],
        rules,
      });
      expect(res.passed).toBe(true);
    });

    it("passes rows equal within tolerance whose rounded sort keys fall on different sides", () => {
      // 0.000004999 and 0.000005001 differ by 2e-9 (within 1e-5) but round to 0.00000 / 0.00001,
      // so the row lands in a different sorted position on each side.
      const res = compareTables({
        expectedColumns: ["v", "tag"],
        expectedRows: [
          [0.000004999, "a"],
          [0.000001, "m"],
        ],
        actualColumns: ["v", "tag"],
        actualRows: [
          [0.000005001, "a"],
          [0.000001, "m"],
        ],
        rules,
      });
      expect(res.passed).toBe(true);
      expect(res.rows.every((r) => r.status === "matched")).toBe(true);
    });

    it("re-pairs rows when a greedy first choice blocks a valid full pairing", () => {
      // Expected 0 is within tolerance of both actual 0 and actual -0.000006,
      // expected 0.000006 only of actual 0. Taking actual 0 for expected 0 first strands
      // 0.000006; the only full pairing is 0 <-> -0.000006 and 0.000006 <-> 0.
      const res = compareTables({
        expectedColumns: ["v"],
        expectedRows: [[0], [0.000006]],
        actualColumns: ["v"],
        actualRows: [[0], [-0.000006]],
        rules,
      });
      expect(res.passed).toBe(true);
    });

    it("still fails when no full pairing exists within tolerance", () => {
      const res = compareTables({
        expectedColumns: ["v"],
        expectedRows: [[0], [0.000006]],
        actualColumns: ["v"],
        actualRows: [[-0.000006], [-0.000006]],
        rules,
      });
      expect(res.passed).toBe(false);
      expect(res.reason).toBe("cell_value_mismatch");
    });

    it("fails when re-pairing is attempted but no full pairing exists", () => {
      // Every expected row has a candidate, so the repair pass really runs and must give up:
      // two expected 0.000006 rows both need the single actual 0.
      const norm = (rows: unknown[][]) => rows.map((r) => r.map(normalizeCell));
      const m = matchRows(norm([[0], [0.000006], [0.000006]]), norm([[0], [-0.000006], [-0.000006]]), 1e-5, false);
      expect(m.pairs).toHaveLength(2);
      expect(m.unmatchedExp).toHaveLength(1);
      expect(m.unmatchedAct).toHaveLength(1);
    });

    it("re-pairs along a long chain without overflowing the stack", () => {
      // exp[i] is within tolerance of act[i] and act[i + 1] only; greedy pairing leaves the last
      // row stranded and the only fix shifts every pair by one. Longer than MAX_RESULT_ROWS.
      const n = 8000;
      const step = 0.000006;
      const norm = (rows: unknown[][]) => rows.map((r) => r.map(normalizeCell));
      const exp = norm(Array.from({ length: n }, (_, i) => [i * step]));
      const act = norm(Array.from({ length: n }, (_, i) => [(i - 1) * step]));
      const m = matchRows(exp, act, 1e-5, false);
      expect(m.unmatchedExp).toEqual([]);
      expect(m.unmatchedAct).toEqual([]);
    });

    it("matches boolean against tinyint rows in unordered mode when crossDialectBool is on", () => {
      // true/1 have different sort keys, so this goes through the scan pass, not the key pass.
      const input = {
        expectedColumns: ["id", "active"],
        expectedRows: [
          [2, false],
          [1, true],
        ],
        actualColumns: ["id", "active"],
        actualRows: [
          [1, 1],
          [2, 0],
        ],
        rules,
      };
      expect(compareTables({ ...input, crossDialectBool: true }).passed).toBe(true);
      expect(compareTables({ ...input, crossDialectBool: false }).passed).toBe(false);
    });

    it("keeps NULL distinct from empty string in unordered comparison", () => {
      const res = compareTables({
        expectedColumns: ["v"],
        expectedRows: [[null], [""]],
        actualColumns: ["v"],
        actualRows: [[""], [""]],
        rules,
      });
      expect(res.passed).toBe(false);
    });

    it("reports a row count mismatch with the leftover row as extra", () => {
      const res = compareTables({
        expectedColumns: ["id"],
        expectedRows: [[1], [2]],
        actualColumns: ["id"],
        actualRows: [[2], [1], [1]],
        rules,
      });
      expect(res.passed).toBe(false);
      expect(res.reason).toBe("row_count_mismatch");
      expect(res.rows.filter((r) => r.status === "extra")).toHaveLength(1);
      expect(res.rows.filter((r) => r.status === "matched")).toHaveLength(2);
    });

    it("matchRows pairs every row exactly once", () => {
      const norm = (rows: unknown[][]) => rows.map((r) => r.map(normalizeCell));
      const m = matchRows(norm([[1], [1], [2]]), norm([[2], [1], [1]]), 1e-5, false);
      expect(m.unmatchedExp).toEqual([]);
      expect(m.unmatchedAct).toEqual([]);
      expect(new Set(m.pairs.map(([, a]) => a)).size).toBe(3);
    });
  });
});

