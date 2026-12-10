"use client";

import { Check, Minus, Plus } from "lucide-react";
import { summarizeComparison, type CellValue, type ComparisonRow, type ResultComparison } from "@stg/shared";

/**
 * Your result and the expected result side by side, as two lists. Each row is marked by
 * whether the other side has the same row, so one extra row never makes the rest look wrong.
 */
export function ResultComparisonView({ comparison }: { comparison: ResultComparison }) {
  const summary = summarizeComparison(comparison);

  return (
    <div className="space-y-2.5">
      <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
        <div className="font-semibold">{summary.headline}</div>
        {summary.details.length > 0 && (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 font-normal">
            {summary.details.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)]">
        <LegendChip status="match" /> <span>in both</span>
        <LegendChip status="extra" /> <span>only in yours (should not be there)</span>
        <LegendChip status="missing" /> <span>only in expected (you left it out)</span>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <SideTable
          title="Your result"
          count={comparison.actual.length}
          columns={comparison.columns}
          rows={comparison.actual}
          showPosition={comparison.orderOnly}
        />
        <SideTable
          title="Expected result"
          count={comparison.expected.length}
          columns={comparison.columns}
          rows={comparison.expected}
          showPosition={comparison.orderOnly}
        />
      </div>

      {comparison.truncated && (
        <p className="text-[11px] text-[var(--text-muted)]">Showing the first 200 rows of each side.</p>
      )}
    </div>
  );
}

const STATUS_STYLE: Record<ComparisonRow["status"], { row: string; chip: string; label: string }> = {
  match: {
    row: "bg-emerald-500/[0.06]",
    chip: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    label: "OK",
  },
  extra: {
    row: "bg-rose-500/[0.12]",
    chip: "bg-rose-500/20 text-rose-700 dark:text-rose-300",
    label: "EXTRA",
  },
  missing: {
    row: "bg-amber-500/[0.12]",
    chip: "bg-amber-500/20 text-amber-700 dark:text-amber-300",
    label: "MISSING",
  },
};

function StatusIcon({ status }: { status: ComparisonRow["status"] }) {
  if (status === "match") return <Check className="h-3 w-3" />;
  if (status === "extra") return <Plus className="h-3 w-3" />;
  return <Minus className="h-3 w-3" />;
}

function LegendChip({ status }: { status: ComparisonRow["status"] }) {
  const s = STATUS_STYLE[status];
  return (
    <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${s.chip}`}>
      <StatusIcon status={status} />
      {s.label}
    </span>
  );
}

function SideTable({
  title,
  count,
  columns,
  rows,
  showPosition,
}: {
  title: string;
  count: number;
  columns: string[];
  rows: ComparisonRow[];
  showPosition: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs">
        <span className="font-semibold text-[var(--text-primary)]">{title}</span>
        <span className="text-[11px] text-[var(--text-muted)]">
          {count} row{count === 1 ? "" : "s"}
        </span>
      </div>
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
            <th className="w-20 px-2.5 py-1.5 font-semibold">{showPosition ? "#" : ""}</th>
            {columns.map((c, i) => (
              <th key={`${c}-${i}`} className="px-2.5 py-1.5 font-mono font-semibold text-[var(--text-primary)]">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length + 1} className="px-2.5 py-3 text-center italic text-[var(--text-muted)]">
                (no rows)
              </td>
            </tr>
          ) : (
            rows.map((r, i) => {
              const s = STATUS_STYLE[r.status];
              return (
                <tr key={i} className={s.row}>
                  <td className="px-2.5 py-1.5 align-top">
                    {showPosition ? (
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{i + 1}</span>
                    ) : (
                      <span className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-bold ${s.chip}`}>
                        <StatusIcon status={r.status} />
                        {s.label}
                      </span>
                    )}
                  </td>
                  {r.values.map((v, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 align-top text-[var(--text-primary)]">
                      <CellText value={v} />
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function CellText({ value }: { value: CellValue }) {
  if (value === null) {
    return <span className="rounded bg-slate-500/20 px-1 font-mono text-[11px] italic">NULL</span>;
  }
  if (value === "") {
    return <span className="rounded border border-dashed border-slate-400/60 px-1 font-mono text-[11px]">&quot;&quot;</span>;
  }
  return <span className="font-mono">{String(value)}</span>;
}
