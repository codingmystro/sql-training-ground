import type { Dialect, PublicProblemDetail } from "./types";

const COMMON_SQL_KEYWORDS = [
  "SELECT", "FROM", "WHERE", "JOIN", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "CROSS JOIN",
  "ON", "GROUP BY", "HAVING", "ORDER BY", "ASC", "DESC", "LIMIT", "OFFSET", "DISTINCT",
  "WITH", "WITH RECURSIVE", "AS", "UNION", "UNION ALL", "INTERSECT", "EXCEPT",
  "CASE", "WHEN", "THEN", "ELSE", "END", "AND", "OR", "NOT", "IN", "NOT IN", "EXISTS", "NOT EXISTS",
  "IS NULL", "IS NOT NULL", "BETWEEN", "LIKE", "COALESCE", "NULLIF", "CAST",
  "COUNT", "SUM", "AVG", "MIN", "MAX",
  "OVER", "PARTITION BY", "ROW_NUMBER()", "RANK()", "DENSE_RANK()", "LAG()", "LEAD()",
  "FIRST_VALUE()", "LAST_VALUE()", "ROWS BETWEEN", "RANGE BETWEEN",
  "UNBOUNDED PRECEDING", "CURRENT ROW", "UNBOUNDED FOLLOWING",
];

const MYSQL_FUNCTIONS = [
  { label: "DATE_SUB", insertText: "DATE_SUB(${1:date}, INTERVAL ${2:1} DAY)", doc: "MySQL: Subtract interval from date" },
  { label: "DATE_ADD", insertText: "DATE_ADD(${1:date}, INTERVAL ${2:1} DAY)", doc: "MySQL: Add interval to date" },
  { label: "DATEDIFF", insertText: "DATEDIFF(${1:date1}, ${2:date2})", doc: "MySQL: Difference in days (date1 - date2)" },
  { label: "TIMESTAMPDIFF", insertText: "TIMESTAMPDIFF(SECOND, ${1:start_ts}, ${2:end_ts})", doc: "MySQL: Exact time difference in given unit" },
  { label: "IFNULL", insertText: "IFNULL(${1:expr}, ${2:fallback})", doc: "MySQL: Return fallback if expr is NULL" },
  { label: "GROUP_CONCAT", insertText: "GROUP_CONCAT(${1:col} ORDER BY ${2:col} SEPARATOR ',')", doc: "MySQL: Concatenate group strings" },
  { label: "ROUND", insertText: "ROUND(${1:expr}, ${2:2})", doc: "Round numeric value" },
];

const POSTGRES_FUNCTIONS = [
  { label: "FILTER (WHERE ...)", insertText: "FILTER (WHERE ${1:condition})", doc: "PostgreSQL: Filtered aggregate clause" },
  { label: "IS DISTINCT FROM", insertText: "IS DISTINCT FROM ${1:value}", doc: "PostgreSQL: NULL-safe inequality comparison" },
  { label: "STRING_AGG", insertText: "STRING_AGG(${1:col}, ',' ORDER BY ${2:col})", doc: "PostgreSQL: Concatenate group strings" },
  { label: "EXTRACT", insertText: "EXTRACT(EPOCH FROM (${1:end_ts} - ${2:start_ts}))", doc: "PostgreSQL: Extract field/epoch from interval" },
  { label: "INTERVAL", insertText: "INTERVAL '${1:6 days}'", doc: "PostgreSQL: Quoted time interval literal" },
  { label: "GENERATE_SERIES", insertText: "GENERATE_SERIES(${1:start}, ${2:stop}, ${3:step})", doc: "PostgreSQL: Set-returning series generator" },
  { label: "NULLS LAST", insertText: "NULLS LAST", doc: "PostgreSQL: Explicit NULL sort placement" },
  { label: "ROUND", insertText: "ROUND((${1:expr})::numeric, ${2:2})", doc: "PostgreSQL: Round numeric value" },
];

