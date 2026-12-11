"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Database,
  HelpCircle,
  History,
  Loader2,
  Play,
  Send,
  Table2,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  CaseGradeResponse,
  CaseQueryRunResult,
  CellValue,
  Dialect,
  PublicBusinessCaseDetail,
} from "@/lib/types";
import { DifficultyBadge } from "@/components/Badges";
import { MarkdownView } from "@/components/MarkdownView";
import { SchemaExplorer } from "@/components/workspace/SchemaExplorer";
import { SqlEditor } from "@/components/workspace/SqlEditor";

interface LoggedQuery {
  id: string;
  sql: string;
  dialect: Dialect;
  ok: boolean;
  rowCount: number;
  execTimeMs: number;
  columns: string[];
  sampleRows: CellValue[][];
  errorMessage?: string;
}

type LeftTab = "brief" | "schema" | "log";
type BottomTab = "result" | "conclusion";

export default function BusinessCasePage() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug ?? "";

  const [businessCase, setBusinessCase] = useState<PublicBusinessCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dialect, setDialect] = useState<Dialect>("postgres");
  const [sql, setSql] = useState("");
  const [running, setRunning] = useState(false);
  const [lastResult, setLastResult] = useState<CaseQueryRunResult | null>(null);
  const [queryLog, setQueryLog] = useState<LoggedQuery[]>([]);

  const [leftTab, setLeftTab] = useState<LeftTab>("brief");
  const [bottomTab, setBottomTab] = useState<BottomTab>("result");

  const [conclusion, setConclusion] = useState("");
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [gradeResult, setGradeResult] = useState<CaseGradeResponse | null>(null);

  const loadCase = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.getBusinessCase(slug);
      setBusinessCase(res.businessCase);
      const firstTable = res.businessCase.schemaMetadata.tables[0]?.name;
      setSql((prev) =>
        prev || (firstTable ? `SELECT *\nFROM ${firstTable}\nLIMIT 10;` : ""),
      );
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  const handleRunQuery = useCallback(async () => {
    if (!businessCase || running || !sql.trim()) return;
    setRunning(true);
    setBottomTab("result");
    try {
      const res = await api.runBusinessCaseQuery(businessCase.slug, {
        dialect,
        sql,
      });
      setLastResult(res);
      setQueryLog((prev) => [
        {
          id: `${Date.now()}-${prev.length}`,
          sql: sql.trim(),
          dialect,
          ok: res.ok,
          rowCount: res.rowCount,
          execTimeMs: res.execTimeMs,
          columns: res.columns,
          sampleRows: res.rows.slice(0, 10),
          errorMessage: res.errorMessage,
        },
        ...prev,
      ]);
    } catch (err) {
      setLastResult({
        ok: false,
        columns: [],
        rows: [],
        rowCount: 0,
        truncated: false,
        execTimeMs: 0,
        errorMessage: (err as Error).message,
      });
    } finally {
      setRunning(false);
    }
  }, [businessCase, dialect, running, sql]);

  const handleGradeConclusion = async () => {
    if (!businessCase || grading || conclusion.trim().length < 15) return;
    setGrading(true);
    setGradeError(null);
    setBottomTab("conclusion");
    try {
      const res = await api.gradeBusinessCase(businessCase.slug, {
        conclusion: conclusion.trim(),
        queries: queryLog
          .filter((q) => q.ok)
          .slice(0, 15)
          .reverse()
          .map((q) => ({
            sql: q.sql,
            columns: q.columns,
            rowCount: q.rowCount,
            sampleRows: q.sampleRows,
          })),
      });
      setGradeResult(res);
      // Refresh case progress counts
      const refreshed = await api.getBusinessCase(businessCase.slug).catch(() => null);
      if (refreshed) setBusinessCase(refreshed.businessCase);
    } catch (err) {
      setGradeError((err as Error).message);
    } finally {
      setGrading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center text-sm text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading business case...
      </div>
    );
  }

  if (loadError || !businessCase) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-8 text-sm">
        <p className="text-rose-600 dark:text-rose-400">
          {loadError ?? "Business case not found."}
        </p>
        <Link href="/" className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-3.25rem)] flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Header Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            title="Back to Course 5 on Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
            <Briefcase className="h-3 w-3" /> Case {businessCase.order}
          </span>
          <h1 className="truncate text-sm font-semibold text-[var(--text-primary)]">
            {businessCase.title}
          </h1>
          <DifficultyBadge difficulty={businessCase.difficulty} />
          <span className="hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] md:inline">
            Best: {businessCase.bestHitCount}/{businessCase.totalCheckpoints} checkpoints
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {/* Dialect Toggle */}
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDialect("mysql")}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                dialect === "mysql"
                  ? "bg-amber-500/20 text-amber-700 dark:text-amber-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              MySQL 8
            </button>
            <button
              type="button"
              onClick={() => setDialect("postgres")}
              className={`rounded-md px-2.5 py-1 font-semibold transition ${
                dialect === "postgres"
                  ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              PostgreSQL 16
            </button>
          </div>

          <button
            type="button"
            disabled={running || !sql.trim()}
            onClick={() => void handleRunQuery()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:border-sky-500/40 disabled:opacity-50"
          >
            {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5 text-sky-500" />}
            Run Query
          </button>

          <button
            type="button"
            onClick={() => setBottomTab("conclusion")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white transition hover:bg-violet-500"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            Write Conclusion
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Brief / Schema / Query Log */}
        <section className="flex min-h-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-5 lg:border-b-0 lg:border-r">
          <div className="flex h-9 shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2">
            <button
              type="button"
              onClick={() => setLeftTab("brief")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                leftTab === "brief"
                  ? "bg-[var(--bg-panel)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" /> Brief
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("schema")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                leftTab === "schema"
                  ? "bg-[var(--bg-panel)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Database className="h-3.5 w-3.5" /> Schema ({businessCase.tableCount})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab("log")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                leftTab === "log"
                  ? "bg-[var(--bg-panel)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <History className="h-3.5 w-3.5" /> Query Log ({queryLog.length})
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
            {leftTab === "brief" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-violet-500/30 bg-violet-500/[0.06] p-4">
                  <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-violet-700 dark:text-violet-300">
                    Stakeholder Request
                  </div>
                  <MarkdownView content={businessCase.promptMd} />
                </div>

                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                    Context
                  </div>
                  <MarkdownView content={businessCase.contextMd} />
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-4 text-[var(--text-secondary)]">
                  <div className="mb-1.5 font-semibold text-[var(--text-primary)]">How grading works</div>
                  <ul className="list-disc space-y-1 pl-4">
                    <li>Run as many exploratory SQL queries as you need — every successful query is saved in your Query Log.</li>
                    <li>
                      This case has <strong>{businessCase.totalCheckpoints} hidden checkpoints</strong> (the core findings an interviewer looks for).
                    </li>
                    <li>
                      When ready, open <strong>Write Conclusion</strong> and summarize your findings with numbers. We will show which checkpoints you hit and give a guiding question for any you missed — without giving the answer away.
                    </li>
                  </ul>
                </div>
              </div>
            )}

            {leftTab === "schema" && (
              <SchemaExplorer
                schemaMetadata={businessCase.schemaMetadata}
                ddl={businessCase.ddl}
                dialect={dialect}
                onInsertIdentifier={(id) => setSql((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${id}`)}
              />
            )}

            {leftTab === "log" && (
              <div className="space-y-2.5">
                {queryLog.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-6 text-center text-[var(--text-muted)]">
                    No queries run yet. Use the SQL editor on the right to start exploring the tables.
                  </p>
                ) : (
                  queryLog.map((q, idx) => (
                    <div
                      key={q.id}
                      className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                          {q.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />
                          )}
                          Query #{queryLog.length - idx} · {q.ok ? `${q.rowCount} rows` : "Error"} · {q.execTimeMs}ms
                        </span>
                        <button
                          type="button"
                          onClick={() => setSql(q.sql)}
                          className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                        >
                          Load in editor
                        </button>
                      </div>
                      <pre className="overflow-x-auto bg-[var(--bg-panel)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
                        <code>{q.sql}</code>
                      </pre>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANE: SQL Editor + Bottom Results / Conclusion */}
        <section className="flex min-h-0 flex-col lg:col-span-7">
          <div className="h-[52%] min-h-[200px] border-b border-[var(--border-subtle)]">
            <SqlEditor
              value={sql}
              onChange={setSql}
              dialect={dialect}
              schema={businessCase.schemaMetadata}
              onRun={() => void handleRunQuery()}
              onSubmit={() => void handleRunQuery()}
              onSaveDraft={() => undefined}
              onClear={() => setSql("")}
            />
          </div>

          <div className="flex min-h-0 flex-1 flex-col bg-[var(--bg-panel)]">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setBottomTab("result")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    bottomTab === "result"
                      ? "bg-[var(--bg-panel)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" /> Query Output
                </button>
                <button
                  type="button"
                  onClick={() => setBottomTab("conclusion")}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium ${
                    bottomTab === "conclusion"
                      ? "bg-[var(--bg-panel)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" /> Conclusion &amp; Grading
                  {gradeResult && (
                    <span className="ml-1 rounded-full bg-violet-500/20 px-1.5 py-0.2 font-mono text-[10px] font-bold text-violet-700 dark:text-violet-300">
                      {gradeResult.hitCheckpoints.length}/{gradeResult.totalCheckpoints}
                    </span>
                  )}
                </button>
              </div>
              {lastResult && bottomTab === "result" && (
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  {lastResult.ok ? `${lastResult.rowCount} rows · ${lastResult.execTimeMs}ms` : "Query error"}
                </span>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
              {bottomTab === "result" && (
                <>
                  {!lastResult ? (
                    <p className="text-[var(--text-muted)]">
                      Run an exploratory query (<code className="font-mono">Ctrl/Cmd + Enter</code>) to inspect the data.
                    </p>
                  ) : !lastResult.ok ? (
                    <pre className="overflow-x-auto rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-rose-700 dark:text-rose-300">
                      {lastResult.errorMessage}
                    </pre>
                  ) : lastResult.rows.length === 0 ? (
                    <p className="text-[var(--text-muted)]">Query succeeded and returned 0 rows.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                      <table className="w-full border-collapse text-left font-mono text-[11.5px]">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
                            {lastResult.columns.map((col, idx) => (
                              <th key={`${col}-${idx}`} className="whitespace-nowrap px-2.5 py-1.5 font-semibold">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]/70">
                          {lastResult.rows.map((row, rIdx) => (
                            <tr key={rIdx} className="hover:bg-[var(--bg-elevated)]/40">
                              {row.map((cell, cIdx) => (
                                <td key={cIdx} className="whitespace-nowrap px-2.5 py-1 text-[var(--text-secondary)]">
                                  {cell === null ? <em className="text-[var(--text-muted)]">NULL</em> : String(cell)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}

              {bottomTab === "conclusion" && (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <label className="block font-semibold text-[var(--text-primary)]">
                      Your Investigation Conclusion
                    </label>
                    <textarea
                      value={conclusion}
                      onChange={(e) => setConclusion(e.target.value)}
                      rows={4}
                      placeholder="Summarize what changed, which exact segment/dimension drove it, and the underlying root cause backed by numbers from your queries..."
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-violet-500 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {queryLog.filter((q) => q.ok).length} successful exploratory{" "}
                        {queryLog.filter((q) => q.ok).length === 1 ? "query" : "queries"} will be included as evidence.
                      </span>
                      <button
                        type="button"
                        disabled={grading || conclusion.trim().length < 15}
                        onClick={() => void handleGradeConclusion()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {grading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        <span>{gradeResult ? "Re-grade Conclusion" : "Submit Conclusion"}</span>
                      </button>
                    </div>
                  </div>

                  {gradeError && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
                      {gradeError}
                    </div>
                  )}

                  {gradeResult && (
                    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-[var(--text-primary)]">
                          Checkpoints Hit: {gradeResult.hitCheckpoints.length} / {gradeResult.totalCheckpoints}
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {gradeResult.mode === "ai" ? gradeResult.provider : "offline rubric"}
                        </span>
                      </div>

                      <p className="text-[var(--text-secondary)]">{gradeResult.interviewerSummary}</p>

                      {gradeResult.hitCheckpoints.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                            Found
                          </div>
                          {gradeResult.hitCheckpoints.map((cp) => (
                            <div
                              key={cp.id}
                              className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] p-2.5"
                            >
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                              <div>
                                <div className="font-semibold text-[var(--text-primary)]">{cp.label}</div>
                                <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{cp.evidence}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {gradeResult.hintQuestions.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                            Still Missing ({gradeResult.missingCount}) — Guiding Questions
                          </div>
                          {gradeResult.hintQuestions.map((hq, i) => (
                            <div
                              key={i}
                              className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] p-2.5 text-[var(--text-primary)]"
                            >
                              <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                              <span>{hq}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
