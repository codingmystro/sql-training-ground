import { detectStyleRules, type Dialect, type ProblemDefinition } from "@stg/shared";
import { validateUserSql } from "./guardrail.js";
import type { SandboxRunner } from "./types.js";

export interface ExplainPlanNode {
  id: string;
  depth: number;
  operation: string;
  relation?: string;
  indexName?: string;
  accessType?: string;
  estimatedRows?: number;
  actualRows?: number;
  totalCost?: number;
  actualTimeMs?: number;
  filter?: string;
  warnings: string[];
}

export interface ExplainInsight {
  severity: "good" | "info" | "warn";
  title: string;
  detail: string;
}

export type ExplainVerdict = "good" | "watch" | "slow";

export interface ExplainResponse {
  ok: boolean;
  dialect: Dialect;
  analyze: boolean;
  execTimeMs: number;
  verdict?: ExplainVerdict;
  summary?: string;
  nodes: ExplainPlanNode[];
  insights: ExplainInsight[];
  rawJson?: unknown;
  rawText?: string;
  errorMessage?: string;
}

export async function runExplainPlan(params: {
  problem: ProblemDefinition;
  dialect: Dialect;
  sql: string;
  analyze: boolean;
  customSeed?: string;
  runner: SandboxRunner;
}): Promise<ExplainResponse> {
  const { problem, dialect, sql, analyze, customSeed, runner } = params;
  const guard = validateUserSql(sql, { allowDml: problem.gradingRules.allowDml });
  if (!guard.ok || !guard.cleanedSql) {
    return {
      ok: false,
      dialect,
      analyze,
      execTimeMs: 0,
      nodes: [],
      insights: [],
      errorMessage: guard.error || "Invalid SQL query.",
    };
  }

  const ddl = dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres;
  const firstPublic = problem.testCases.find((tc) => tc.visibility === "public") ?? problem.testCases[0];
  const seed =
    customSeed !== undefined
      ? customSeed
      : dialect === "mysql"
        ? (firstPublic?.seedMysql ?? "")
        : (firstPublic?.seedPostgres ?? "");

  if (dialect === "postgres") {
    const explainSql = analyze
      ? `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${guard.cleanedSql}`
      : `EXPLAIN (FORMAT JSON) ${guard.cleanedSql}`;

    const res = await runner.runInSandbox({
      ddl,
      seed,
      queries: [{ id: "explain", sql: explainSql }],
    });

    if (!res.setupOk) {
      return {
        ok: false,
        dialect,
        analyze,
        execTimeMs: 0,
        nodes: [],
        insights: [],
        errorMessage: `Sandbox setup error: ${res.setupError}`,
      };
    }

    const out = res.outcomes.explain;
    if (!out?.ok || !out.table) {
      return {
        ok: false,
        dialect,
        analyze,
        execTimeMs: out?.execTimeMs ?? 0,
        nodes: [],
        insights: [],
        errorMessage: out?.errorMessage ?? "EXPLAIN failed.",
      };
    }

    const rawCell = out.table.rows[0]?.[0];
    let rawJson: unknown = rawCell;
    if (typeof rawCell === "string") {
      try {
        rawJson = JSON.parse(rawCell);
      } catch {
        rawJson = rawCell;
      }
    }

    const { nodes, insights } = parsePostgresPlan(rawJson);
    const { verdict, summary } = summarizeExplainPlan({
      dialect,
      nodes,
      insights,
      sql: guard.cleanedSql,
    });
    return {
      ok: true,
      dialect,
      analyze,
      execTimeMs: out.execTimeMs,
      verdict,
      summary,
      nodes,
      insights,
      rawJson,
    };
  }

  // MySQL 8.0: run EXPLAIN FORMAT=JSON (+ optional EXPLAIN ANALYZE tree text)
  const queries = [
    { id: "json", sql: `EXPLAIN FORMAT=JSON ${guard.cleanedSql}` },
    ...(analyze ? [{ id: "analyze", sql: `EXPLAIN ANALYZE ${guard.cleanedSql}` }] : []),
  ];

  const res = await runner.runInSandbox({ ddl, seed, queries });
  if (!res.setupOk) {
    return {
      ok: false,
      dialect,
      analyze,
      execTimeMs: 0,
      nodes: [],
      insights: [],
      errorMessage: `Sandbox setup error: ${res.setupError}`,
    };
  }

  const jsonOut = res.outcomes.json;
  if (!jsonOut?.ok || !jsonOut.table) {
    return {
      ok: false,
      dialect,
      analyze,
      execTimeMs: jsonOut?.execTimeMs ?? 0,
      nodes: [],
      insights: [],
      errorMessage: jsonOut?.errorMessage ?? "MySQL EXPLAIN failed.",
    };
  }

  const rawCell = jsonOut.table.rows[0]?.[0];
  let rawJson: unknown = rawCell;
  if (typeof rawCell === "string") {
    try {
      rawJson = JSON.parse(rawCell);
    } catch {
      rawJson = rawCell;
    }
  }

  const analyzeOut = res.outcomes.analyze;
  const rawText =
    analyzeOut?.ok && analyzeOut.table
      ? analyzeOut.table.rows.map((r) => String(r[0] ?? "")).join("\n")
      : undefined;

  const { nodes, insights } = parseMysqlPlan(rawJson);
  const { verdict, summary } = summarizeExplainPlan({
    dialect,
    nodes,
    insights,
    rawText,
    sql: guard.cleanedSql,
  });
  return {
    ok: true,
    dialect,
    analyze,
    execTimeMs: analyzeOut?.execTimeMs ?? jsonOut.execTimeMs,
    verdict,
    summary,
    nodes,
    insights,
    rawJson,
    rawText,
  };
}

