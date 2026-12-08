"use client";

import type { CellValue, TableDiffResult } from "@stg/shared";

function renderCellValue(val: CellValue) {
  if (val === null) {
    return (
      <span className="inline-block rounded bg-slate-500/20 px-1.5 py-0.5 font-mono text-[11px] italic text-slate-600 dark:text-slate-300">
        NULL
      </span>
    );
  }
  if (val === "") {
    return (
      <span className="inline-block rounded border border-dashed border-slate-400/60 px-1.5 py-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
        &quot;&quot; (empty)
      </span>
    );
  }
  return <span className="font-mono text-xs">{String(val)}</span>;
}

export function CellDiffTable({ diff }: { diff: TableDiffResult }) {
  const columns = diff.expectedColumns.length > 0 ? diff.expectedColumns : diff.actualColumns;

  return (
    <div className="space-y-2.5">
      {!diff.passed && diff.message && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {diff.message}
        </div>
      )}

      {diff.reason === "column_name_mismatch" || diff.reason === "column_count_mismatch" ? (
        <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5">
            <div className="mb-1 font-semibold text-emerald-700 dark:text-emerald-300">Expected Columns</div>
            <div className="font-mono text-[12px] text-[var(--text-primary)]">
              [{diff.expectedColumns.join(", ")}]
            </div>
          </div>
          <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5">
            <div className="mb-1 font-semibold text-rose-700 dark:text-rose-300">Actual Columns</div>
            <div className="font-mono text-[12px] text-[var(--text-primary)]">
              [{diff.actualColumns.join(", ")}]
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <span>
          Expected rows: <strong className="text-[var(--text-primary)]">{diff.expectedRowCount}</strong>
        </span>
        <span>
          Actual rows: <strong className="text-[var(--text-primary)]">{diff.actualRowCount}</strong>
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/30 ring-1 ring-emerald-500/50" /> Match
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/30 ring-1 ring-rose-500/50" /> Mismatch / Missing / Extra
        </span>
      </div>

      {diff.rows.length === 0 ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-4 text-center text-xs text-[var(--text-muted)]">
          0 rows returned (expected 0 rows).
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <th className="w-16 px-2.5 py-2">Status</th>
                {columns.map((col, idx) => (
                  <th key={`${col}-${idx}`} className="px-3 py-2 font-mono normal-case text-[var(--text-primary)]">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {diff.rows.map((row) => {
                const rowBadge =
                  row.status === "matched"
                    ? { text: "OK", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" }
                    : row.status === "missing"
                      ? { text: "MISS", cls: "bg-amber-500/20 text-amber-700 dark:text-amber-300" }
                      : row.status === "extra"
                        ? { text: "EXTRA", cls: "bg-rose-500/20 text-rose-700 dark:text-rose-300" }
                        : { text: "DIFF", cls: "bg-rose-500/20 text-rose-700 dark:text-rose-300" };

                return (
                  <tr key={row.rowIndex} className="bg-[var(--bg-panel)]">
                    <td className="px-2.5 py-1.5 align-top">
                      <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${rowBadge.cls}`}>
                        {rowBadge.text}
                      </span>
                    </td>
                    {row.cells.map((cell, cIdx) => {
                      const isMatch = cell.status === "match" && row.status === "matched";
                      const cellBg =
                        row.status === "matched"
                          ? "bg-emerald-500/[0.06]"
                          : row.status === "missing"
                            ? "bg-amber-500/[0.08]"
                            : row.status === "extra"
                              ? "bg-rose-500/[0.09]"
                              : cell.status === "match"
                                ? "bg-emerald-500/[0.05]"
                                : "bg-rose-500/[0.13]";

                      return (
                        <td key={cIdx} className={`px-3 py-1.5 align-top ${cellBg}`}>
                          {isMatch || (row.status === "modified" && cell.status === "match") ? (
                            <div className="text-[var(--text-primary)]">{renderCellValue(cell.actual)}</div>
                          ) : row.status === "missing" ? (
                            <div className="space-y-0.5">
                              <div className="text-[10px] font-medium uppercase text-amber-700 dark:text-amber-300">
                                Expected
                              </div>
                              <div className="text-[var(--text-primary)]">{renderCellValue(cell.expected)}</div>
                            </div>
                          ) : row.status === "extra" ? (
                            <div className="space-y-0.5">
                              <div className="text-[10px] font-medium uppercase text-rose-700 dark:text-rose-300">
                                Extra Actual
                              </div>
                              <div className="text-[var(--text-primary)]">{renderCellValue(cell.actual)}</div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-emerald-500/20 px-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                  Exp
                                </span>
                                <span className="text-[var(--text-primary)]">{renderCellValue(cell.expected)}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <span className="rounded bg-rose-500/20 px-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                                  Act
                                </span>
                                <span className="text-[var(--text-primary)]">{renderCellValue(cell.actual)}</span>
                              </div>
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {diff.truncatedDiff && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Showing first 200 rows of diff output.
        </p>
      )}
    </div>
  );
}
