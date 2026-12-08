import { describe, expect, it } from "vitest";
import { validateUserSql } from "./guardrail.js";

describe("validateUserSql", () => {
  it("allows standard SELECT and WITH RECURSIVE queries with comments and trailing semicolon", () => {
    const res = validateUserSql(`
      -- Compute top earners
      WITH ranked AS (
        SELECT id, 'DROP TABLE x;' AS safe_literal FROM employees
      )
      SELECT * FROM ranked;
    `);
    expect(res.ok).toBe(true);
    expect(res.cleanedSql?.endsWith(";")).toBe(false);
  });

  it("blocks multi-statement queries", () => {
    const res = validateUserSql("SELECT 1; SELECT 2;");
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Multiple SQL statements");
  });

  it("blocks DDL/DML keywords outside string literals", () => {
    expect(validateUserSql("DELETE FROM users").ok).toBe(false);
    expect(validateUserSql("WITH x AS (DELETE FROM users RETURNING *) SELECT * FROM x").ok).toBe(false);
  });

  it("rejects empty or comment-only SQL", () => {
    expect(validateUserSql("   ").ok).toBe(false);
    expect(validateUserSql("-- just a comment").ok).toBe(false);
  });
});
