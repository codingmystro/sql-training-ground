/**
 * Neatness checks for an accepted query ("Faster and Cleaner SQL", v1.3.0).
 *
 * Pure: no I/O. Works on a small tokenizer, not a full SQL parser, so every rule
 * is a pattern that is either clearly there or not. To avoid nagging about patterns
 * a problem genuinely needs, a rule only fires when the learner's query triggers it
 * and the reference solution for the same dialect does not.
 */

export type StyleRuleId =
  | "function_on_filtered_column"
  | "having_without_aggregate"
  | "case_for_null_default"
  | "comma_join"
  | "order_by_in_subquery"
  | "pass_through_subquery"
  | "repeated_expression"
  | "distinct_over_join"
  | "much_longer_than_reference";

export const STYLE_RULE_IDS: readonly StyleRuleId[] = [
  "function_on_filtered_column",
  "having_without_aggregate",
  "case_for_null_default",
  "comma_join",
  "order_by_in_subquery",
  "pass_through_subquery",
  "repeated_expression",
  "distinct_over_join",
  "much_longer_than_reference",
];

export interface StyleNote {
  rule: StyleRuleId;
  title: string;
  detail: string;
}

export interface StyleReport {
  verdict: "neat" | "could_be_neater";
  notes: StyleNote[];
  userTokens: number;
  referenceTokens: number;
}

export const MAX_STYLE_NOTES = 3;
/** Flag length only when the learner's query is this many times the reference... */
export const LENGTH_RATIO_LIMIT = 2;
/** ...and at least this many tokens longer, so short queries are not nagged. */
export const LENGTH_MIN_EXTRA_TOKENS = 20;

// ---------------------------------------------------------------------------
// Tokenizer
// ---------------------------------------------------------------------------

export type TokenKind = "word" | "ident" | "string" | "number" | "symbol";

export interface Token {
  kind: TokenKind;
  /** Upper-cased for words, raw text otherwise. */
  text: string;
  /** Parenthesis depth the token sits at (an opening "(" carries the outer depth). */
  depth: number;
}

