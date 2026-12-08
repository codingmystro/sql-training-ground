import type { GradingRules } from "../schemas/problem.js";
import type { CellDiff, CellValue, RowDiff, TableDiffResult } from "../schemas/grading.js";
import { cellsEqual, normalizeCell, rowSortKey, type NormalizedCell } from "./normalizer.js";

const MAX_DIFF_ROWS = 200;

export interface CompareTablesInput {
  expectedColumns: string[];
  expectedRows: CellValue[][];
  actualColumns: string[];
  actualRows: CellValue[][];
  rules: Pick<GradingRules, "orderSensitive" | "columnNameSensitive" | "floatTolerance">;
  crossDialectBool?: boolean;
}

/**
 * Compares an expected SQL result table against an actual SQL result table
 * and returns a cell-by-cell diff structure suitable for LeetCode-style red/green rendering.
 */
export function compareTables(input: CompareTablesInput): TableDiffResult {
  const {
    expectedColumns,
    expectedRows,
    actualColumns,
    actualRows,
    rules,
    crossDialectBool = false,
  } = input;

  const baseResult: Omit<TableDiffResult, "passed" | "rows" | "truncatedDiff"> = {
    expectedColumns,
    actualColumns,
    expectedRowCount: expectedRows.length,
    actualRowCount: actualRows.length,
  };

  // 1. Column count check
  if (expectedColumns.length !== actualColumns.length) {
    return {
      ...baseResult,
      passed: false,
      reason: "column_count_mismatch",
      message: `Expected ${expectedColumns.length} column(s) [${expectedColumns.join(", ")}], but got ${actualColumns.length} column(s) [${actualColumns.join(", ")}].`,
      rows: buildFallbackRows(expectedColumns, expectedRows, actualRows),
      truncatedDiff: Math.max(expectedRows.length, actualRows.length) > MAX_DIFF_ROWS,
    };
  }

  // 2. Column name check
  const mismatchedCols: string[] = [];
  for (let i = 0; i < expectedColumns.length; i++) {
    const exp = expectedColumns[i] ?? "";
    const act = actualColumns[i] ?? "";
    const same = rules.columnNameSensitive
      ? exp === act
      : exp.toLowerCase() === act.toLowerCase();
    if (!same) {
      mismatchedCols.push(`col #${i + 1}: expected "${exp}", got "${act}"`);
    }
  }
  if (mismatchedCols.length > 0) {
    return {
      ...baseResult,
      passed: false,
      reason: "column_name_mismatch",
      message: `Column name mismatch: ${mismatchedCols.join("; ")}.`,
      rows: buildPositionalDiffRows(
        expectedColumns,
        expectedRows.map((r) => r.map(normalizeCell)),
        actualRows.map((r) => r.map(normalizeCell)),
        rules.floatTolerance,
        crossDialectBool
      ).rows,
      truncatedDiff: Math.max(expectedRows.length, actualRows.length) > MAX_DIFF_ROWS,
    };
  }

  // 3. Normalize rows
  const normExpected = expectedRows.map((row) => row.map(normalizeCell));
  const normActual = actualRows.map((row) => row.map(normalizeCell));

  // 4. Order-sensitive comparison
  if (rules.orderSensitive) {
    const { rows, allMatched } = buildPositionalDiffRows(
      expectedColumns,
      normExpected,
      normActual,
      rules.floatTolerance,
      crossDialectBool
    );

    if (allMatched && normExpected.length === normActual.length) {
      return {
        ...baseResult,
        passed: true,
        rows,
        truncatedDiff: Math.max(normExpected.length, normActual.length) > MAX_DIFF_ROWS,
      };
    }

    const reason =
      normExpected.length !== normActual.length ? "row_count_mismatch" : "cell_value_mismatch";
    const message =
      reason === "row_count_mismatch"
        ? `Expected ${normExpected.length} row(s), but got ${normActual.length} row(s).`
        : "One or more rows or cells do not match the expected ordered output.";

    return {
      ...baseResult,
      passed: false,
      reason,
      message,
      rows,
      truncatedDiff: Math.max(normExpected.length, normActual.length) > MAX_DIFF_ROWS,
    };
  }

  // 5. Order-insensitive multiset comparison (preserves duplicate row multiplicities!)
  const sortedExp = [...normExpected].sort((a, b) =>
    rowSortKey(a, rules.floatTolerance).localeCompare(rowSortKey(b, rules.floatTolerance))
  );
  const sortedAct = [...normActual].sort((a, b) =>
    rowSortKey(a, rules.floatTolerance).localeCompare(rowSortKey(b, rules.floatTolerance))
  );

  // Fast exact multiset match check
  let multisetEqual = sortedExp.length === sortedAct.length;
  if (multisetEqual) {
    for (let i = 0; i < sortedExp.length; i++) {
      const expRow = sortedExp[i]!;
      const actRow = sortedAct[i]!;
      if (!rowsEqual(expRow, actRow, rules.floatTolerance, crossDialectBool)) {
        multisetEqual = false;
        break;
      }
    }
  }

  if (multisetEqual) {
    const matchedRows: RowDiff[] = sortedExp.slice(0, MAX_DIFF_ROWS).map((row, idx) => ({
      rowIndex: idx,
      status: "matched",
      cells: expectedColumns.map((col, colIdx) => ({
        column: col,
        expected: row[colIdx]?.raw ?? null,
        actual: sortedAct[idx]?.[colIdx]?.raw ?? null,
        status: "match",
      })),
    }));

    return {
      ...baseResult,
      passed: true,
      rows: matchedRows,
      truncatedDiff: sortedExp.length > MAX_DIFF_ROWS,
    };
  }

  // Build informative diff for order-insensitive mismatch:
  // First consume exact multiset matches, then pair remaining expected vs actual rows to show cell-level diffs
  const diffRows = buildUnorderedDiffRows(
    expectedColumns,
    sortedExp,
    sortedAct,
    rules.floatTolerance,
    crossDialectBool
  );

  const reason =
    normExpected.length !== normActual.length ? "row_count_mismatch" : "cell_value_mismatch";
  const message =
    reason === "row_count_mismatch"
      ? `Expected ${normExpected.length} row(s), but got ${normActual.length} row(s).`
      : "Result rows do not match expected output (order ignored).";

  return {
    ...baseResult,
    passed: false,
    reason,
    message,
    rows: diffRows.slice(0, MAX_DIFF_ROWS),
    truncatedDiff: diffRows.length > MAX_DIFF_ROWS,
  };
}

