import { z } from "zod";
import { DialectSchema, TrapTagSchema } from "./problem.js";
import type { Verdict } from "./event.js";
import type { PerformanceResult } from "../grading/performance.js";
import type { StyleReport } from "../grading/style.js";

export type CellValue = string | number | boolean | null;

export interface QueryTableResult {
  columns: string[];
  rows: CellValue[][];
  truncated?: boolean;
  execTimeMs: number;
}

export interface CellDiff {
  column: string;
  expected: CellValue;
  actual: CellValue;
  status: "match" | "mismatch";
}

export interface RowDiff {
  rowIndex: number;
  status: "matched" | "modified" | "missing" | "extra";
  cells: CellDiff[];
}

/** One row in the side-by-side view, with whether the other side has the same row. */
export interface ComparisonRow {
  values: CellValue[];
  /** match: both sides have this row. missing: only expected has it. extra: only yours has it. */
  status: "match" | "missing" | "extra";
}

/**
 * Display-only, set-style view of a failed result: your rows and the expected rows as two
 * lists, each row marked as found on the other side or not. Rows are paired by value
 * (matchRows), never by position, so one extra row does not make every later row look wrong.
 * It never decides the verdict.
 */
export interface ResultComparison {
  columns: string[];
  /** Expected rows; status is "match" or "missing". */
  expected: ComparisonRow[];
  /** Your rows; status is "match" or "extra". */
  actual: ComparisonRow[];
  /** Order-sensitive problem where both sides hold the same rows, only in a different order. */
  orderOnly: boolean;
  /** Either list was cut at the display limit. */
  truncated: boolean;
}

export interface TableDiffResult {
  passed: boolean;
  reason?:
    | "column_count_mismatch"
    | "column_name_mismatch"
    | "row_count_mismatch"
    | "cell_value_mismatch";
  message?: string;
  expectedColumns: string[];
  actualColumns: string[];
  expectedRowCount: number;
  actualRowCount: number;
  rows: RowDiff[];
  truncatedDiff: boolean;
  /** Present on failed results whose columns match (see ResultComparison). */
  comparison?: ResultComparison;
}

export interface TestCaseGradingResult {
  testCaseId: string;
  testCaseName: string;
  visibility: "public" | "hidden";
  verdict: Verdict;
  execTimeMs: number;
  trapsTested: z.infer<typeof TrapTagSchema>[];
  description?: string;
  errorMessage?: string;
  diff?: TableDiffResult;
  /** Preview of input tables (always shown for public tests; shown for small failed hidden tests <= 20 rows) */
  inputPreview?: Record<string, { columns: string[]; rows: CellValue[][] }>;
}

export interface GradingResponse {
  mode: "run" | "submit";
  problemId: string;
  dialect: z.infer<typeof DialectSchema>;
  verdict: Verdict;
  passedTests: number;
  totalTests: number;
  totalExecTimeMs: number;
  triggeredTraps: z.infer<typeof TrapTagSchema>[];
  testResults: TestCaseGradingResult[];
  /** Submit + AC on a problem with a speed check. */
  performance?: PerformanceResult;
  /** Submit + AC: neatness notes compared with the reference. */
  style?: StyleReport;
  eventId?: string;
}

export const GradeRequestSchema = z.object({
  problemId: z.string().min(1),
  dialect: DialectSchema,
  sql: z.string().min(1),
  hintsUsedMaxTier: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).optional(),
  durationSec: z.number().nonnegative().optional(),
  sessionId: z.string().optional(),
});
export type GradeRequest = z.infer<typeof GradeRequestSchema>;