export function tokenizeSql(sql: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let depth = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i]!;
    const next = sql[i + 1];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (ch === "-" && next === "-") {
      while (i < n && sql[i] !== "\n") i++;
      continue;
    }
    if (ch === "#") {
      // MySQL line comment
      while (i < n && sql[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      const end = sql.indexOf("*/", i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (ch === "'") {
      let j = i + 1;
      while (j < n) {
        if (sql[j] === "\\") {
          j += 2;
          continue;
        }
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      tokens.push({ kind: "string", text: sql.slice(i, j + 1), depth });
      i = j + 1;
      continue;
    }
    if (ch === '"' || ch === "`") {
      const end = sql.indexOf(ch, i + 1);
      const stop = end === -1 ? n : end;
      tokens.push({ kind: "ident", text: sql.slice(i + 1, stop).toLowerCase(), depth });
      i = stop + 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && next !== undefined && /[0-9]/.test(next))) {
      let j = i + 1;
      while (j < n && /[0-9.eE]/.test(sql[j]!)) j++;
      tokens.push({ kind: "number", text: sql.slice(i, j), depth });
      i = j;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(sql[j]!)) j++;
      tokens.push({ kind: "word", text: sql.slice(i, j).toUpperCase(), depth });
      i = j;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "symbol", text: "(", depth });
      depth++;
      i++;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      tokens.push({ kind: "symbol", text: ")", depth });
      i++;
      continue;
    }
    const two = sql.slice(i, i + 2);
    if (["::", "<=", ">=", "<>", "!=", "||", "->"].includes(two)) {
      if (two === "->" && sql[i + 2] === ">") {
        tokens.push({ kind: "symbol", text: "->>", depth });
        i += 3;
        continue;
      }
      tokens.push({ kind: "symbol", text: two, depth });
      i += 2;
      continue;
    }
    if (ch === ";") {
      i++;
      continue;
    }
    tokens.push({ kind: "symbol", text: ch, depth });
    i++;
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const AGGREGATES = new Set([
  "COUNT",
  "SUM",
  "AVG",
  "MIN",
  "MAX",
  "GROUP_CONCAT",
  "STRING_AGG",
  "ARRAY_AGG",
  "BOOL_AND",
  "BOOL_OR",
  "EVERY",
  "STDDEV",
  "STDDEV_POP",
  "STDDEV_SAMP",
  "VARIANCE",
  "VAR_POP",
  "VAR_SAMP",
  "JSON_AGG",
  "JSON_ARRAYAGG",
  "JSON_OBJECTAGG",
  "PERCENTILE_CONT",
  "PERCENTILE_DISC",
  "BIT_AND",
  "BIT_OR",
]);

/** Functions that hide a column from a plain B-Tree index when wrapped around it. */
const COLUMN_WRAPPERS = new Set([
  "YEAR",
  "MONTH",
  "DAY",
  "QUARTER",
  "WEEK",
  "HOUR",
  "DATE",
  "EXTRACT",
  "DATE_PART",
  "DATE_TRUNC",
  "DATE_FORMAT",
  "TO_CHAR",
  "LOWER",
  "UPPER",
  "TRIM",
  "LTRIM",
  "RTRIM",
  "SUBSTR",
  "SUBSTRING",
  "LEFT",
  "RIGHT",
  "CAST",
  "COALESCE",
  "IFNULL",
  "ABS",
  "ROUND",
  "CONCAT",
]);

/** Keywords that end a clause at the same depth. */
const CLAUSE_STARTERS = new Set([
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP",
  "HAVING",
  "ORDER",
  "LIMIT",
  "OFFSET",
  "FETCH",
  "UNION",
  "INTERSECT",
  "EXCEPT",
  "WINDOW",
  "QUALIFY",
  "RETURNING",
]);

const JOIN_WORDS = new Set(["JOIN"]);

/** Index of the ")" matching the "(" at `open`, or tokens.length when unbalanced. */
function matchParen(tokens: Token[], open: number): number {
  const d = tokens[open]!.depth;
  for (let j = open + 1; j < tokens.length; j++) {
    const t = tokens[j]!;
    if (t.text === ")" && t.kind === "symbol" && t.depth === d) return j;
  }
  return tokens.length;
}

/** Range [start, end) of the clause that starts right after token `kw`, at the same depth. */
function clauseRange(tokens: Token[], kw: number): [number, number] {
  const d = tokens[kw]!.depth;
  let j = kw + 1;
  // "GROUP BY" / "ORDER BY": skip the BY
  if (tokens[j]?.text === "BY") j++;
  const start = j;
  for (; j < tokens.length; j++) {
    const t = tokens[j]!;
    if (t.depth < d) break;
    if (t.depth === d && t.kind === "symbol" && t.text === ")") break;
    if (t.depth === d && t.kind === "word" && CLAUSE_STARTERS.has(t.text)) break;
  }
  return [start, j];
}

/**
 * For each "(" token: is it the start of a subquery (its first token is SELECT/WITH)?
 * Returns the set of "(" indexes that open a subquery.
 */
function subqueryParens(tokens: Token[]): Set<number> {
  const out = new Set<number>();
  tokens.forEach((t, idx) => {
    if (t.kind === "symbol" && t.text === "(") {
      const first = tokens[idx + 1];
      if (first && first.kind === "word" && (first.text === "SELECT" || first.text === "WITH")) {
        out.add(idx);
      }
    }
  });
  return out;
}

/** Innermost "(" that contains token i (or -1 when at top level). */
function enclosingParen(tokens: Token[], i: number): number {
  const d = tokens[i]!.depth;
  if (d === 0) return -1;
  for (let j = i - 1; j >= 0; j--) {
    const t = tokens[j]!;
    if (t.kind === "symbol" && t.text === "(" && t.depth === d - 1) return j;
  }
  return -1;
}

/** Innermost subquery "(" that contains token i, or -1 for the top-level query. */
function innermostSubquery(tokens: Token[], i: number, subs: Set<number>): number {
  let p = enclosingParen(tokens, i);
  while (p !== -1) {
    if (subs.has(p)) return p;
    p = enclosingParen(tokens, p);
  }
  return -1;
}

function isColumnRef(tokens: Token[], i: number): boolean {
  const t = tokens[i];
  if (!t) return false;
  if (t.kind === "ident") return true;
  if (t.kind !== "word") return false;
  // Not a function call and not a keyword we know of.
  if (tokens[i + 1]?.text === "(") return false;
  return !RESERVED.has(t.text);
}

const RESERVED = new Set([
  "SELECT",
  "FROM",
  "WHERE",
  "AND",
  "OR",
  "NOT",
  "NULL",
  "IS",
  "IN",
  "AS",
  "ON",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "TRUE",
  "FALSE",
  "INTERVAL",
  "DATE",
  "TIMESTAMP",
  "YEAR",
  "MONTH",
  "DAY",
  "QUARTER",
  "WEEK",
  "HOUR",
  "MINUTE",
  "SECOND",
  "EPOCH",
  "DOW",
  "BETWEEN",
  "LIKE",
  "DISTINCT",
  "CURRENT_DATE",
  "CURRENT_TIMESTAMP",
  "INT",
  "INTEGER",
  "TEXT",
  "CHAR",
  "VARCHAR",
  "DECIMAL",
  "NUMERIC",
  "SIGNED",
  "UNSIGNED",
  "BOTH",
  "LEADING",
  "TRAILING",
  "FOR",
]);

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

type Detector = (tokens: Token[]) => boolean;

/** A wrapper function applied directly to a bare column inside WHERE or JOIN ... ON. */
const detectFunctionOnFilteredColumn: Detector = (tokens) => {
  const ranges: Array<[number, number]> = [];
  tokens.forEach((t, i) => {
    if (t.kind === "word" && (t.text === "WHERE" || t.text === "ON")) {
      ranges.push(clauseRange(tokens, i));
    }
  });
  const subs = subqueryParens(tokens);
  for (const [start, end] of ranges) {
    const home = innermostSubquery(tokens, start - 1, subs);
    for (let i = start; i < end; i++) {
      const t = tokens[i]!;
      if (t.kind !== "word" || !COLUMN_WRAPPERS.has(t.text)) continue;
      // A subquery inside the WHERE has its own SELECT list; that is not filtering.
      if (innermostSubquery(tokens, i, subs) !== home) continue;
      if (tokens[i + 1]?.text !== "(") continue;
      const close = matchParen(tokens, i + 1);
      // Look for a column reference as the wrapped value: f(col), f(t.col),
      // EXTRACT(YEAR FROM col), CAST(col AS ...), DATE_FORMAT(col, '...').
      let j = i + 2;
      if (t.text === "EXTRACT") {
        while (j < close && tokens[j]!.text !== "FROM") j++;
        j++;
      }
      if (j >= close) continue;
      if (!isColumnRef(tokens, j)) continue;
      let k = j + 1;
      if (tokens[k]?.text === "." && isColumnRef(tokens, k + 1)) k += 2;
      const after = tokens[k];
      if (!after) continue;
      if (k === close || after.text === "," || after.text === "AS") return true;
    }
  }
  return false;
};

function selectAliases(tokens: Token[]): Set<string> {
  const out = new Set<string>();
  tokens.forEach((t, i) => {
    if (t.kind === "word" && t.text === "AS") {
      const nxt = tokens[i + 1];
      if (nxt && (nxt.kind === "word" || nxt.kind === "ident")) out.add(nxt.text.toUpperCase());
    }
  });
  return out;
}

/** HAVING whose condition has no aggregate and no aggregate alias: belongs in WHERE. */
const detectHavingWithoutAggregate: Detector = (tokens) => {
  const aliases = selectAliases(tokens);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind !== "word" || t.text !== "HAVING") continue;
    const [start, end] = clauseRange(tokens, i);
    let hasAggregate = false;
    for (let j = start; j < end; j++) {
      const x = tokens[j]!;
      if (x.kind === "word" && AGGREGATES.has(x.text) && tokens[j + 1]?.text === "(") hasAggregate = true;
      if ((x.kind === "word" || x.kind === "ident") && aliases.has(x.text.toUpperCase())) hasAggregate = true;
      if (x.kind === "symbol" && x.text === "(" && tokens[j + 1]?.text === "SELECT") hasAggregate = true;
    }
    if (!hasAggregate && end > start) return true;
  }
  return false;
};

