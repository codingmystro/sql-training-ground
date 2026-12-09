import { describe, expect, it } from "vitest";
import { detectStyleRules, reviewQueryStyle, tokenizeSql, MAX_STYLE_NOTES } from "./style.js";

const has = (sql: string, rule: string) => detectStyleRules(sql).includes(rule as never);

describe("tokenizeSql", () => {
  it("skips comments and keeps strings whole", () => {
    const t = tokenizeSql("SELECT 'a -- b', x -- note\n/* WHERE */ FROM t");
    expect(t.map((x) => x.text)).toEqual(["SELECT", "'a -- b'", ",", "X", "FROM", "T"]);
  });
  it("handles doubled quotes and tracks depth", () => {
    const t = tokenizeSql("SELECT ('it''s')");
    expect(t[2]).toMatchObject({ kind: "string", text: "'it''s'", depth: 1 });
    expect(t[3]).toMatchObject({ text: ")", depth: 0 });
  });
});

describe("function_on_filtered_column", () => {
  const rule = "function_on_filtered_column";
  it("flags YEAR(col) and EXTRACT(... FROM col) in WHERE", () => {
    expect(has("SELECT id FROM o WHERE YEAR(created_at) = 2025", rule)).toBe(true);
    expect(has("SELECT id FROM o WHERE EXTRACT(YEAR FROM o.created_at) = 2025", rule)).toBe(true);
    expect(has("SELECT id FROM o WHERE LOWER(TRIM(email)) = 'a'", rule)).toBe(true);
  });
  it("flags a function on a JOIN key", () => {
    expect(has("SELECT 1 FROM a JOIN b ON LOWER(a.code) = b.code", rule)).toBe(true);
  });
  it("does not flag a bare-column range or functions on literals", () => {
    expect(has("SELECT id FROM o WHERE created_at >= DATE '2025-01-01' AND created_at < '2025-04-01'", rule)).toBe(false);
    expect(has("SELECT id FROM o WHERE created_at >= DATE('2025-01-01')", rule)).toBe(false);
  });
  it("does not flag functions in SELECT or in a subquery's select list", () => {
    expect(has("SELECT YEAR(created_at) FROM o", rule)).toBe(false);
    expect(has("SELECT id FROM o WHERE amount > (SELECT AVG(ROUND(amount)) FROM o)", rule)).toBe(false);
  });
});

describe("having_without_aggregate", () => {
  const rule = "having_without_aggregate";
  it("flags HAVING on a plain column", () => {
    expect(has("SELECT region, COUNT(*) FROM l GROUP BY region HAVING region = 'North'", rule)).toBe(true);
  });
  it("does not flag aggregates or aggregate aliases", () => {
    expect(has("SELECT region FROM l GROUP BY region HAVING COUNT(*) > 5", rule)).toBe(false);
    expect(has("SELECT region, SUM(x) AS total FROM l GROUP BY region HAVING total > 5", rule)).toBe(false);
  });
});

describe("case_for_null_default", () => {
  const rule = "case_for_null_default";
  it("flags CASE that only fills NULL, both forms", () => {
    expect(has("SELECT CASE WHEN bonus IS NULL THEN 0 ELSE bonus END FROM e", rule)).toBe(true);
    expect(has("SELECT CASE WHEN e.bonus IS NOT NULL THEN e.bonus ELSE 0 END FROM e", rule)).toBe(true);
  });
  it("does not flag a CASE with more branches or a different ELSE", () => {
    expect(has("SELECT CASE WHEN b IS NULL THEN 0 WHEN b < 0 THEN 0 ELSE b END FROM e", rule)).toBe(false);
    expect(has("SELECT CASE WHEN b IS NULL THEN 'none' ELSE 'some' END FROM e", rule)).toBe(false);
  });
});

describe("comma_join", () => {
  const rule = "comma_join";
  it("flags FROM a, b", () => {
    expect(has("SELECT 1 FROM loans l, clients c WHERE l.cid = c.id", rule)).toBe(true);
  });
  it("does not flag select-list commas, EXTRACT(.. FROM ..) or JOIN", () => {
    expect(has("SELECT a, b FROM t JOIN u ON t.id = u.id", rule)).toBe(false);
    expect(has("SELECT EXTRACT(YEAR FROM d), x FROM t", rule)).toBe(false);
    expect(has("SELECT x FROM t WHERE y IN (1, 2)", rule)).toBe(false);
  });
});

describe("order_by_in_subquery", () => {
  const rule = "order_by_in_subquery";
  it("flags a sorted CTE without LIMIT", () => {
    expect(has("WITH s AS (SELECT a FROM t ORDER BY a) SELECT a FROM s", rule)).toBe(true);
  });
  it("does not flag LIMIT subqueries, window ORDER BY or aggregate ORDER BY", () => {
    expect(has("SELECT a FROM (SELECT a FROM t ORDER BY a LIMIT 3) x", rule)).toBe(false);
    expect(has("SELECT ROW_NUMBER() OVER (ORDER BY a) FROM t", rule)).toBe(false);
    expect(has("SELECT STRING_AGG(a, ',' ORDER BY a) FROM t", rule)).toBe(false);
    expect(has("SELECT a FROM t ORDER BY a", rule)).toBe(false);
  });
});

