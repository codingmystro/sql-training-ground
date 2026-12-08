import { describe, expect, it } from "vitest";
import { cellsEqual, normalizeCell } from "./normalizer.js";
import { compareTables } from "./diff.js";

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
});