/** CASE WHEN x IS NULL THEN y ELSE x END (or the IS NOT NULL mirror): that is COALESCE. */
const detectCaseForNullDefault: Detector = (tokens) => {
  const textOf = (a: number, b: number) =>
    tokens
      .slice(a, b)
      .map((t) => t.text)
      .join(" ");
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i]!.text !== "CASE" || tokens[i + 1]?.text !== "WHEN") continue;
    // find IS [NOT] NULL THEN
    let j = i + 2;
    while (j < tokens.length && tokens[j]!.text !== "IS" && tokens[j]!.text !== "END") j++;
    if (tokens[j]?.text !== "IS") continue;
    const subject = textOf(i + 2, j);
    const negated = tokens[j + 1]?.text === "NOT";
    const nullIdx = negated ? j + 2 : j + 1;
    if (tokens[nullIdx]?.text !== "NULL" || tokens[nullIdx + 1]?.text !== "THEN") continue;
    let k = nullIdx + 2;
    const depth = tokens[i]!.depth;
    let elseIdx = -1;
    let endIdx = -1;
    let nestedCase = 0;
    for (; k < tokens.length; k++) {
      const t = tokens[k]!;
      if (t.depth !== depth) continue;
      if (t.text === "CASE") nestedCase++;
      if (t.text === "WHEN" && nestedCase === 0) break; // more than one branch: not a plain default
      if (t.text === "ELSE" && nestedCase === 0) elseIdx = k;
      if (t.text === "END") {
        if (nestedCase === 0) {
          endIdx = k;
          break;
        }
        nestedCase--;
      }
    }
    if (elseIdx === -1 || endIdx === -1) continue;
    const thenPart = textOf(nullIdx + 2, elseIdx);
    const elsePart = textOf(elseIdx + 1, endIdx);
    if (!negated && elsePart === subject) return true;
    if (negated && thenPart === subject) return true;
  }
  return false;
};