/** Extracts table -> alias mappings from SQL (e.g. `FROM customers c`, `JOIN orders AS o`) */
function extractAliases(sql: string, tableNames: Set<string>): Map<string, string> {
  const aliasToTable = new Map<string, string>();
  const re = /\b(?:FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)(?:\s+(?:AS\s+)?([a-zA-Z_][a-zA-Z0-9_]*))?/gi;
  const reserved = new Set([
    "ON", "WHERE", "GROUP", "ORDER", "HAVING", "LIMIT", "LEFT", "RIGHT", "INNER",
    "OUTER", "CROSS", "JOIN", "UNION", "SET", "VALUES", "SELECT",
  ]);
  let m: RegExpExecArray | null;
  while ((m = re.exec(sql)) !== null) {
    const tbl = m[1]?.toLowerCase();
    const alias = m[2];
    if (tbl && tableNames.has(tbl)) {
      aliasToTable.set(tbl, tbl);
      if (alias && !reserved.has(alias.toUpperCase())) {
        aliasToTable.set(alias.toLowerCase(), tbl);
      }
    }
  }
  return aliasToTable;
}

export interface SchemaCompletionContext {
  schema: PublicProblemDetail["schemaMetadata"];
  dialect: Dialect;
}

/**
 * Registers a dynamic schema-aware SQL CompletionItemProvider on Monaco.
 * Returns a disposable that should be disposed when unmounting or switching context.
 */
export function registerSqlSchemaCompletion(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  monaco: any,
  getContext: () => SchemaCompletionContext
): { dispose: () => void } {
  return monaco.languages.registerCompletionItemProvider("sql", {
    triggerCharacters: [".", " "],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    provideCompletionItems(model: any, position: any) {
      const { schema, dialect } = getContext();
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };

      const linePrefix: string = model.getValueInRange({
        startLineNumber: position.lineNumber,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      });

      const tableByLower = new Map(schema.tables.map((t) => [t.name.toLowerCase(), t]));
      const fullSql: string = model.getValue();
      const aliasMap = extractAliases(fullSql, new Set(tableByLower.keys()));

      // Check if user just typed `alias.` or `table.`
      const dotMatch = /([a-zA-Z_][a-zA-Z0-9_]*)\.\s*[a-zA-Z0-9_]*$/.exec(linePrefix);
      if (dotMatch) {
        const prefix = dotMatch[1]!.toLowerCase();
        const resolvedTableName = aliasMap.get(prefix) ?? (tableByLower.has(prefix) ? prefix : undefined);
        const table = resolvedTableName ? tableByLower.get(resolvedTableName) : undefined;
        if (table) {
          return {
            suggestions: table.columns.map((col) => ({
              label: col.name,
              kind: monaco.languages.CompletionItemKind.Field,
              detail: `${table.name}.${col.name} · ${col.type}${col.isPrimaryKey ? " (PK)" : ""}${col.nullable ? " NULL" : " NOT NULL"}`,
              documentation: col.description ?? undefined,
              insertText: col.name,
              range,
            })),
          };
        }
      }

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const suggestions: any[] = [];

      // 1. Tables
      for (const table of schema.tables) {
        suggestions.push({
          label: table.name,
          kind: monaco.languages.CompletionItemKind.Struct,
          detail: `Table (${table.columns.length} cols)`,
          documentation: table.columns.map((c) => `${c.name}: ${c.type}`).join(", "),
          insertText: table.name,
          sortText: `0_${table.name}`,
          range,
        });

        // 2. Columns (globally discoverable)
        for (const col of table.columns) {
          suggestions.push({
            label: col.name,
            kind: monaco.languages.CompletionItemKind.Field,
            detail: `${table.name}.${col.name} (${col.type})`,
            insertText: col.name,
            sortText: `1_${col.name}`,
            range,
          });
        }
      }

      // 3. Dialect-specific functions
      const dialectFns = dialect === "mysql" ? MYSQL_FUNCTIONS : POSTGRES_FUNCTIONS;
      for (const fn of dialectFns) {
        suggestions.push({
          label: fn.label,
          kind: monaco.languages.CompletionItemKind.Function,
          detail: `${dialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"} function`,
          documentation: fn.doc,
          insertText: fn.insertText,
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          sortText: `2_${fn.label}`,
          range,
        });
      }

      // 4. Common SQL keywords
      for (const kw of COMMON_SQL_KEYWORDS) {
        suggestions.push({
          label: kw,
          kind: monaco.languages.CompletionItemKind.Keyword,
          insertText: kw,
          sortText: `3_${kw}`,
          range,
        });
      }

      return { suggestions };
    },
  });
}
