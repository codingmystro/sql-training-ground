export type TrackId = "sql50_core" | "advanced";

export type SkillGroupId =
  | "filtering_null"
  | "joins_sets"
  | "aggregation"
  | "subqueries_cte"
  | "core_window"
  | "advanced_window"
  | "classic_hard"
  | "recursive_cte"
  | "reshaping_json"
  | "optimization";

export const SKILL_IDS = [
  // Track 1: Core & LeetCode SQL 50 Foundation (20)
  "select_filter_basics",
  "null_three_valued_logic",
  "string_pattern_matching",
  "date_range_boundaries",
  "inner_left_join_basics",
  "anti_join_missing_records",
  "self_join_pairs",
  "join_fanout_dedup",
  "cross_join_matrix",
  "group_by_having",
  "conditional_aggregation",
  "division_by_zero_precision",
  "null_in_aggregates",
  "correlated_subquery",
  "cte_multi_step",
  "exists_vs_in_traps",
  "set_operations",
  "order_limit_offset_ties",
  "top_n_per_group",
  "running_totals_basic",
  // Track 2: Advanced & Production SQL (14)
  "window_frames_rows_range",
  "lead_lag_sessionization",
  "first_last_nth_value",
  "percent_rank_median",
  "gaps_and_islands",
  "overlapping_intervals",
  "date_spine_fill",
  "retention_cohort_funnel",
  "recursive_hierarchy",
  "recursive_graph_cycles",
  "recursive_series_gen",
  "pivoting_unpivoting",
  "json_querying",
  "explain_index_sargability",
] as const;

export type SkillId = (typeof SKILL_IDS)[number];

export interface SkillDefinition {
  id: SkillId;
  name: string;
  group: SkillGroupId;
  groupLabel: string;
  track: TrackId;
  order: number;
  summary: string;
  prerequisites: SkillId[];
}