export function summarizeExplainPlan(params: {
  dialect: Dialect;
  nodes: ExplainPlanNode[];
  insights: ExplainInsight[];
  rawText?: string;
  sql: string;
}): { verdict: ExplainVerdict; summary: string } {
  const { dialect, nodes, rawText = "", sql } = params;
  const engine = dialect === "mysql" ? "MySQL 8" : "PostgreSQL 16";
  const lowerText = rawText.toLowerCase();

  const hasHashAntiJoin =
    lowerText.includes("hash antijoin") ||
    nodes.some((n) => n.operation.toLowerCase().includes("anti"));
  const hasHashJoin =
    lowerText.includes("hash join") ||
    nodes.some((n) => n.operation.toLowerCase().includes("hash join"));
  const hasIndexAccess = nodes.some(
    (n) => Boolean(n.indexName) || n.operation.toLowerCase().includes("index")
  );
  const hasDiskSort = nodes.some((n) =>
    n.warnings.some((w) => w.toLowerCase().includes("disk"))
  );
  // Same detector as the post-pass neatness notes, so both screens agree (it also sees
  // EXTRACT(... FROM col), CAST(col AS DATE) and functions in JOIN ... ON).
  const hasNonSargableFunc = detectStyleRules(sql).includes("function_on_filtered_column");
  const maxRows = Math.max(
    0,
    ...nodes.map((n) => Math.max(n.actualRows ?? 0, n.estimatedRows ?? 0))
  );
  const isTinySample = maxRows <= 50;

  if (hasDiskSort) {
    return {
      verdict: "slow",
      summary: `${engine} spilled a sort to disk. Add an index matching your ORDER BY / GROUP BY columns or filter rows earlier.`,
    };
  }

  if (hasNonSargableFunc) {
    return {
      verdict: "watch",
      summary: `Watch out: wrapping a column in a function inside WHERE (like YEAR(col) or LOWER(col)) prevents ${engine} from using a B-Tree index on large tables. Prefer range comparisons (e.g. col >= '2025-01-01' AND col < '2025-02-01').`,
    };
  }

  if (hasHashAntiJoin) {
    return {
      verdict: "good",
      summary: `Great plan! ${engine} optimized your query into a Hash Anti-Join (single linear pass per table, O(N + M)).${isTinySample ? " Table scans on tiny sample tables (<50 rows) are completely normal." : ""}`,
    };
  }

  if (hasIndexAccess) {
    return {
      verdict: "good",
      summary: `Great plan! ${engine} used an index lookup instead of scanning every row — this scales cleanly to millions of rows.`,
    };
  }

  if (hasHashJoin) {
    return {
      verdict: "good",
      summary: `Good plan! ${engine} executed your join using a Hash Join (O(N + M)) instead of slow nested loops.${isTinySample ? " Direct table scans on tiny sample tables (<50 rows) are normal." : ""}`,
    };
  }

  if (isTinySample) {
    return {
      verdict: "good",
      summary: `Clean & fast plan on this small sample dataset (${maxRows || "few"} rows). Note: seeing "Table scan" / "Seq Scan" on tiny tables (<50 rows) is completely normal — ${engine} skips indexes when reading the whole table is faster.`,
    };
  }

  return {
    verdict: "watch",
    summary: `${engine} scanned full tables without using an index. On production tables, ensure join keys and WHERE filters match indexed columns.`,
  };
}