/** FROM a, b (old-style join written with a comma). */
const detectCommaJoin: Detector = (tokens) => {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.kind !== "word" || t.text !== "FROM") continue;
    // EXTRACT(x FROM y), TRIM(x FROM y), SUBSTRING(x FROM y) are not table lists.
    const outer = enclosingParen(tokens, i);
    if (outer !== -1 && tokens[outer + 1]?.text !== "SELECT" && tokens[outer + 1]?.text !== "WITH") continue;
    const [start, end] = clauseRange(tokens, i);
    for (let j = start; j < end; j++) {
      const x = tokens[j]!;
      if (x.depth === t.depth && x.kind === "symbol" && x.text === ",") {
        if (tokens[j + 1]?.text === "LATERAL" || tokens[j + 1]?.text === "UNNEST") continue;
        if (tokens[j + 1]?.text === "JSON_TABLE" || tokens[j + 1]?.text === "GENERATE_SERIES") continue;
        return true;
      }
    }
  }
  return false;
};

/** ORDER BY inside a subquery or CTE with no LIMIT/FETCH/OFFSET: the outer query discards it. */
const detectOrderByInSubquery: Detector = (tokens) => {
  const subs = subqueryParens(tokens);
  for (const open of subs) {
    const close = matchParen(tokens, open);
    const innerDepth = tokens[open]!.depth + 1;
    let hasOrder = false;
    let hasLimit = false;
    for (let j = open + 1; j < close; j++) {
      const t = tokens[j]!;
      if (t.depth !== innerDepth || t.kind !== "word") continue;
      if (t.text === "ORDER" && tokens[j + 1]?.text === "BY") hasOrder = true;
      if (t.text === "LIMIT" || t.text === "FETCH" || t.text === "OFFSET" || t.text === "TOP") hasLimit = true;
    }
    if (hasOrder && !hasLimit) return true;
  }
  return false;
};