export const SKILLS: readonly SkillDefinition[] = [
  // Group A: Filtering & NULL
  {
    id: "select_filter_basics",
    name: "Basic Filtering & Boolean Logic",
    group: "filtering_null",
    groupLabel: "A. Filtering & NULL",
    track: "sql50_core",
    order: 1,
    summary: "AND/OR precedence, parentheses, IN/BETWEEN semantics.",
    prerequisites: [],
  },
  {
    id: "null_three_valued_logic",
    name: "Three-Valued Logic (NULL)",
    group: "filtering_null",
    groupLabel: "A. Filtering & NULL",
    track: "sql50_core",
    order: 2,
    summary: "Handling UNKNOWN in != comparisons, IS NULL, COALESCE, IS DISTINCT FROM.",
    prerequisites: ["select_filter_basics"],
  },
  {
    id: "string_pattern_matching",
    name: "String Functions & Regex",
    group: "filtering_null",
    groupLabel: "A. Filtering & NULL",
    track: "sql50_core",
    order: 3,
    summary: "LIKE, regex matching, string splitting/formatting and collation differences.",
    prerequisites: ["select_filter_basics"],
  },
  {
    id: "date_range_boundaries",
    name: "Date Arithmetic & Boundaries",
    group: "filtering_null",
    groupLabel: "A. Filtering & NULL",
    track: "sql50_core",
    order: 4,
    summary: "Half-open date ranges (>= start AND < next_day), TIMESTAMP traps, month boundaries.",
    prerequisites: ["select_filter_basics"],
  },

  // Group B: Joins & Relational Semantics
  {
    id: "inner_left_join_basics",
    name: "INNER & LEFT JOIN Semantics",
    group: "joins_sets",
    groupLabel: "B. Joins & Sets",
    track: "sql50_core",
    order: 5,
    summary: "Placement of filters in ON vs WHERE without accidentally turning LEFT into INNER.",
    prerequisites: ["null_three_valued_logic"],
  },
  {
    id: "anti_join_missing_records",
    name: "Anti-Join & Missing Data",
    group: "joins_sets",
    groupLabel: "B. Joins & Sets",
    track: "sql50_core",
    order: 6,
    summary: "Finding unmatched records safely with LEFT JOIN ... IS NULL or NOT EXISTS.",
    prerequisites: ["inner_left_join_basics"],
  },
  {
    id: "self_join_pairs",
    name: "Self-Joins & Pairwise Comparison",
    group: "joins_sets",
    groupLabel: "B. Joins & Sets",
    track: "sql50_core",
    order: 7,
    summary: "Comparing rows within the same table while avoiding self-pairs and reversed duplicates.",
    prerequisites: ["inner_left_join_basics"],
  },
  {
    id: "join_fanout_dedup",
    name: "Join Fan-Out & Pre-Aggregation",
    group: "joins_sets",
    groupLabel: "B. Joins & Sets",
    track: "sql50_core",
    order: 8,
    summary: "Preventing inflated SUM/COUNT across 1-N and N-M joins by pre-aggregating in CTEs.",
    prerequisites: ["inner_left_join_basics", "group_by_having"],
  },
  {
    id: "cross_join_matrix",
    name: "Cross Join & Combination Grid",
    group: "joins_sets",
    groupLabel: "B. Joins & Sets",
    track: "sql50_core",
    order: 9,
    summary: "Building complete cartesian grids so zero-activity pairs still appear with count 0.",
    prerequisites: ["inner_left_join_basics"],
  },

  // Group C: Aggregation
  {
    id: "group_by_having",
    name: "GROUP BY & HAVING",
    group: "aggregation",
    groupLabel: "C. Aggregation",
    track: "sql50_core",
    order: 10,
    summary: "Filtering pre- vs post-aggregation and satisfying strict ONLY_FULL_GROUP_BY.",
    prerequisites: ["select_filter_basics"],
  },
  {
    id: "conditional_aggregation",
    name: "Conditional Aggregation",
    group: "aggregation",
    groupLabel: "C. Aggregation",
    track: "sql50_core",
    order: 11,
    summary: "Multi-metric breakdowns using CASE WHEN inside SUM/COUNT or PG FILTER.",
    prerequisites: ["group_by_having"],
  },
  {
    id: "division_by_zero_precision",
    name: "Ratio, Precision & Division by Zero",
    group: "aggregation",
    groupLabel: "C. Aggregation",
    track: "sql50_core",
    order: 12,
    summary: "NULLIF zero guards, avoiding PostgreSQL integer truncation, exact rounding.",
    prerequisites: ["conditional_aggregation"],
  },
  {
    id: "null_in_aggregates",
    name: "Aggregates on Empty/NULL Sets",
    group: "aggregation",
    groupLabel: "C. Aggregation",
    track: "sql50_core",
    order: 13,
    summary: "COUNT(*) vs COUNT(col), AVG ignoring NULLs, COALESCE on empty aggregates.",
    prerequisites: ["group_by_having", "null_three_valued_logic"],
  },

  // Group D: Subqueries & CTE
  {
    id: "correlated_subquery",
    name: "Correlated Subqueries",
    group: "subqueries_cte",
    groupLabel: "D. Subqueries & CTE",
    track: "sql50_core",
    order: 14,
    summary: "Row-dependent subqueries for per-group thresholds and comparisons.",
    prerequisites: ["group_by_having"],
  },
  {
    id: "cte_multi_step",
    name: "Multi-Step CTE Pipelines",
    group: "subqueries_cte",
    groupLabel: "D. Subqueries & CTE",
    track: "sql50_core",
    order: 15,
    summary: "Decomposing multi-stage business logic cleanly into readable CTE stages.",
    prerequisites: ["group_by_having", "inner_left_join_basics"],
  },
  {
    id: "exists_vs_in_traps",
    name: "EXISTS / ANY / ALL vs IN",
    group: "subqueries_cte",
    groupLabel: "D. Subqueries & CTE",
    track: "sql50_core",
    order: 16,
    summary: "Avoiding NOT IN NULL collapse and choosing semi-joins cleanly.",
    prerequisites: ["anti_join_missing_records"],
  },
  {
    id: "set_operations",
    name: "UNION, INTERSECT & EXCEPT",
    group: "subqueries_cte",
    groupLabel: "D. Subqueries & CTE",
    track: "sql50_core",
    order: 17,
    summary: "UNION vs UNION ALL duplicate preservation and aligned column typing.",
    prerequisites: ["select_filter_basics"],
  },

  // Group E: Core Window & Ranking
  {
    id: "order_limit_offset_ties",
    name: "Sorting, LIMIT/OFFSET & Ties",
    group: "core_window",
    groupLabel: "E. Core Window & Ranking",
    track: "sql50_core",
    order: 18,
    summary: "Nth distinct value, returning NULL when fewer than N rows exist, NULL ordering.",
    prerequisites: ["null_three_valued_logic"],
  },
  {
    id: "top_n_per_group",
    name: "Top-N per Group",
    group: "core_window",
    groupLabel: "E. Core Window & Ranking",
    track: "sql50_core",
    order: 19,
    summary: "Choosing ROW_NUMBER vs RANK vs DENSE_RANK under tie-breaking rules.",
    prerequisites: ["cte_multi_step", "order_limit_offset_ties"],
  },
  {
    id: "running_totals_basic",
    name: "Running Totals & Cumulative %",
    group: "core_window",
    groupLabel: "E. Core Window & Ranking",
    track: "sql50_core",
    order: 20,
    summary: "Cumulative sums/percentages and the default RANGE peer-grouping pitfall.",
    prerequisites: ["top_n_per_group"],
  },

  // Track 2: Advanced & Production SQL
  // Group F: Advanced Window
  {
    id: "window_frames_rows_range",
    name: "Window Frames (ROWS vs RANGE)",
    group: "advanced_window",
    groupLabel: "F. Advanced Window",
    track: "advanced",
    order: 21,
    summary: "Rolling time windows with missing dates vs fixed N-row frames.",
    prerequisites: ["running_totals_basic", "date_range_boundaries"],
  },
  {
    id: "lead_lag_sessionization",
    name: "LEAD/LAG & Sessionization",
    group: "advanced_window",
    groupLabel: "F. Advanced Window",
    track: "advanced",
    order: 22,
    summary: "Detecting state transitions and splitting event streams into inactivity sessions.",
    prerequisites: ["running_totals_basic"],
  },
  {
    id: "first_last_nth_value",
    name: "FIRST_VALUE / LAST_VALUE",
    group: "advanced_window",
    groupLabel: "F. Advanced Window",
    track: "advanced",
    order: 23,
    summary: "Explicit UNBOUNDED FOLLOWING frames to avoid the LAST_VALUE default frame trap.",
    prerequisites: ["window_frames_rows_range"],
  },
  {
    id: "percent_rank_median",
    name: "Percentiles, Median & NTILE",
    group: "advanced_window",
    groupLabel: "F. Advanced Window",
    track: "advanced",
    order: 24,
    summary: "Portable exact medians (even/odd counts) and quartile bucketing.",
    prerequisites: ["top_n_per_group", "division_by_zero_precision"],
  },

  // Group G: Classic Hard Patterns
  {
    id: "gaps_and_islands",
    name: "Gaps & Islands",
    group: "classic_hard",
    groupLabel: "G. Classic Hard Patterns",
    track: "advanced",
    order: 25,
    summary: "Grouping consecutive dates/sequences using row-number offset or lag flags.",
    prerequisites: ["lead_lag_sessionization", "date_range_boundaries"],
  },
  {
    id: "overlapping_intervals",
    name: "Overlapping & Merging Intervals",
    group: "classic_hard",
    groupLabel: "G. Classic Hard Patterns",
    track: "advanced",
    order: 26,
    summary: "Merging overlapping time ranges and computing peak concurrency.",
    prerequisites: ["gaps_and_islands"],
  },
  {
    id: "date_spine_fill",
    name: "Date Spine & Gap Filling",
    group: "classic_hard",
    groupLabel: "G. Classic Hard Patterns",
    track: "advanced",
    order: 27,
    summary: "Generating complete calendar spines and filling missing periods with zeros or LOCF.",
    prerequisites: ["recursive_series_gen", "inner_left_join_basics"],
  },
  {
    id: "retention_cohort_funnel",
    name: "Retention, Cohort & Funnels",
    group: "classic_hard",
    groupLabel: "G. Classic Hard Patterns",
    track: "advanced",
    order: 28,
    summary: "Day-N cohort retention matrices and ordered multi-step conversion funnels.",
    prerequisites: ["cte_multi_step", "division_by_zero_precision", "date_range_boundaries"],
  },

  // Group H: Recursive CTEs
  {
    id: "recursive_hierarchy",
    name: "Tree & Org Chart Traversal",
    group: "recursive_cte",
    groupLabel: "H. Recursive CTEs",
    track: "advanced",
    order: 29,
    summary: "Traversing manager/category trees, depths, paths, and subtree rollups.",
    prerequisites: ["cte_multi_step", "self_join_pairs"],
  },
  {
    id: "recursive_graph_cycles",
    name: "Graph Traversal & Cycle Guard",
    group: "recursive_cte",
    groupLabel: "H. Recursive CTEs",
    track: "advanced",
    order: 30,
    summary: "Shortest paths and preventing infinite recursion in cyclic graphs.",
    prerequisites: ["recursive_hierarchy"],
  },
  {
    id: "recursive_series_gen",
    name: "Series & Calendar Generation",
    group: "recursive_cte",
    groupLabel: "H. Recursive CTEs",
    track: "advanced",
    order: 31,
    summary: "Portable integer and calendar generation across MySQL 8 and PostgreSQL 16.",
    prerequisites: ["cte_multi_step"],
  },

  // Group I: Reshaping & JSON
  {
    id: "pivoting_unpivoting",
    name: "Pivoting & Unpivoting",
    group: "reshaping_json",
    groupLabel: "I. Reshaping & JSON",
    track: "advanced",
    order: 32,
    summary: "Wide-to-long and long-to-wide transformations across both dialects.",
    prerequisites: ["conditional_aggregation", "set_operations"],
  },
  {
    id: "json_querying",
    name: "JSON Extraction & Aggregation",
    group: "reshaping_json",
    groupLabel: "I. Reshaping & JSON",
    track: "advanced",
    order: 33,
    summary: "Unnesting JSON arrays and aggregating nested attributes in MySQL 8 & PG 16.",
    prerequisites: ["cte_multi_step"],
  },

  // Group J: Optimization
  {
    id: "explain_index_sargability",
    name: "EXPLAIN & Sargable Queries",
    group: "optimization",
    groupLabel: "J. Query Optimization",
    track: "advanced",
    order: 34,
    summary: "Writing index-friendly predicates and interpreting execution plans.",
    prerequisites: ["date_range_boundaries", "cte_multi_step"],
  },
] as const;

export const SKILL_MAP: Record<SkillId, SkillDefinition> = Object.fromEntries(
  SKILLS.map((s) => [s.id, s])
) as Record<SkillId, SkillDefinition>;