export function parsePostgresPlan(raw: unknown): {
  nodes: ExplainPlanNode[];
  insights: ExplainInsight[];
} {
  const nodes: ExplainPlanNode[] = [];
  const insights: ExplainInsight[] = [];
  let seqId = 0;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rootArr = Array.isArray(raw) ? (raw as any[]) : [];
  const topPlan = rootArr[0]?.Plan;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function walk(node: any, depth: number) {
    if (!node || typeof node !== "object") return;
    const op = String(node["Node Type"] ?? "Plan");
    const relation = node["Relation Name"] ? String(node["Relation Name"]) : undefined;
    const indexName = node["Index Name"] ? String(node["Index Name"]) : undefined;
    const filter = node["Filter"]
      ? String(node["Filter"])
      : node["Index Cond"]
        ? String(node["Index Cond"])
        : undefined;
    const warnings: string[] = [];

    if (op === "Seq Scan" && filter) {
      warnings.push("Full sequential scan with filter predicate");
    }
    if (op === "Sort" && String(node["Sort Space Type"] ?? "").toLowerCase() === "disk") {
      warnings.push("External disk sort");
    }

    nodes.push({
      id: `pg_${seqId++}`,
      depth,
      operation: op,
      relation,
      indexName,
      estimatedRows: typeof node["Plan Rows"] === "number" ? node["Plan Rows"] : undefined,
      actualRows: typeof node["Actual Rows"] === "number" ? node["Actual Rows"] : undefined,
      totalCost: typeof node["Total Cost"] === "number" ? node["Total Cost"] : undefined,
      actualTimeMs:
        typeof node["Actual Total Time"] === "number"
          ? Number(node["Actual Total Time"].toFixed(3))
          : undefined,
      filter,
      warnings,
    });

    if (Array.isArray(node.Plans)) {
      for (const child of node.Plans) {
        walk(child, depth + 1);
      }
    }
  }

  if (topPlan) walk(topPlan, 0);

  const hasIndexScan = nodes.some((n) => n.operation.includes("Index"));
  const seqScansWithFilter = nodes.filter((n) => n.operation === "Seq Scan" && n.filter);

  if (hasIndexScan) {
    insights.push({
      severity: "good",
      title: "Index Access Used",
      detail: `PostgreSQL used index scan (${nodes.find((n) => n.indexName)?.indexName ?? "index"}) cleanly.`,
    });
  }
  if (seqScansWithFilter.length > 0) {
    insights.push({
      severity: "warn",
      title: "Sequential Scan With Filter",
      detail: `Seq Scan on ${seqScansWithFilter.map((n) => n.relation).filter(Boolean).join(", ")}. On large tables, ensure predicates on indexed columns are sargable (avoid wrapping columns in functions). Note: on tiny test tables (<100 rows), PostgreSQL may intentionally prefer Seq Scan.`,
    });
  }
  if (insights.length === 0 && nodes.length > 0) {
    insights.push({
      severity: "info",
      title: "Plan Generated Successfully",
      detail: `Execution plan contains ${nodes.length} operator node(s).`,
    });
  }

  return { nodes, insights };
}