function rowsEqual(
  a: NormalizedCell[],
  b: NormalizedCell[],
  floatTolerance: number,
  crossDialectBool: boolean
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!cellsEqual(a[i]!, b[i]!, { floatTolerance, crossDialectBool })) {
      return false;
    }
  }
  return true;
}

function buildPositionalDiffRows(
  columns: string[],
  normExp: NormalizedCell[][],
  normAct: NormalizedCell[][],
  floatTolerance: number,
  crossDialectBool: boolean
): { rows: RowDiff[]; allMatched: boolean } {
  const maxLen = Math.max(normExp.length, normAct.length);
  const rows: RowDiff[] = [];
  let allMatched = normExp.length === normAct.length;

  for (let i = 0; i < maxLen; i++) {
    const expRow = normExp[i];
    const actRow = normAct[i];

    if (expRow && actRow) {
      let rowMatch = true;
      const cells: CellDiff[] = columns.map((col, cIdx) => {
        const expCell = expRow[cIdx]!;
        const actCell = actRow[cIdx]!;
        const ok = cellsEqual(expCell, actCell, { floatTolerance, crossDialectBool });
        if (!ok) rowMatch = false;
        return {
          column: col,
          expected: expCell.raw,
          actual: actCell.raw,
          status: ok ? "match" : "mismatch",
        };
      });
      if (!rowMatch) allMatched = false;
      if (i < MAX_DIFF_ROWS) {
        rows.push({ rowIndex: i, status: rowMatch ? "matched" : "modified", cells });
      }
    } else if (expRow && !actRow) {
      allMatched = false;
      if (i < MAX_DIFF_ROWS) {
        rows.push({
          rowIndex: i,
          status: "missing",
          cells: columns.map((col, cIdx) => ({
            column: col,
            expected: expRow[cIdx]?.raw ?? null,
            actual: null,
            status: "mismatch",
          })),
        });
      }
    } else if (!expRow && actRow) {
      allMatched = false;
      if (i < MAX_DIFF_ROWS) {
        rows.push({
          rowIndex: i,
          status: "extra",
          cells: columns.map((col, cIdx) => ({
            column: col,
            expected: null,
            actual: actRow[cIdx]?.raw ?? null,
            status: "mismatch",
          })),
        });
      }
    }
  }

  return { rows, allMatched };
}

