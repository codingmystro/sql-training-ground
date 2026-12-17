"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  Link2,
  Search,
  Table2,
  X,
} from "lucide-react";
import type { Dialect, PublicProblemDetail } from "@/lib/types";

interface SchemaExplorerProps {
  schemaMetadata: PublicProblemDetail["schemaMetadata"];
  ddl: PublicProblemDetail["ddl"];
  dialect: Dialect;
  onInsertIdentifier?: (text: string) => void;
}

export function SchemaExplorer({
  schemaMetadata,
  ddl,
  dialect,
  onInsertIdentifier,
}: SchemaExplorerProps) {
  const isLargeSchema = schemaMetadata.tables.length >= 6;
  const [copied, setCopied] = useState<string | null>(null);
  const [showDdl, setShowDdl] = useState(false);
  const [showRelations, setShowRelations] = useState(isLargeSchema);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    schemaMetadata.tables.forEach((t, idx) => {
      init[t.name] = !isLargeSchema || idx < 3;
    });
    return init;
  });

  const handleCopy = (text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied((prev) => (prev === text ? null : prev)), 1200);
  };

  const relationships = useMemo(() => {
    const edges: Array<{ fromTable: string; fromCol: string; toTable: string; toCol: string }> = [];
    for (const table of schemaMetadata.tables) {
      for (const col of table.columns) {
        if (col.foreignKey) {
          edges.push({
            fromTable: table.name,
            fromCol: col.name,
            toTable: col.foreignKey.table,
            toCol: col.foreignKey.column,
          });
        }
      }
    }
    return edges;
  }, [schemaMetadata]);

  const filteredTables = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return schemaMetadata.tables;
    return schemaMetadata.tables.filter((t) => {
      if (t.name.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)) {
        return true;
      }
      return t.columns.some(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.type.toLowerCase().includes(q) ||
          c.foreignKey?.table.toLowerCase().includes(q),
      );
    });
  }, [schemaMetadata.tables, query]);

  const setAllExpanded = (open: boolean) => {
    const next: Record<string, boolean> = {};
    for (const t of schemaMetadata.tables) next[t.name] = open;
    setExpanded(next);
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-[var(--text-muted)]">
          <strong className="text-[var(--text-primary)]">{schemaMetadata.tables.length}</strong>{" "}
          {schemaMetadata.tables.length === 1 ? "table" : "tables"}
          {relationships.length > 0 && (
            <>
              {" · "}
              <strong className="text-[var(--text-primary)]">{relationships.length}</strong> foreign keys
            </>
          )}
          <span className="ml-1.5 hidden sm:inline">· Click to copy, double-click to insert</span>
        </div>

        <div className="flex items-center gap-1.5">
          {isLargeSchema && (
            <>
              <button
                type="button"
                onClick={() => setAllExpanded(true)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Expand all
              </button>
              <button
                type="button"
                onClick={() => setAllExpanded(false)}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Collapse
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowDdl((v) => !v)}
            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {showDdl ? "Hide DDL" : `View ${dialect === "mysql" ? "MySQL" : "PG"} DDL`}
          </button>
        </div>
      </div>

      {/* Search Box */}
      {schemaMetadata.tables.length >= 3 && (
        <div className="relative">
          <label htmlFor="schema-explorer-search" className="sr-only">
            Search tables, columns, or foreign keys
          </label>
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            id="schema-explorer-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${schemaMetadata.tables.length} tables, columns, or foreign keys…`}
            className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear schema search"
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {showDdl && (
        <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-[11.5px] text-[var(--text-primary)]">
          <code>{dialect === "mysql" ? ddl.mysql : ddl.postgres}</code>
        </pre>
      )}

      {/* Foreign Key Relationship Map */}
      {relationships.length > 0 && (
        <div className="overflow-hidden rounded-md border border-sky-500/25 bg-sky-500/[0.04]">
          <button
            type="button"
            onClick={() => setShowRelations((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left text-xs font-semibold text-sky-700 dark:text-sky-300"
          >
            <span className="inline-flex items-center gap-1.5">
              {showRelations ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
              Foreign key relationships ({relationships.length})
            </span>
            <span className="text-xs font-normal text-[var(--text-muted)]">
              {showRelations ? "Hide" : "Show"}
            </span>
          </button>
          {showRelations && (
            <div className="max-h-56 space-y-1 overflow-y-auto border-t border-sky-500/20 bg-[var(--bg-panel)] px-3 py-2 font-mono text-xs">
              {relationships.map((edge) => (
                <div
                  key={`${edge.fromTable}.${edge.fromCol}->${edge.toTable}.${edge.toCol}`}
                  className="flex flex-wrap items-center gap-1 text-[var(--text-secondary)]"
                >
                  <span className="font-semibold text-[var(--text-primary)]">{edge.fromTable}</span>
                  <span className="text-[var(--text-muted)]">.{edge.fromCol}</span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-sky-500" aria-hidden="true" />
                  <span className="font-semibold text-sky-600 dark:text-sky-400">{edge.toTable}</span>
                  <span className="text-[var(--text-muted)]">.{edge.toCol}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Table List */}
      <div className="space-y-2">
        {filteredTables.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            No tables or columns match “{query}”.
          </div>
        ) : (
          filteredTables.map((table) => {
            const isOpen = query.trim().length > 0 || Boolean(expanded[table.name]);
            const fkCount = table.columns.filter((c) => c.foreignKey).length;
            return (
              <div
                key={table.name}
                className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setExpanded((prev) => ({ ...prev, [table.name]: !isOpen }))
                      }
                      aria-label={isOpen ? `Collapse ${table.name}` : `Expand ${table.name}`}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    </button>
                    <Table2 className="h-3.5 w-3.5 shrink-0 text-sky-500" />
                    <button
                      type="button"
                      onClick={() => handleCopy(table.name)}
                      onDoubleClick={() => onInsertIdentifier?.(table.name)}
                      className="font-mono text-xs font-semibold text-[var(--text-primary)] hover:underline"
                    >
                      {table.name}
                    </button>
                    <span className="rounded bg-slate-500/10 px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                      {table.columns.length} cols{fkCount > 0 ? ` · ${fkCount} FK` : ""}
                    </span>
                    {table.description && (
                      <span className="hidden truncate text-[11px] text-[var(--text-muted)] sm:inline" title={table.description}>
                        — {table.description}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(table.name)}
                    title={`Copy "${table.name}"`}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    {copied === table.name ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                  </button>
                </div>

                {isOpen && (
                  <div className="divide-y divide-[var(--border-subtle)]/70 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                    {table.columns.map((col) => {
                      const fullKey = `${table.name}.${col.name}`;
                      return (
                        <div
                          key={col.name}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs hover:bg-[var(--bg-elevated)]/60"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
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
                            {col.foreignKey && (
                              <span
                                title={`Foreign Key referencing ${col.foreignKey.table}.${col.foreignKey.column}`}
                                className="inline-flex items-center gap-0.5 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-medium text-sky-700 dark:text-sky-300"
                              >
                                <Link2 className="h-2.5 w-2.5" aria-hidden="true" />
                                {col.foreignKey.table}.{col.foreignKey.column}
                              </span>
                            )}
                            {col.nullable && (
                              <span className="rounded bg-slate-500/15 px-1 py-0.5 text-[10px] text-[var(--text-muted)]">
                                NULL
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
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
