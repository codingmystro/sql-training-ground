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
