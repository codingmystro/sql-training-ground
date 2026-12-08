"use client";

import { useState } from "react";
import { Check, Copy, KeyRound, Table2 } from "lucide-react";
import type { Dialect, PublicProblemDetail } from "@/lib/types";

export function SchemaExplorer({
  problem,
  dialect,
  onInsertIdentifier,
}: {
  problem: PublicProblemDetail;
  dialect: Dialect;
  onInsertIdentifier?: (text: string) => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [showDdl, setShowDdl] = useState(false);

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied((prev) => (prev === text ? null : prev)), 1200);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-[var(--text-muted)]">
          Click any table or column to copy (or double-click to insert into editor).
        </p>
        <button
          type="button"
          onClick={() => setShowDdl((v) => !v)}
          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {showDdl ? "Hide DDL" : `View ${dialect === "mysql" ? "MySQL" : "PG"} DDL`}
        </button>
      </div>

      {showDdl && (
        <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
          <code>{dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres}</code>
        </pre>
      )}

      <div className="space-y-3">
        {problem.schemaMetadata.tables.map((table) => (
          <div
            key={table.name}
            className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2">
              <div className="flex items-center gap-2">
                <Table2 className="h-4 w-4 text-sky-500" />
                <button
                  type="button"
                  onClick={() => handleCopy(table.name)}
                  onDoubleClick={() => onInsertIdentifier?.(table.name)}
                  className="font-mono text-sm font-semibold text-[var(--text-primary)] hover:underline"
                >
                  {table.name}
                </button>
                {table.description && (
                  <span className="text-xs text-[var(--text-muted)]">— {table.description}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleCopy(table.name)}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                {copied === table.name ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              </button>
            </div>

            <div className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-panel)]">
              {table.columns.map((col) => {
                const fullKey = `${table.name}.${col.name}`;
                return (
                  <div
                    key={col.name}
                    className="flex items-center justify-between px-3 py-1.5 text-xs hover:bg-[var(--bg-elevated)]/60"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(col.name)}
                        onDoubleClick={() => onInsertIdentifier?.(col.name)}
                        className="font-mono font-medium text-[var(--text-primary)] hover:underline"
                      >
                        {col.name}
                      </button>
                      {col.isPrimaryKey && (
                        <span
                          title="Primary Key"
                          className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300"
                        >
                          <KeyRound className="h-2.5 w-2.5" /> PK
                        </span>
                      )}
                      {col.nullable && (
                        <span className="rounded bg-slate-500/15 px-1 py-0.5 text-[10px] text-[var(--text-muted)]">
                          NULLABLE
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">{col.type}</span>
                      {copied === col.name || copied === fullKey ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
