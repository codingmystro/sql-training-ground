import type { CellValue, ComparisonRow, ResultComparison } from "../schemas/grading.js";

/** Formats one row for plain-text use, e.g. `(id = 3)` or `(name = "Ann", total = NULL)`. */
export function formatComparisonRow(columns: string[], values: CellValue[]): string {
  const parts = columns.map((col, i) => {
    const v = values[i];
    const shown = v === null || v === undefined ? "NULL" : typeof v === "string" ? `"${v}"` : String(v);
    return `${col} = ${shown}`;
  });
  return `(${parts.join(", ")})`;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export interface ComparisonSummary {
  /** One plain sentence: what went wrong, in numbers. */
  headline: string;
  /** Short follow-up lines naming the extra and missing rows. */
  details: string[];
}

/**
 * Plain-English summary of a side-by-side comparison, for learners. Names the extra and
 * missing rows (both are already visible on screen) and never hints at the fix.
 */
export function summarizeComparison(c: ResultComparison, maxNamedRows = 3): ComparisonSummary {
  const extra = c.actual.filter((r) => r.status === "extra");
  const missing = c.expected.filter((r) => r.status === "missing");
  const correct = c.actual.length - extra.length;

  if (c.orderOnly) {
    return {
      headline:
        "You have exactly the right rows, but not in the order this problem asks for.",
      details: ["Check the sort order the problem statement asks for."],
    };
  }

  const name = (rows: ComparisonRow[]) => {
    const shown = rows.slice(0, maxNamedRows).map((r) => formatComparisonRow(c.columns, r.values));
    const rest = rows.length - shown.length;
    return shown.join(", ") + (rest > 0 ? ` and ${rest} more` : "");
  };

  const headline =
    c.actual.length === 0
      ? `Your query returned no rows, but ${plural(c.expected.length, "row was", "rows were")} expected.`
      : `${correct} of your ${plural(c.actual.length, "row is", "rows are")} correct.` +
        (extra.length > 0 ? ` ${plural(extra.length, "row is", "rows are")} extra.` : "") +
        (missing.length > 0 ? ` ${plural(missing.length, "expected row is", "expected rows are")} missing.` : "");

  const details: string[] = [];
  if (extra.length > 0) {
    details.push(`Extra (in your result, should not be): ${name(extra)}.`);
  }
  if (missing.length > 0) {
    details.push(`Missing (expected, but your result doesn't have it): ${name(missing)}.`);
  }
  if (extra.length > 0 && missing.length > 0 && extra.length === missing.length) {
    details.push(
      "When the extra and missing rows look alike, a value in them is probably calculated differently."
    );
  }
  if (c.truncated) {
    details.push("Only the first 200 rows of each side are compared here.");
  }
  return { headline, details };
}