/** SELECT * FROM (SELECT ...) alias with nothing else at that level. */
const detectPassThroughSubquery: Detector = (tokens) => {
  for (let i = 0; i + 3 < tokens.length; i++) {
    if (
      tokens[i]!.text !== "SELECT" ||
      tokens[i + 1]!.text !== "*" ||
      tokens[i + 2]!.text !== "FROM" ||
      tokens[i + 3]!.text !== "("
    ) {
      continue;
    }
    const open = i + 3;
    if (tokens[open + 1]?.text !== "SELECT" && tokens[open + 1]?.text !== "WITH") continue;
    const close = matchParen(tokens, open);
    const d = tokens[i]!.depth;
    let k = close + 1;
    if (tokens[k]?.text === "AS") k++;
    if (tokens[k] && (tokens[k]!.kind === "word" || tokens[k]!.kind === "ident") && !CLAUSE_STARTERS.has(tokens[k]!.text)) k++;
    const after = tokens[k];
    if (!after || after.depth < d || (after.kind === "symbol" && after.text === ")" && after.depth === d)) {
      return true;
    }
  }
  return false;
};

/** A CASE ... END block or an OVER (...) window written 3+ times. */
const detectRepeatedExpression: Detector = (tokens) => {
  const counts = new Map<string, number>();
  const bump = (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.text === "CASE" && t.kind === "word") {
      const d = t.depth;
      let nested = 0;
      for (let j = i + 1; j < tokens.length; j++) {
        const x = tokens[j]!;
        if (x.depth !== d) continue;
        if (x.text === "CASE") nested++;
        if (x.text === "END") {
          if (nested === 0) {
            bump(
              "case:" +
                tokens
                  .slice(i, j + 1)
                  .map((y) => y.text)
                  .join(" ")
            );
            break;
          }
          nested--;
        }
      }
    }
    if (t.text === "OVER" && tokens[i + 1]?.text === "(") {
      const close = matchParen(tokens, i + 1);
      if (close - (i + 1) > 3) {
        bump(
          "over:" +
            tokens
              .slice(i + 1, close + 1)
              .map((y) => y.text)
              .join(" ")
        );
      }
    }
  }
  for (const [key, c] of counts) {
    if (c >= 3) return true;
    // A long CASE copied twice is already worth naming.
    if (key.startsWith("case:") && c >= 2 && key.split(" ").length >= 12) return true;
  }
  return false;
};

/** SELECT DISTINCT in the same query block as a JOIN. */
const detectDistinctOverJoin: Detector = (tokens) => {
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]!;
    if (t.text !== "SELECT" || tokens[i + 1]?.text !== "DISTINCT") continue;
    const d = t.depth;
    // Scan the rest of this query block (same depth, until UNION/closing paren).
    for (let j = i + 2; j < tokens.length; j++) {
      const x = tokens[j]!;
      if (x.depth < d) break;
      if (x.depth === d && x.kind === "symbol" && x.text === ")") break;
      if (x.depth === d && (x.text === "UNION" || x.text === "INTERSECT" || x.text === "EXCEPT")) break;
      if (x.depth === d && x.kind === "word" && JOIN_WORDS.has(x.text)) return true;
    }
  }
  return false;
};

interface RuleSpec {
  id: Exclude<StyleRuleId, "much_longer_than_reference">;
  detect: Detector;
  title: string;
  detail: string;
}

