import type { CellValue } from "../schemas/grading.js";

export interface NormalizedCell {
  kind: "null" | "boolean" | "number" | "string";
  numValue?: number;
  boolValue?: boolean;
  strValue: string;
  raw: CellValue;
}

const NUMERIC_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;
const ISO_TS_RE = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Normalizes a raw cell value from MySQL 8 or PostgreSQL 16 into a canonical structure.
 * Guarantees:
 * - NULL is strictly distinct from empty string "".
 * - Numeric strings (e.g., PostgreSQL NUMERIC / MySQL DECIMAL "12.50") parse to numeric kind.
 * - Timestamps normalize consistently to "YYYY-MM-DD HH:mm:ss" (dropping trailing .000 / Z).
 */
export function normalizeCell(value: unknown): NormalizedCell {
  if (value === null || value === undefined) {
    return { kind: "null", strValue: "\u0000NULL", raw: null };
  }

  if (typeof value === "boolean") {
    return {
      kind: "boolean",
      boolValue: value,
      strValue: value ? "true" : "false",
      raw: value,
    };
  }

  if (typeof value === "number") {
    const clean = Object.is(value, -0) ? 0 : value;
    return {
      kind: "number",
      numValue: clean,
      strValue: Number.isFinite(clean) ? String(clean) : String(clean),
      raw: clean,
    };
  }

  if (typeof value === "bigint") {
    const asNum = Number(value);
    return {
      kind: "number",
      numValue: asNum,
      strValue: value.toString(),
      raw: Number.isSafeInteger(asNum) ? asNum : value.toString(),
    };
  }

  if (value instanceof Date) {
    const iso = value.toISOString();
    const formatted = iso.endsWith("T00:00:00.000Z")
      ? iso.slice(0, 10)
      : iso.slice(0, 19).replace("T", " ");
    return {
      kind: "string",
      strValue: formatted,
      raw: formatted,
    };
  }

  if (typeof value === "object") {
    const serialized = JSON.stringify(value);
    return {
      kind: "string",
      strValue: serialized,
      raw: serialized,
    };
  }

  const rawStr = String(value);

  // Normalize ISO timestamp variants from PG/MySQL
  const tsMatch = ISO_TS_RE.exec(rawStr);
  if (tsMatch) {
    const normalizedTs = `${tsMatch[1]} ${tsMatch[2]}`;
    return {
      kind: "string",
      strValue: normalizedTs,
      raw: normalizedTs,
    };
  }

  // Parse pure numeric strings (DECIMAL / NUMERIC / BIGINT returned as text by drivers)
  // Avoid treating leading-zero identifiers like "00123" as numbers!
  const trimmed = rawStr.trim();
  const isLeadingZeroCode = /^-?0\d+$/.test(trimmed);
  if (trimmed.length > 0 && !isLeadingZeroCode && NUMERIC_RE.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed)) {
      const clean = Object.is(parsed, -0) ? 0 : parsed;
      return {
        kind: "number",
        numValue: clean,
        strValue: String(clean),
        raw: rawStr,
      };
    }
  }

  return {
    kind: "string",
    strValue: rawStr,
    raw: rawStr,
  };
}

/**
 * Compares two normalized cells with optional cross-dialect boolean tolerance (MySQL 0/1 vs PG true/false)
 * and floating-point tolerance.
 */
export function cellsEqual(
  expected: NormalizedCell,
  actual: NormalizedCell,
  options: { floatTolerance?: number; crossDialectBool?: boolean } = {}
): boolean {
  const floatTolerance = options.floatTolerance ?? 1e-5;
  const crossDialectBool = options.crossDialectBool ?? false;

  if (expected.kind === "null" || actual.kind === "null") {
    return expected.kind === "null" && actual.kind === "null";
  }

  if (expected.kind === "number" && actual.kind === "number") {
    if (expected.numValue === undefined || actual.numValue === undefined) {
      return expected.strValue === actual.strValue;
    }
    return Math.abs(expected.numValue - actual.numValue) <= floatTolerance;
  }

  if (expected.kind === "boolean" && actual.kind === "boolean") {
    return expected.boolValue === actual.boolValue;
  }

  if (crossDialectBool) {
    if (expected.kind === "boolean" && actual.kind === "number") {
      return (expected.boolValue ? 1 : 0) === actual.numValue;
    }
    if (expected.kind === "number" && actual.kind === "boolean") {
      return expected.numValue === (actual.boolValue ? 1 : 0);
    }
  }

  return expected.strValue === actual.strValue;
}

/**
 * Produces a deterministic sort key for a normalized row (used for order-insensitive multiset matching).
 */
export function rowSortKey(row: NormalizedCell[], floatTolerance = 1e-5): string {
  const precision = floatTolerance > 0 ? Math.max(0, Math.round(-Math.log10(floatTolerance))) : 6;
  return row
    .map((cell) => {
      if (cell.kind === "null") return "0:";
      if (cell.kind === "boolean") return `1:${cell.boolValue ? "1" : "0"}`;
      if (cell.kind === "number" && cell.numValue !== undefined) {
        const rounded = Number(cell.numValue.toFixed(precision));
        const normalized = Object.is(rounded, -0) ? 0 : rounded;
        return `2:${normalized.toFixed(precision)}`;
      }
      return `3:${cell.strValue}`;
    })
    .join("\u001f");
}
