export const TRAP_TAGS = [
  "empty_table",
  "null_comparison",
  "null_not_in",
  "left_join_where_trap",
  "join_fanout",
  "zero_count_missing",
  "tie_breaking",
  "division_by_zero",
  "integer_division",
  "date_boundary",
  "duplicate_rows",
  "window_frame_default",
  "group_by_strict",
  "case_sensitivity",
  "single_row_or_all_same",
] as const;

export type TrapTag = (typeof TRAP_TAGS)[number];

export interface TrapDefinition {
  id: TrapTag;
  label: string;
  description: string;
  defenseTip: string;
}

export const TRAPS: readonly TrapDefinition[] = [
  {
    id: "empty_table",
    label: "Empty Table / Zero Rows",
    description: "Input table is empty or filter produces 0 rows.",
    defenseTip: "Check whether the spec expects 0 rows or a single row with NULL/0 (e.g., scalar subquery or COALESCE).",
  },
  {
    id: "null_comparison",
    label: "NULL Three-Valued Logic",
    description: "Direct = or != comparison against nullable columns evaluates to UNKNOWN and drops rows.",
    defenseTip: "Explicitly add OR col IS NULL, or use COALESCE / IS DISTINCT FROM.",
  },
  {
    id: "null_not_in",
    label: "NOT IN with NULL Subquery",
    description: "x NOT IN (1, 2, NULL) always evaluates to UNKNOWN, returning 0 rows.",
    defenseTip: "Prefer NOT EXISTS or LEFT JOIN ... WHERE right.key IS NULL (or filter IS NOT NULL inside IN).",
  },
  {
    id: "left_join_where_trap",
    label: "LEFT JOIN Filtered in WHERE",
    description: "Filtering a right-table column in WHERE discards NULL-padded rows and turns LEFT JOIN into INNER JOIN.",
    defenseTip: "Move right-table predicates into the ON clause (unless intentionally testing IS NULL).",
  },
  {
    id: "join_fanout",
    label: "Join Fan-Out Inflation",
    description: "Joining two 1-to-many tables directly multiplies rows and inflates SUM/COUNT.",
    defenseTip: "Pre-aggregate each branch to the entity grain in separate CTEs before joining.",
  },
  {
    id: "zero_count_missing",
    label: "Zero-Activity Entities Dropped",
    description: "Entities with 0 matching child rows disappear or show NULL instead of 0.",
    defenseTip: "Anchor from the full entity/grid table with LEFT JOIN, COUNT(child.id), and COALESCE(SUM(...), 0).",
  },
  {
    id: "tie_breaking",
    label: "Tie-Breaking Boundary",
    description: "Tied values at rank cutoff behave differently under ROW_NUMBER, RANK, and DENSE_RANK.",
    defenseTip: "Confirm whether ties share ranks (DENSE_RANK/RANK) or need a deterministic secondary ORDER BY.",
  },
  {
    id: "division_by_zero",
    label: "Division by Zero",
    description: "Denominator can be 0 when an entity has no events or total is 0.",
    defenseTip: "Wrap denominator in NULLIF(denom, 0) and COALESCE the ratio if 0.00 is required.",
  },
  {
    id: "integer_division",
    label: "Integer Division Truncation",
    description: "PostgreSQL truncates INT / INT (e.g. 1 / 2 = 0), whereas MySQL produces decimal 0.5000.",
    defenseTip: "Multiply numerator by 1.0 or cast to NUMERIC/DECIMAL before dividing.",
  },
  {
    id: "date_boundary",
    label: "Date & Timestamp Boundaries",
    description: "BETWEEN '2025-01-01' AND '2025-01-31' misses timestamps like '2025-01-31 14:30:00'.",
    defenseTip: "Use half-open intervals: ts >= '2025-01-01' AND ts < '2025-02-01'.",
  },
  {
    id: "duplicate_rows",
    label: "Duplicate Rows / Events",
    description: "Input contains multiple events per user/day or legitimate duplicate rows dropped by UNION.",
    defenseTip: "Deduplicate explicitly (SELECT DISTINCT) before streak/count logic; use UNION ALL when preserving duplicates.",
  },
  {
    id: "window_frame_default",
    label: "Default Window Frame Trap",
    description: "ORDER BY in OVER() defaults to RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW (peers grouped; LAST_VALUE stops at current row).",
    defenseTip: "Declare explicit ROWS BETWEEN ... or RANGE BETWEEN INTERVAL ... frames.",
  },
  {
    id: "group_by_strict",
    label: "Strict GROUP BY Violation",
    description: "Selecting non-aggregated columns absent from GROUP BY fails in PostgreSQL and MySQL ONLY_FULL_GROUP_BY.",
    defenseTip: "Include all non-aggregated SELECT columns in GROUP BY or aggregate them intentionally.",
  },
  {
    id: "case_sensitivity",
    label: "Case Sensitivity / Collation",
    description: "MySQL default utf8mb4_0900_ai_ci is case-insensitive while PostgreSQL text comparison is case-sensitive.",
    defenseTip: "Normalize with LOWER() when case-insensitive matching is desired across both engines.",
  },
  {
    id: "single_row_or_all_same",
    label: "Single Row / Uniform Values",
    description: "Only 1 row exists or every row shares the exact same value (e.g., no 2nd distinct salary).",
    defenseTip: "Test your query mentally on a 1-row table and an all-equal-values table.",
  },
] as const;

export const TRAP_MAP: Record<TrapTag, TrapDefinition> = Object.fromEntries(
  TRAPS.map((t) => [t.id, t])
) as Record<TrapTag, TrapDefinition>;