/** Order = priority: speed-related first, then readability. */
const RULES: RuleSpec[] = [
  {
    id: "function_on_filtered_column",
    detect: detectFunctionOnFilteredColumn,
    title: "A function wraps a column in WHERE or JOIN",
    detail:
      "Something like YEAR(col) = 2025 makes the engine compute the function for every row, so it cannot jump straight to the matching rows with an index. Compare the bare column with a range instead, for example col >= '2025-01-01' AND col < '2026-01-01'.",
  },
  {
    id: "having_without_aggregate",
    detect: detectHavingWithoutAggregate,
    title: "HAVING filters something that is not a total",
    detail:
      "HAVING runs after grouping, so rows are grouped first and thrown away later. A condition on a plain column belongs in WHERE, which drops the rows before any grouping work.",
  },
  {
    id: "case_for_null_default",
    detect: detectCaseForNullDefault,
    title: "A CASE only replaces NULL",
    detail:
      "CASE WHEN x IS NULL THEN y ELSE x END says the same as COALESCE(x, y). COALESCE is shorter and reads as \"x, or y when x is missing\".",
  },
  {
    id: "comma_join",
    detect: detectCommaJoin,
    title: "Tables are joined with a comma",
    detail:
      "FROM a, b WHERE a.id = b.id works, but the join condition is mixed into the filters, and forgetting it silently multiplies rows. Writing JOIN ... ON keeps each join and its condition together.",
  },
  {
    id: "order_by_in_subquery",
    detect: detectOrderByInSubquery,
    title: "A subquery or CTE sorts its rows",
    detail:
      "Without LIMIT, the order inside a subquery or CTE is not kept by the outer query, so the sort is wasted work. Sort once, in the final SELECT.",
  },
  {
    id: "pass_through_subquery",
    detect: detectPassThroughSubquery,
    title: "An outer SELECT * adds nothing",
    detail:
      "SELECT * FROM (SELECT ...) t returns exactly what the inner query returns. Drop the outer layer and run the inner query directly.",
  },
  {
    id: "repeated_expression",
    detect: detectRepeatedExpression,
    title: "The same expression is written several times",
    detail:
      "When a long CASE or window is copied into several places, a fix in one copy is easy to miss in the others. Compute it once in a CTE (or name the window with WINDOW w AS (...)) and refer to it by name.",
  },
  {
    id: "distinct_over_join",
    detect: detectDistinctOverJoin,
    title: "DISTINCT sits on top of a JOIN",
    detail:
      "If the JOIN creates duplicate rows, DISTINCT hides them after the work is done, and it can also merge rows that should stay separate. Check whether joining fewer rows (or using EXISTS) avoids the duplicates in the first place.",
  },
];

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function detectStyleRules(sql: string): StyleRuleId[] {
  const tokens = tokenizeSql(sql);
  return RULES.filter((r) => r.detect(tokens)).map((r) => r.id);
}

export function countSqlTokens(sql: string): number {
  return tokenizeSql(sql).length;
}

/**
 * Builds the post-pass neatness report. A rule the reference also triggers is
 * ignored, so a pattern the problem needs is never flagged.
 */
export function reviewQueryStyle(params: { userSql: string; referenceSql: string }): StyleReport {
  const userTokens = tokenizeSql(params.userSql);
  const refTokens = tokenizeSql(params.referenceSql);

  const notes: StyleNote[] = [];
  for (const rule of RULES) {
    if (rule.detect(userTokens) && !rule.detect(refTokens)) {
      notes.push({ rule: rule.id, title: rule.title, detail: rule.detail });
    }
  }

  const u = userTokens.length;
  const r = refTokens.length;
  if (r > 0 && u > r * LENGTH_RATIO_LIMIT && u - r >= LENGTH_MIN_EXTRA_TOKENS) {
    notes.push({
      rule: "much_longer_than_reference",
      title: "Much longer than it needs to be",
      detail: `Your query has about ${u} pieces (words, names, symbols); the reference has about ${r}. Look for steps you can merge or a subquery you can drop.`,
    });
  }

  const shown = notes.slice(0, MAX_STYLE_NOTES);
  return {
    verdict: shown.length === 0 ? "neat" : "could_be_neater",
    notes: shown,
    userTokens: u,
    referenceTokens: r,
  };
}