function buildUnorderedDiffRows(
  columns: string[],
  sortedExp: NormalizedCell[][],
  sortedAct: NormalizedCell[][],
  floatTolerance: number,
  crossDialectBool: boolean
): RowDiff[] {
  const usedAct = new Array<boolean>(sortedAct.length).fill(false);
  const matchedPairs: Array<{ exp: NormalizedCell[]; act: NormalizedCell[] }> = [];
  const unmatchedExp: NormalizedCell[][] = [];

  // Greedy exact match pass
  for (const expRow of sortedExp) {
    let foundIdx = -1;
    for (let j = 0; j < sortedAct.length; j++) {
      if (!usedAct[j] && rowsEqual(expRow, sortedAct[j]!, floatTolerance, crossDialectBool)) {
        foundIdx = j;
        break;
      }
    }
    if (foundIdx !== -1) {
      usedAct[foundIdx] = true;
      matchedPairs.push({ exp: expRow, act: sortedAct[foundIdx]! });
    } else {
      unmatchedExp.push(expRow);
    }
  }

  const unmatchedAct: NormalizedCell[][] = [];
  for (let j = 0; j < sortedAct.length; j++) {
    if (!usedAct[j]) unmatchedAct.push(sortedAct[j]!);
  }

  const result: RowDiff[] = [];
  let rowIndex = 0;

  // Show mismatched/missing/extra rows FIRST so users immediately see what broke
  const pairCount = Math.min(unmatchedExp.length, unmatchedAct.length);
  for (let i = 0; i < pairCount; i++) {
    const expRow = unmatchedExp[i]!;
    const actRow = unmatchedAct[i]!;
    const cells: CellDiff[] = columns.map((col, cIdx) => {
      const expCell = expRow[cIdx]!;
      const actCell = actRow[cIdx]!;
      const ok = cellsEqual(expCell, actCell, { floatTolerance, crossDialectBool });
      return {
        column: col,
        expected: expCell.raw,
        actual: actCell.raw,
        status: ok ? "match" : "mismatch",
      };
    });
    result.push({ rowIndex: rowIndex++, status: "modified", cells });
  }

  for (let i = pairCount; i < unmatchedExp.length; i++) {
    const expRow = unmatchedExp[i]!;
    result.push({
      rowIndex: rowIndex++,
      status: "missing",
      cells: columns.map((col, cIdx) => ({
        column: col,
        expected: expRow[cIdx]?.raw ?? null,
        actual: null,
        status: "mismatch",
      })),
    });
  }

  for (let i = pairCount; i < unmatchedAct.length; i++) {
    const actRow = unmatchedAct[i]!;
    result.push({
      rowIndex: rowIndex++,
      status: "extra",
      cells: columns.map((col, cIdx) => ({
        column: col,
        expected: null,
        actual: actRow[cIdx]?.raw ?? null,
        status: "mismatch",
      })),
    });
  }

  for (const pair of matchedPairs) {
    result.push({
      rowIndex: rowIndex++,
      status: "matched",
      cells: columns.map((col, cIdx) => ({
        column: col,
        expected: pair.exp[cIdx]?.raw ?? null,
        actual: pair.act[cIdx]?.raw ?? null,
        status: "match",
      })),
    });
  }

  return result;
}

function buildFallbackRows(
  expectedColumns: string[],
  expectedRows: CellValue[][],
  actualRows: CellValue[][]
): RowDiff[] {
  const maxLen = Math.min(MAX_DIFF_ROWS, Math.max(expectedRows.length, actualRows.length));
  const rows: RowDiff[] = [];
  for (let i = 0; i < maxLen; i++) {
    const expRow = expectedRows[i];
    const actRow = actualRows[i];
    rows.push({
      rowIndex: i,
      status: expRow && actRow ? "modified" : expRow ? "missing" : "extra",
      cells: expectedColumns.map((col, cIdx) => ({
        column: col,
        expected: expRow?.[cIdx] ?? null,
        actual: actRow?.[cIdx] ?? null,
        status: "mismatch",
      })),
    });
  }
  return rows;
}