describe("pass_through_subquery", () => {
  const rule = "pass_through_subquery";
  it("flags SELECT * FROM (SELECT ...) t with nothing else", () => {
    expect(has("SELECT * FROM (SELECT a, b FROM t WHERE a > 1) x", rule)).toBe(true);
  });
  it("does not flag when the outer query filters or sorts", () => {
    expect(has("SELECT * FROM (SELECT a, ROW_NUMBER() OVER (ORDER BY a) rn FROM t) x WHERE rn = 1", rule)).toBe(false);
    expect(has("SELECT * FROM (SELECT a FROM t) x ORDER BY a", rule)).toBe(false);
  });
});

describe("repeated_expression", () => {
  const rule = "repeated_expression";
  const bucket = "CASE WHEN days_late > 90 THEN 'NPL' WHEN days_late > 30 THEN 'Watch' ELSE 'Current' END";
  it("flags a long CASE copied twice", () => {
    expect(has(`SELECT ${bucket}, COUNT(*) FROM r GROUP BY ${bucket}`, rule)).toBe(true);
  });
  it("flags the same window written three times", () => {
    const w = "OVER (PARTITION BY branch ORDER BY d)";
    expect(has(`SELECT SUM(a) ${w}, AVG(a) ${w}, MAX(a) ${w} FROM t`, rule)).toBe(true);
  });
  it("does not flag one CASE or a short CASE used twice", () => {
    expect(has(`SELECT ${bucket} FROM r`, rule)).toBe(false);
    expect(has("SELECT CASE WHEN a THEN 1 END, CASE WHEN a THEN 1 END FROM t", rule)).toBe(false);
  });
});

describe("distinct_over_join", () => {
  const rule = "distinct_over_join";
  it("flags DISTINCT in the same block as a JOIN", () => {
    expect(has("SELECT DISTINCT c.id FROM c JOIN o ON o.cid = c.id", rule)).toBe(true);
  });
  it("does not flag DISTINCT without a join, or a join only inside a subquery", () => {
    expect(has("SELECT DISTINCT region FROM c", rule)).toBe(false);
    expect(has("SELECT DISTINCT id FROM c WHERE id IN (SELECT c.id FROM c JOIN o ON o.cid = c.id)", rule)).toBe(false);
  });
});

describe("reviewQueryStyle", () => {
  const ref = "SELECT id FROM o WHERE created_at >= '2025-01-01' AND created_at < '2026-01-01'";
  it("is neat when the learner writes the reference", () => {
    expect(reviewQueryStyle({ userSql: ref, referenceSql: ref })).toMatchObject({ verdict: "neat", notes: [] });
  });
  it("ignores rules the reference itself triggers", () => {
    const needsLower = "SELECT id FROM u WHERE LOWER(email) LIKE '%@corp.com'";
    expect(reviewQueryStyle({ userSql: needsLower, referenceSql: needsLower }).notes).toEqual([]);
  });
  it("flags a slower pattern the reference avoids", () => {
    const r = reviewQueryStyle({ userSql: "SELECT id FROM o WHERE YEAR(created_at) = 2025", referenceSql: ref });
    expect(r.verdict).toBe("could_be_neater");
    expect(r.notes.map((n) => n.rule)).toEqual(["function_on_filtered_column"]);
  });
  it("flags length only past both the ratio and the absolute gap", () => {
    const short = "SELECT a FROM t";
    const longer = "SELECT a FROM t WHERE a IS NOT NULL AND a = a";
    expect(reviewQueryStyle({ userSql: longer, referenceSql: short }).notes).toEqual([]);
    const veryLong = `SELECT a FROM t WHERE ${Array.from({ length: 10 }, (_, i) => `a <> ${i}`).join(" AND ")}`;
    expect(reviewQueryStyle({ userSql: veryLong, referenceSql: short }).notes.map((n) => n.rule)).toEqual([
      "much_longer_than_reference",
    ]);
  });
  it("caps the number of notes", () => {
    const messy =
      "SELECT DISTINCT * FROM (SELECT c.id, CASE WHEN c.b IS NULL THEN 0 ELSE c.b END AS b FROM c, o WHERE YEAR(o.d) = 2025 ORDER BY c.id) x";
    const r = reviewQueryStyle({ userSql: messy, referenceSql: "SELECT id, COALESCE(b, 0) AS b FROM c" });
    expect(r.notes.length).toBe(MAX_STYLE_NOTES);
    expect(r.notes[0]!.rule).toBe("function_on_filtered_column");
  });
});
