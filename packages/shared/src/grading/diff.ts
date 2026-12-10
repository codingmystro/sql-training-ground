import type { GradingRules } from "../schemas/problem.js";
import type {
  CellDiff,
  CellValue,
  ComparisonRow,
  ResultComparison,
  RowDiff,
  TableDiffResult,
} from "../schemas/grading.js";
import { cellsEqual, normalizeCell, rowSortKey, type NormalizedCell } from "./normalizer.js";

const MAX_DIFF_ROWS = 200;
/**
 * The side-by-side view pairs rows by value, which costs up to (expected x actual) row
 * comparisons when most rows are wrong. Above this many rows on either side it is skipped
 * and the UI falls back to the plain diff table.
 */
const MAX_COMPARISON_INPUT_ROWS = 2000;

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
      comparison: buildComparisonForDisplay(
        expectedColumns,
        normExpected,
        normActual,
        true,
        rules.floatTolerance,
        crossDialectBool
      ),
      rows,
      truncatedDiff: Math.max(normExpected.length, normActual.length) > MAX_DIFF_ROWS,
    };
  }

  // 5. Order-insensitive multiset comparison (preserves duplicate row multiplicities!)
  //
  // The verdict comes from actually pairing rows (see matchRows), never from sorting both
  // sides and comparing by position. Positional comparison after a sort is only sound if the
  // sort order agrees exactly with cellsEqual, and it cannot: floatTolerance makes two rows
  // "equal" even when their rounded sort keys differ. Sorting below is for display only.
  const tol = rules.floatTolerance;
  const sortedExp = sortForDisplay(normExpected, tol);
  const sortedAct = sortForDisplay(normActual, tol);
  const match = matchRows(sortedExp, sortedAct, tol, crossDialectBool);
  const passed = match.unmatchedExp.length === 0 && match.unmatchedAct.length === 0;

  if (passed) {
    const matchedRows: RowDiff[] = match.pairs.slice(0, MAX_DIFF_ROWS).map(([e, a], idx) =>
      matchedRowDiff(idx, expectedColumns, sortedExp[e]!, sortedAct[a]!)
    );

    return {
      ...baseResult,
      passed: true,
      rows: matchedRows,
      truncatedDiff: sortedExp.length > MAX_DIFF_ROWS,
    };
  }

  const diffRows = buildUnorderedDiffRows(
    expectedColumns,
    sortedExp,
    sortedAct,
    match,
    tol,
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
    comparison: comparisonFromMatch(expectedColumns, sortedExp, sortedAct, match, false),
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

/**
 * Sorts rows into a stable, deterministic order for DISPLAY. Uses plain code-unit comparison
 * (`<`), not localeCompare: ICU collation ignores control characters such as the \u001f
 * separator in rowSortKey, so two different keys could compare as 0. Correctness of the
 * verdict does not depend on this order (see matchRows).
 */
function sortForDisplay(rows: NormalizedCell[][], floatTolerance: number): NormalizedCell[][] {
  const keyed = rows.map((row) => ({ row, key: rowSortKey(row, floatTolerance) }));
  keyed.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return keyed.map((k) => k.row);
}

export interface RowMatching {
  /** [expectedIndex, actualIndex] pairs whose rows are equal under rowsEqual. */
  pairs: Array<[number, number]>;
  unmatchedExp: number[];
  unmatchedAct: number[];
}

/**
 * Pairs each expected row with a distinct, equal actual row, maximising the number of pairs.
 * The tables are equal as multisets exactly when every row on both sides is paired.
 *
 * 1. Exact-key pass: rows with the same rowSortKey are tried first (O(n) for the usual case
 *    where the answer is right). A key hit is only a candidate; rowsEqual still decides.
 * 2. Scan pass: remaining expected rows try every free actual row.
 * 3. Repair pass: with floatTolerance, "equal" is not transitive, so a greedy choice can take
 *    a row another expected row needed. For any expected row still unpaired that IS equal to
 *    some actual row, search for a chain of re-pairings that frees one (augmenting path).
 *    Expected rows equal to no actual row at all skip this pass, so wrong answers stay cheap.
 */
export function matchRows(
  exp: NormalizedCell[][],
  act: NormalizedCell[][],
  floatTolerance: number,
  crossDialectBool: boolean
): RowMatching {
  const eq = (e: number, a: number) => rowsEqual(exp[e]!, act[a]!, floatTolerance, crossDialectBool);
  const actOwner = new Array<number>(act.length).fill(-1); // actual index -> expected index
  const expMatch = new Array<number>(exp.length).fill(-1); // expected index -> actual index

  // 1. Exact-key pass
  const buckets = new Map<string, number[]>();
  act.forEach((row, a) => {
    const key = rowSortKey(row, floatTolerance);
    const list = buckets.get(key);
    if (list) list.push(a);
    else buckets.set(key, [a]);
  });
  exp.forEach((row, e) => {
    const list = buckets.get(rowSortKey(row, floatTolerance));
    if (!list) return;
    const pos = list.findIndex((a) => actOwner[a] === -1 && eq(e, a));
    if (pos === -1) return;
    const a = list[pos]!;
    // Remove in O(1): order inside a bucket does not matter.
    list[pos] = list[list.length - 1]!;
    list.pop();
    actOwner[a] = e;
    expMatch[e] = a;
  });

  // 2. Scan pass (also records which expected rows have any equal actual row at all)
  const hasCandidate = new Array<boolean>(exp.length).fill(false);
  for (let e = 0; e < exp.length; e++) {
    if (expMatch[e] !== -1) continue;
    for (let a = 0; a < act.length; a++) {
      if (!eq(e, a)) continue;
      hasCandidate[e] = true;
      if (actOwner[a] === -1) {
        actOwner[a] = e;
        expMatch[e] = a;
        break;
      }
    }
  }

  // 3. Repair pass (augmenting paths, Kuhn's algorithm). Neighbour lists are built lazily.
  const neighbours = new Map<number, number[]>();
  const neighboursOf = (e: number): number[] => {
    let list = neighbours.get(e);
    if (!list) {
      list = [];
      for (let a = 0; a < act.length; a++) if (eq(e, a)) list.push(a);
      neighbours.set(e, list);
    }
    return list;
  };
  // Iterative depth-first search, not recursion: a chain of re-pairings can be as long as
  // the result (MAX_RESULT_ROWS = 5000), and a recursive version overflowed the call stack
  // just above that. pathExp[k] is the expected row at depth k; pathAct[k] is the actual
  // row it would take, currently owned by pathExp[k + 1].
  const tryAugment = (root: number): boolean => {
    const visited = new Array<boolean>(act.length).fill(false);
    const pathExp: number[] = [root];
    const nextNeighbour: number[] = [0];
    const pathAct: number[] = [];
    while (pathExp.length > 0) {
      const depth = pathExp.length - 1;
      const e = pathExp[depth]!;
      const list = neighboursOf(e);
      const i = nextNeighbour[depth]!;
      if (i >= list.length) {
        // Dead end: back up one level.
        pathExp.pop();
        nextNeighbour.pop();
        pathAct.pop();
        continue;
      }
      nextNeighbour[depth] = i + 1;
      const a = list[i]!;
      if (visited[a]) continue;
      visited[a] = true;
      pathAct.push(a);
      const owner = actOwner[a]!;
      if (owner === -1) {
        // Free row found: shift every row on the path to its new partner.
        for (let k = 0; k < pathExp.length; k++) {
          actOwner[pathAct[k]!] = pathExp[k]!;
          expMatch[pathExp[k]!] = pathAct[k]!;
        }
        return true;
      }
      pathExp.push(owner);
      nextNeighbour.push(0);
    }
    return false;
  };
  for (let e = 0; e < exp.length; e++) {
    if (expMatch[e] === -1 && hasCandidate[e]) tryAugment(e);
  }

  const pairs: Array<[number, number]> = [];
  const unmatchedExp: number[] = [];
  expMatch.forEach((a, e) => (a === -1 ? unmatchedExp.push(e) : pairs.push([e, a])));
  const unmatchedAct: number[] = [];
  actOwner.forEach((e, a) => {
    if (e === -1) unmatchedAct.push(a);
  });
  return { pairs, unmatchedExp, unmatchedAct };
}

/**
 * Builds the side-by-side view. Order-sensitive problems keep each side in its own order, so
 * the learner sees their rows exactly as returned; the verdict is not recomputed here.
 */
function buildComparisonForDisplay(
  columns: string[],
  exp: NormalizedCell[][],
  act: NormalizedCell[][],
  orderSensitive: boolean,
  floatTolerance: number,
  crossDialectBool: boolean
): ResultComparison | undefined {
  if (exp.length > MAX_COMPARISON_INPUT_ROWS || act.length > MAX_COMPARISON_INPUT_ROWS) {
    return undefined;
  }
  const match = matchRows(exp, act, floatTolerance, crossDialectBool);
  return comparisonFromMatch(columns, exp, act, match, orderSensitive);
}

function comparisonFromMatch(
  columns: string[],
  exp: NormalizedCell[][],
  act: NormalizedCell[][],
  match: RowMatching,
  orderSensitive: boolean
): ResultComparison {
  const expMatched = new Array<boolean>(exp.length).fill(false);
  const actMatched = new Array<boolean>(act.length).fill(false);
  for (const [e, a] of match.pairs) {
    expMatched[e] = true;
    actMatched[a] = true;
  }
  const toRows = (
    rows: NormalizedCell[][],
    matched: boolean[],
    otherwise: "missing" | "extra"
  ): ComparisonRow[] =>
    rows.slice(0, MAX_DIFF_ROWS).map((row, i) => ({
      values: row.map((c) => c.raw),
      status: matched[i] ? "match" : otherwise,
    }));

  return {
    columns,
    expected: toRows(exp, expMatched, "missing"),
    actual: toRows(act, actMatched, "extra"),
    orderOnly:
      orderSensitive && match.unmatchedExp.length === 0 && match.unmatchedAct.length === 0,
    truncated: exp.length > MAX_DIFF_ROWS || act.length > MAX_DIFF_ROWS,
  };
}

function matchedRowDiff(
  rowIndex: number,
  columns: string[],
  exp: NormalizedCell[],
  act: NormalizedCell[]
): RowDiff {
  return {
    rowIndex,
    status: "matched",
    cells: columns.map((col, cIdx) => ({
      column: col,
      expected: exp[cIdx]?.raw ?? null,
      actual: act[cIdx]?.raw ?? null,
      status: "match",
    })),
  };
}

function buildUnorderedDiffRows(
  columns: string[],
  sortedExp: NormalizedCell[][],
  sortedAct: NormalizedCell[][],
  match: RowMatching,
  floatTolerance: number,
  crossDialectBool: boolean
): RowDiff[] {
  const unmatchedExp = match.unmatchedExp.map((e) => sortedExp[e]!);
  const unmatchedAct = match.unmatchedAct.map((a) => sortedAct[a]!);

  const result: RowDiff[] = [];
  let rowIndex = 0;

  // Show mismatched/missing/extra rows FIRST so users immediately see what broke.
  // Pairing leftovers side by side is a display hint only; the verdict is already decided.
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

  for (const [e, a] of match.pairs) {
    result.push(matchedRowDiff(rowIndex++, columns, sortedExp[e]!, sortedAct[a]!));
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
