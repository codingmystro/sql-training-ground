export interface GuardrailResult {
  ok: boolean;
  cleanedSql?: string;
  error?: string;
}

/**
 * Strips SQL comments and string literals only for lexical inspection
 * (never alters the actual query executed by the engine).
 */
function stripCommentsAndStrings(sql: string): string {
  let out = "";
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i]!;
    const next = sql[i + 1];

    // Line comment --
    if (ch === "-" && next === "-") {
      i += 2;
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
      continue;
    }

    // MySQL # comment
    if (ch === "#") {
      i++;
      while (i < n && sql[i] !== "\n") i++;
      out += " ";
      continue;
    }

    // Block comment /* ... */
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < n && !(sql[i] === "*" && sql[i + 1] === "/")) i++;
      i += 2;
      out += " ";
      continue;
    }

    // Single-quoted string literal
    if (ch === "'") {
      i++;
      while (i < n) {
        if (sql[i] === "\\" && i + 1 < n) {
          i += 2;
          continue;
        }
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i++;
          break;
        }
        i++;
      }
      out += "''";
      continue;
    }

    // Double-quoted identifier / string
    if (ch === '"') {
      i++;
      while (i < n) {
        if (sql[i] === '"' && sql[i + 1] === '"') {
          i += 2;
          continue;
        }
        if (sql[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      out += '""';
      continue;
    }

    // PostgreSQL dollar-quoted string $$...$$
    if (ch === "$" && next === "$") {
      i += 2;
      while (i < n && !(sql[i] === "$" && sql[i + 1] === "$")) i++;
      i += 2;
      out += "''";
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

const FORBIDDEN_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|GRANT|REVOKE|COPY|LOAD|CALL|EXEC|EXECUTE|SET|RESET|SHOW|USE|ATTACH|DETACH|PRAGMA|VACUUM)\b/i;

/**
 * Validates that a user query is a single read-only SELECT / WITH / VALUES statement.
 * Defense-in-depth alongside least-privilege DB runner_student roles.
 */
export function validateUserSql(rawSql: string, options: { allowDml?: boolean } = {}): GuardrailResult {
  const trimmed = rawSql.trim();
  if (!trimmed) {
    return { ok: false, error: "SQL query is empty." };
  }

  const stripped = stripCommentsAndStrings(trimmed).trim();
  if (!stripped) {
    return { ok: false, error: "SQL query contains only comments." };
  }

  // Strip trailing semicolons, then disallow internal semicolons (multi-statement injection)
  const withoutTrailingSemi = stripped.replace(/;+\s*$/, "");
  if (withoutTrailingSemi.includes(";")) {
    return {
      ok: false,
      error: "Multiple SQL statements are not allowed. Submit a single SELECT / WITH query.",
    };
  }

  if (!options.allowDml) {
    const firstWordMatch = /^\(*\s*([A-Za-z]+)/.exec(withoutTrailingSemi);
    const firstWord = firstWordMatch?.[1]?.toUpperCase();
    if (!firstWord || !["SELECT", "WITH", "VALUES", "TABLE"].includes(firstWord)) {
      return {
        ok: false,
        error: `Only read-only SELECT / WITH queries are allowed (found "${firstWord ?? "unknown"}").`,
      };
    }

    const forbidden = FORBIDDEN_KEYWORDS.exec(withoutTrailingSemi);
    if (forbidden) {
      return {
        ok: false,
        error: `Keyword "${forbidden[1]?.toUpperCase()}" is not permitted in read-only SQL problems.`,
      };
    }
  }

  // Remove a single trailing semicolon cleanly for driver compatibility
  const cleanedSql = trimmed.replace(/;+\s*$/, "");
  return { ok: true, cleanedSql };
}