export function parseMysqlPlan(raw: unknown): {
  nodes: ExplainPlanNode[];
  insights: ExplainInsight[];
} {
  const nodes: ExplainPlanNode[] = [];
  const insights: ExplainInsight[] = [];
  let seqId = 0;
  let hasFilesort = false;
  let hasTemporary = false;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function walk(obj: any, depth: number) {
    if (!obj || typeof obj !== "object") return;

    if (obj.table && typeof obj.table === "object") {
      const t = obj.table;
      const accessType = t.access_type ? String(t.access_type) : undefined;
      const key = t.key ? String(t.key) : undefined;
      const warnings: string[] = [];
      if (accessType === "ALL") warnings.push("Full table scan (access_type = ALL)");
      if (t.using_filesort) {
        hasFilesort = true;
        warnings.push("Using filesort");
      }
      if (t.using_temporary_table) {
        hasTemporary = true;
        warnings.push("Using temporary table");
      }

      nodes.push({
        id: `my_${seqId++}`,
        depth,
        operation: key ? `Index ${accessType ?? "lookup"}` : `Table Scan (${accessType ?? "ALL"})`,
        relation: t.table_name ? String(t.table_name) : undefined,
        indexName: key,
        accessType,
        estimatedRows: typeof t.rows_examined_per_scan === "number" ? t.rows_examined_per_scan : undefined,
        totalCost:
          t.cost_info?.eval_cost !== undefined
            ? Number(Number(t.cost_info.read_cost ?? 0) + Number(t.cost_info.eval_cost ?? 0))
            : undefined,
        filter: t.attached_condition ? String(t.attached_condition) : undefined,
        warnings,
      });
    }

    if (obj.ordering_operation) {
      if (obj.ordering_operation.using_filesort) hasFilesort = true;
      if (obj.ordering_operation.using_temporary_table) hasTemporary = true;
      nodes.push({
        id: `my_${seqId++}`,
        depth,
        operation: obj.ordering_operation.using_filesort ? "Sort (Filesort)" : "Ordered Read",
        warnings: obj.ordering_operation.using_filesort ? ["Using filesort"] : [],
      });
      walk(obj.ordering_operation, depth + 1);
      return;
    }

    if (obj.grouping_operation) {
      if (obj.grouping_operation.using_temporary_table) hasTemporary = true;
      nodes.push({
        id: `my_${seqId++}`,
        depth,
        operation: obj.grouping_operation.using_temporary_table ? "Group (Temp Table)" : "Group Operation",
        warnings: obj.grouping_operation.using_temporary_table ? ["Using temporary table"] : [],
      });
      walk(obj.grouping_operation, depth + 1);
      return;
    }

    for (const [k, v] of Object.entries(obj)) {
      if (k === "table" || k === "cost_info" || k === "used_columns") continue;
      if (Array.isArray(v)) {
        for (const item of v) walk(item, depth + 1);
      } else if (v && typeof v === "object") {
        walk(v, depth + 1);
      }
    }
  }

  walk(raw, 0);

  const indexNodes = nodes.filter((n) => Boolean(n.indexName));
  const fullScans = nodes.filter((n) => n.accessType === "ALL");

  if (indexNodes.length > 0) {
    insights.push({
      severity: "good",
      title: "Index Utilized",
      detail: `MySQL 8 used index ${indexNodes.map((n) => n.indexName).join(", ")} (${indexNodes.map((n) => n.accessType).join(", ")}).`,
    });
  }
  if (fullScans.length > 0) {
    insights.push({
      severity: "warn",
      title: "Full Table Scan Detected (access_type = ALL)",
      detail: `Full scan on ${fullScans.map((n) => n.relation).filter(Boolean).join(", ")}. Keep indexed columns bare (sargable) in WHERE predicates for range/ref index scans.`,
    });
  }
  if (hasFilesort || hasTemporary) {
    insights.push({
      severity: "info",
      title: "Extra Sort / Temporary Materialization",
      detail: `${[hasFilesort ? "Filesort" : "", hasTemporary ? "Temporary table" : ""].filter(Boolean).join(" & ")} used during execution.`,
    });
  }

  return { nodes, insights };
}
