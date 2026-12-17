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
  Code2,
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
type MobilePane = "brief" | "editor" | "output";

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
  const [mobilePane, setMobilePane] = useState<MobilePane>("brief");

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
      setSql((prev) => prev || (firstTable ? `SELECT *\nFROM ${firstTable}\nLIMIT 10;` : ""));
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
    setMobilePane("output");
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
    setMobilePane("output");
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
      <div
        className="flex h-[calc(100vh-var(--nav-height))] flex-col bg-[var(--bg-app)]"
        aria-busy="true"
        aria-label="Loading business case"
      >
        <div className="flex h-12 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4">
          <div className="h-5 w-64 animate-pulse rounded bg-[var(--bg-elevated)]" />
          <div className="h-7 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
        </div>
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12">
          <div className="border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 lg:col-span-5">
            <div className="space-y-3">
              <div className="h-5 w-2/3 animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-24 w-full animate-pulse rounded bg-[var(--bg-elevated)]" />
              <div className="h-32 w-full animate-pulse rounded bg-[var(--bg-elevated)]" />
            </div>
          </div>
          <div className="bg-[var(--bg-editor)] p-5 lg:col-span-7">
            <div className="h-40 w-full animate-pulse rounded bg-[var(--bg-elevated)]" />
          </div>
        </div>
      </div>
    );
  }

  if (loadError || !businessCase) {
    return (
      <div className="mx-auto max-w-2xl space-y-3 p-8 text-sm">
        <p className="rounded-md border border-rose-500/35 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
          {loadError ?? "Business case not found."}
        </p>
        <Link href="/" className="inline-flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to study workbench
        </Link>
      </div>
    );
  }

  const successfulQueryCount = queryLog.filter((q) => q.ok).length;

  return (
    <div className="flex min-h-[calc(100vh-var(--nav-height))] flex-col bg-[var(--bg-app)] lg:h-[calc(100vh-var(--nav-height))] lg:overflow-hidden">
      {/* Header Bar */}
      <header className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            title="Back to Course 5 on Dashboard"
            aria-label="Back to study workbench"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          <span className="inline-flex shrink-0 items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300">
            <Briefcase className="h-3 w-3" aria-hidden="true" /> Case {businessCase.order}
          </span>
          <h1 className="truncate text-sm font-semibold text-[var(--text-primary)]">{businessCase.title}</h1>
          <DifficultyBadge difficulty={businessCase.difficulty} />
          <span className="hidden rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)] md:inline">
            Best {businessCase.bestHitCount}/{businessCase.totalCheckpoints}
          </span>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Dialect Toggle */}
          <div
            className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs"
            role="group"
            aria-label="SQL dialect"
          >
            <button
              type="button"
              aria-pressed={dialect === "mysql"}
              onClick={() => setDialect("mysql")}
              className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                dialect === "mysql"
                  ? "bg-amber-500/20 text-amber-800 dark:text-amber-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              MySQL 8
            </button>
            <button
              type="button"
              aria-pressed={dialect === "postgres"}
              onClick={() => setDialect("postgres")}
              className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                dialect === "postgres"
                  ? "bg-sky-500/20 text-sky-800 dark:text-sky-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              PG 16
            </button>
          </div>

          <button
            type="button"
            disabled={running || !sql.trim()}
            onClick={() => void handleRunQuery()}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {running ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            )}
            <span>Run query</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setBottomTab("conclusion");
              setMobilePane("output");
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white transition hover:bg-emerald-600"
          >
            <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Write conclusion</span>
          </button>
        </div>
      </header>

      {/* Mobile Pane Switcher (< lg) */}
      <div
        className="flex shrink-0 items-center border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 lg:hidden"
        role="tablist"
        aria-label="Workspace panes"
      >
        {(
          [
            { id: "brief", label: "Brief & Schema", icon: BookOpen },
            { id: "editor", label: "SQL Editor", icon: Code2 },
            { id: "output", label: "Output & Grade", icon: Table2 },
          ] as const
        ).map((pane) => {
          const Icon = pane.icon;
          const active = mobilePane === pane.id;
          return (
            <button
              key={pane.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobilePane(pane.id)}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-medium transition ${
                active
                  ? "border-emerald-500 text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pane.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* LEFT PANE: Brief / Schema / Query Log */}
        <section
          className={`${
            mobilePane === "brief" ? "flex" : "hidden"
          } min-h-0 flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-5 lg:flex lg:border-b-0 lg:border-r`}
        >
          <div
            className="flex h-10 shrink-0 items-center gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4"
            role="tablist"
            aria-label="Case information"
          >
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "brief"}
              onClick={() => setLeftTab("brief")}
              className={`inline-flex h-full cursor-pointer items-center gap-1.5 border-b-2 text-xs font-medium transition ${
                leftTab === "brief"
                  ? "border-emerald-500 text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Brief
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "schema"}
              onClick={() => setLeftTab("schema")}
              className={`inline-flex h-full cursor-pointer items-center gap-1.5 border-b-2 text-xs font-medium transition ${
                leftTab === "schema"
                  ? "border-emerald-500 text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Database className="h-3.5 w-3.5" aria-hidden="true" /> Schema ({businessCase.tableCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={leftTab === "log"}
              onClick={() => setLeftTab("log")}
              className={`inline-flex h-full cursor-pointer items-center gap-1.5 border-b-2 text-xs font-medium transition ${
                leftTab === "log"
                  ? "border-emerald-500 text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" /> Query log ({queryLog.length})
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-5 text-xs">
            {leftTab === "brief" && (
              <div className="max-w-[68ch] space-y-5">
                <div className="space-y-2 rounded-md border border-sky-500/30 bg-sky-500/[0.06] p-4">
                  <h2 className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                    Stakeholder request
                  </h2>
                  <MarkdownView content={businessCase.promptMd} />
                </div>

                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <h2 className="text-xs font-semibold text-[var(--text-primary)]">Context</h2>
                  <MarkdownView content={businessCase.contextMd} />
                </div>

                <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-[var(--text-secondary)]">
                  <h2 className="text-xs font-semibold text-[var(--text-primary)]">How grading works</h2>
                  <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
                    <li>
                      Run as many exploratory SQL queries as you need — every successful query is saved in your Query
                      log.
                    </li>
                    <li>
                      This case has{" "}
                      <strong className="font-semibold text-[var(--text-primary)]">
                        {businessCase.totalCheckpoints} hidden checkpoints
                      </strong>{" "}
                      (the core findings an interviewer looks for).
                    </li>
                    <li>
                      When ready, open{" "}
                      <strong className="font-semibold text-[var(--text-primary)]">Write conclusion</strong> and
                      summarize your findings with numbers. We show which checkpoints you hit and give a guiding
                      question for any you missed — without revealing the answer.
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
                onInsertIdentifier={(id) => {
                  setSql((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${id}`);
                  setMobilePane("editor");
                }}
              />
            )}

            {leftTab === "log" && (
              <div className="space-y-2.5">
                {queryLog.length === 0 ? (
                  <p className="rounded-md border border-dashed border-[var(--border-subtle)] p-6 text-center text-[var(--text-muted)]">
                    No queries run yet. Use the SQL editor to start exploring the tables.
                  </p>
                ) : (
                  queryLog.map((q, idx) => (
                    <div
                      key={q.id}
                      className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-medium tabular-nums text-[var(--text-primary)]">
                          {q.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                          )}
                          Query #{queryLog.length - idx} · {q.ok ? `${q.rowCount} rows` : "Error"} · {q.execTimeMs}ms
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSql(q.sql);
                            setMobilePane("editor");
                          }}
                          className="cursor-pointer font-medium text-sky-600 hover:underline dark:text-sky-400"
                        >
                          Load in editor
                        </button>
                      </div>
                      <pre className="overflow-x-auto bg-[var(--bg-editor)] p-2.5 font-mono text-[11px] text-[var(--text-secondary)]">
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
        <section
          className={`${
            mobilePane === "brief" ? "hidden lg:flex" : "flex"
          } min-h-0 flex-col lg:col-span-7`}
        >
          <div
            className={`${
              mobilePane === "output" ? "hidden lg:block" : "block"
            } h-[55vh] min-h-[240px] border-b border-[var(--border-subtle)] lg:h-[52%]`}
          >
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

          <div
            className={`${
              mobilePane === "editor" ? "hidden lg:flex" : "flex"
            } min-h-0 flex-1 flex-col bg-[var(--bg-panel)]`}
          >
            <div className="flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4">
              <div className="flex h-full items-center gap-4" role="tablist" aria-label="Results and grading">
                <button
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === "result"}
                  onClick={() => setBottomTab("result")}
                  className={`inline-flex h-full cursor-pointer items-center gap-1.5 border-b-2 text-xs font-medium transition ${
                    bottomTab === "result"
                      ? "border-emerald-500 text-[var(--text-primary)]"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" aria-hidden="true" /> Query output
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bottomTab === "conclusion"}
                  onClick={() => setBottomTab("conclusion")}
                  className={`inline-flex h-full cursor-pointer items-center gap-1.5 border-b-2 text-xs font-medium transition ${
                    bottomTab === "conclusion"
                      ? "border-emerald-500 text-[var(--text-primary)]"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" /> Conclusion &amp; grading
                  {gradeResult && (
                    <span className="ml-0.5 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {gradeResult.hitCheckpoints.length}/{gradeResult.totalCheckpoints}
                    </span>
                  )}
                </button>
              </div>
              {lastResult && bottomTab === "result" && (
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {lastResult.ok ? `${lastResult.rowCount} rows · ${lastResult.execTimeMs}ms` : "Query error"}
                </span>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 text-xs">
              {bottomTab === "result" && (
                <>
                  {!lastResult ? (
                    <p className="text-[var(--text-muted)]">
                      Run an exploratory query (<code className="font-mono">Ctrl/Cmd + Enter</code>) to inspect the
                      data.
                    </p>
                  ) : !lastResult.ok ? (
                    <pre className="overflow-x-auto rounded-md border border-rose-500/35 bg-rose-500/10 p-3 font-mono text-rose-700 dark:text-rose-300">
                      {lastResult.errorMessage}
                    </pre>
                  ) : lastResult.rows.length === 0 ? (
                    <p className="text-[var(--text-muted)]">Query succeeded and returned 0 rows.</p>
                  ) : (
                    <div className="overflow-x-auto rounded-md border border-[var(--border-subtle)]">
                      <table className="w-full border-collapse text-left font-mono text-[11.5px] tabular-nums">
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
                <div className="max-w-[72ch] space-y-4">
                  <div className="space-y-2">
                    <label
                      htmlFor="case-conclusion"
                      className="block font-semibold text-[var(--text-primary)]"
                    >
                      Your investigation conclusion
                    </label>
                    <textarea
                      id="case-conclusion"
                      value={conclusion}
                      onChange={(e) => setConclusion(e.target.value)}
                      rows={4}
                      placeholder="Summarize what changed, which exact segment/dimension drove it, and the underlying root cause backed by numbers from your queries…"
                      className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-editor)] p-3 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {successfulQueryCount} successful exploratory{" "}
                        {successfulQueryCount === 1 ? "query" : "queries"} will be included as evidence.
                      </span>
                      <button
                        type="button"
                        disabled={grading || conclusion.trim().length < 15}
                        onClick={() => void handleGradeConclusion()}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {grading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{gradeResult ? "Re-grade conclusion" : "Submit conclusion"}</span>
                      </button>
                    </div>
                  </div>

                  {gradeError && (
                    <div
                      role="alert"
                      className="rounded-md border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300"
                    >
                      {gradeError}
                    </div>
                  )}

                  {gradeResult && (
                    <div className="space-y-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                        <div className="font-semibold tabular-nums text-[var(--text-primary)]">
                          Checkpoints hit: {gradeResult.hitCheckpoints.length} / {gradeResult.totalCheckpoints}
                        </div>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          {gradeResult.mode === "ai" ? gradeResult.provider : "offline rubric"}
                        </span>
                      </div>

                      <p className="leading-relaxed text-[var(--text-secondary)]">
                        {gradeResult.interviewerSummary}
                      </p>

                      {gradeResult.hitCheckpoints.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                            Found
                          </h3>
                          <div className="divide-y divide-emerald-500/20 rounded-md border border-emerald-500/30 bg-emerald-500/[0.06]">
                            {gradeResult.hitCheckpoints.map((cp) => (
                              <div key={cp.id} className="flex items-start gap-2 p-2.5">
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                                  aria-hidden="true"
                                />
                                <div>
                                  <div className="font-semibold text-[var(--text-primary)]">{cp.label}</div>
                                  <div className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                                    {cp.evidence}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {gradeResult.hintQuestions.length > 0 && (
                        <div className="space-y-1.5">
                          <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                            Still missing ({gradeResult.missingCount}) — guiding questions
                          </h3>
                          <div className="divide-y divide-amber-500/20 rounded-md border border-amber-500/30 bg-amber-500/[0.06]">
                            {gradeResult.hintQuestions.map((hq, i) => (
                              <div key={i} className="flex items-start gap-2 p-2.5 text-[var(--text-primary)]">
                                <HelpCircle
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500"
                                  aria-hidden="true"
                                />
                                <span>{hq}</span>
                              </div>
                            ))}
                          </div>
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
