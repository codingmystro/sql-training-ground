"use client";

import { useState } from "react";
import { Activity, AlertTriangle, CheckCircle2, Info, Loader2, Play } from "lucide-react";
import { api } from "@/lib/api";
import type { Dialect, ExplainResponse } from "@/lib/types";

interface ExplainPlanViewerProps {
  problemId: string;
  dialect: Dialect;
  sql: string;
  customSeed?: string;
}

export function ExplainPlanViewer({ problemId, dialect, sql, customSeed }: ExplainPlanViewerProps) {
  const [analyze, setAnalyze] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExplainResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRunExplain = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.explainSql({
        problemId,
        dialect,
        sql,
        analyze,
        customSeed,
      });
      setResult(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Activity className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            Query Execution Plan ({dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"})
          </span>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={analyze}
              onChange={(e) => setAnalyze(e.target.checked)}
              className="rounded"
            />
            <span>EXPLAIN ANALYZE</span>
          </label>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleRunExplain()}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
          <span>Inspect plan</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {!result && !loading && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-5 text-center text-[var(--text-muted)]">
          Click <strong>Inspect Plan</strong> to run{" "}
          <code className="font-mono">
            {dialect === "mysql" ? "EXPLAIN FORMAT=JSON / ANALYZE" : "EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)"}
          </code>{" "}
          on the real engine and inspect index usage, scan types, costs, and filters.
        </div>
      )}

      {result && !result.ok && (
        <pre className="overflow-x-auto rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 font-mono text-xs text-rose-700 dark:text-rose-300">
          {result.errorMessage || "Failed to generate execution plan."}
        </pre>
      )}

      {result && result.ok && (
        <div className="space-y-3">
          {/* Plain-English Verdict & Explanation */}
          {result.summary && (
            <div
              className={`rounded-xl border p-3.5 ${
                result.verdict === "good"
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                  : result.verdict === "slow"
                    ? "border-rose-500/40 bg-rose-500/10 text-rose-900 dark:text-rose-200"
                    : "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold">
                  {result.verdict === "good" ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  )}
                  <span>
                    {result.verdict === "good"
                      ? "Good Execution Plan"
                      : result.verdict === "slow"
                        ? "Slow Plan — Needs Optimization"
                        : "Watch Out — Optimization Tip"}
                  </span>
                </div>
                <span className="font-mono text-[11px] opacity-80">{result.execTimeMs}ms</span>
              </div>
              <p className="mt-1.5 leading-relaxed opacity-95">{result.summary}</p>
            </div>
          )}

          {/* Optimization Insights */}
          {result.insights.length > 0 && (
            <div className="space-y-1.5">
              {result.insights.map((ins, i) => {
                const cls =
                  ins.severity === "good"
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    : ins.severity === "warn"
                      ? "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      : "border-sky-500/30 bg-sky-500/10 text-sky-800 dark:text-sky-300";
                const Icon =
                  ins.severity === "good"
                    ? CheckCircle2
                    : ins.severity === "warn"
                      ? AlertTriangle
                      : Info;
                return (
                  <div key={i} className={`flex items-start gap-2 rounded-lg border p-2.5 ${cls}`}>
                    <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <div>
                      <div className="font-semibold">{ins.title}</div>
                      <div className="mt-0.5 opacity-90">{ins.detail}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Plan Node Tree */}
          {result.nodes.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <span>Step-by-Step Execution Tree ({result.nodes.length} steps)</span>
                <span className="font-normal normal-case">Read deepest step → up</span>
              </div>
              <div className="space-y-1.5">
                {result.nodes.map((node) => (
                  <div
                    key={node.id}
                    style={{ marginLeft: `${Math.min(node.depth, 5) * 16}px` }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-purple-700 dark:text-purple-300">
                          {node.operation}
                        </span>
                        {node.relation && (
                          <span className="font-mono font-semibold text-[var(--text-primary)]">
                            on {node.relation}
                          </span>
                        )}
                        {node.indexName && (
                          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            idx: {node.indexName}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-muted)]">
                        {node.totalCost !== undefined && <span>cost: {node.totalCost}</span>}
                        {node.estimatedRows !== undefined && <span>est rows: {node.estimatedRows}</span>}
                        {node.actualRows !== undefined && (
                          <span className="text-[var(--text-primary)]">actual rows: {node.actualRows}</span>
                        )}
                        {node.actualTimeMs !== undefined && <span>{node.actualTimeMs}ms</span>}
                      </div>
                    </div>

                    {node.filter && (
                      <div className="mt-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        Filter: <code>{node.filter}</code>
                      </div>
                    )}

                    {node.warnings.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {node.warnings.map((w, wi) => (
                          <span
                            key={wi}
                            className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300"
                          >
                            {w}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MySQL EXPLAIN ANALYZE tree text (collapsed by default to stay beginner-friendly) */}
          {result.rawText && (
            <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
              <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">
                Raw MySQL 8 EXPLAIN ANALYZE Tree (advanced)
              </summary>
              <pre className="mt-2 overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 font-mono text-[11px] text-[var(--text-primary)]">
                {result.rawText}
              </pre>
            </details>
          )}

          {/* Raw JSON Plan */}
          {result.rawJson !== undefined && (
            <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5">
              <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">
                Raw JSON Plan
              </summary>
              <pre className="mt-2 max-h-64 overflow-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 font-mono text-[11px] text-[var(--text-primary)]">
                {JSON.stringify(result.rawJson, null, 2)}
              </pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
