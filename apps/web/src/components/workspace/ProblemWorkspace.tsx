"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Database,
  History,
  Lightbulb,
  Loader2,
  Lock,
  Play,
  Plus,
  Send,
  SkipForward,
  Sparkles,
  TableProperties,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { SKILL_MAP, TRAP_MAP } from "@stg/shared";
import { api } from "@/lib/api";
import { clearActiveSession, loadActiveSession } from "@/lib/session-storage";
import type {
  AdaptiveSession,
  Dialect,
  GradingResponse,
  PublicProblemDetail,
  SolutionResponse,
  SubmissionEvaluatedEvent,
} from "@/lib/types";
import { DialectBadges, DifficultyBadge, TrackBadge, VerdictBadge } from "../Badges";
import { MarkdownView } from "../MarkdownView";
import { CellDiffTable } from "./CellDiffTable";
import { SchemaExplorer } from "./SchemaExplorer";
import { SqlEditor } from "./SqlEditor";
import { AiCoachPanel } from "./AiCoachPanel";
import { ExplainPlanViewer } from "./ExplainPlanViewer";

type LeftTab = "description" | "schema" | "dialect" | "coach" | "submissions" | "solution";
type BottomTab = "testcase" | "result" | "explain";

function buildStarterSql(problem: PublicProblemDetail, dialect: Dialect): string {
  const firstTable = problem.schemaMetadata.tables[0]?.name ?? "table_name";
  return `-- ${problem.title} (${dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"})\n-- Write a single SELECT / WITH query below.\n\nSELECT *\nFROM ${firstTable}\nLIMIT 10;\n`;
}

export function ProblemWorkspace({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionParam = searchParams.get("session");
  const dialectParam = searchParams.get("dialect");

  const [activeSession, setActiveSession] = useState<AdaptiveSession | null>(null);
  const [problem, setProblem] = useState<PublicProblemDetail | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionEvaluatedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dialect, setDialect] = useState<Dialect>(dialectParam === "postgres" ? "postgres" : "mysql");
  const [sqlByDialect, setSqlByDialect] = useState<Record<Dialect, string>>({
    mysql: "",
    postgres: "",
  });
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  const [leftTab, setLeftTab] = useState<LeftTab>("description");
  const [bottomTab, setBottomTab] = useState<BottomTab>("testcase");
  const [selectedPublicIdx, setSelectedPublicIdx] = useState(0);
  const [isCustomSelected, setIsCustomSelected] = useState(false);
  const [customSeed, setCustomSeed] = useState("");
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);

  const [grading, setGrading] = useState(false);
  const [gradingMode, setGradingMode] = useState<"run" | "submit" | null>(null);
  const [gradeResult, setGradeResult] = useState<GradingResponse | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);

  const [unlockedHintTier, setUnlockedHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [revealTrapTags, setRevealTrapTags] = useState(false);
  const [solution, setSolution] = useState<SolutionResponse | null>(null);
  const [loadingSolution, setLoadingSolution] = useState(false);

  // Timer
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);

  // Resizable Split Panes
  const [leftWidthPct, setLeftWidthPct] = useState(44);
  const [editorHeightPct, setEditorHeightPct] = useState(56);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load active Adaptive Session if present
  useEffect(() => {
    if (sessionParam) {
      setActiveSession(loadActiveSession(sessionParam));
    } else {
      setActiveSession(null);
    }
  }, [sessionParam, slug]);

  // Honor suggested dialect query param when navigating between problems
  useEffect(() => {
    if (dialectParam === "mysql" || dialectParam === "postgres") {
      setDialect(dialectParam);
    }
  }, [dialectParam, slug]);

  // Load problem + drafts
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setGradeResult(null);
    setSolution(null);
    setUnlockedHintTier(0);
    setElapsedSec(0);
    setIsCustomSelected(false);

    api
      .getProblem(slug)
      .then(async (res) => {
        if (!active) return;
        setProblem(res.problem);
        setSubmissions(res.submissions);
        setCustomSeed(res.problem.publicTestCases[0]?.seedMysql ?? "");

        const [mysqlDraft, pgDraft] = await Promise.all([
          api.getDraft(res.problem.id, "mysql").catch(() => ({ sql: null })),
          api.getDraft(res.problem.id, "postgres").catch(() => ({ sql: null })),
        ]);
        if (!active) return;
        setSqlByDialect({
          mysql: mysqlDraft.sql ?? buildStarterSql(res.problem, "mysql"),
          postgres: pgDraft.sql ?? buildStarterSql(res.problem, "postgres"),
        });
      })
      .catch((err) => {
        if (active) setLoadError((err as Error).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  // Session elapsed timer
  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  // Auto-save draft with debounce
  const handleSqlChange = useCallback(
    (nextSql: string) => {
      setSqlByDialect((prev) => ({ ...prev, [dialect]: nextSql }));
      if (!problem) return;

      setSaveStatus("saving");
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        api
          .saveDraft(problem.id, dialect, nextSql)
          .then(() => setSaveStatus("saved"))
          .catch(() => setSaveStatus("idle"));
      }, 700);
    },
    [dialect, problem]
  );

  const handleRun = useCallback(
    async (customSeedOverride?: string) => {
      if (!problem || grading) return;
      setGrading(true);
      setGradingMode("run");
      setGradeError(null);
      setBottomTab("result");

      try {
        const res = await api.runSql({
          problemId: problem.id,
          dialect,
          sql: sqlByDialect[dialect],
          customSeed: customSeedOverride,
        });
        setGradeResult(res);
        const firstFail = res.testResults.findIndex((t) => t.verdict !== "AC");
        setSelectedResultIdx(firstFail >= 0 ? firstFail : 0);
      } catch (err) {
        setGradeError((err as Error).message);
      } finally {
        setGrading(false);
        setGradingMode(null);
      }
    },
    [problem, grading, dialect, sqlByDialect]
  );

  const handleSubmit = useCallback(async () => {
    if (!problem || grading) return;
    setGrading(true);
    setGradingMode("submit");
    setGradeError(null);
    setBottomTab("result");

    try {
      const res = await api.submitSql({
        problemId: problem.id,
        dialect,
        sql: sqlByDialect[dialect],
        hintsUsedMaxTier: unlockedHintTier,
        durationSec: elapsedSec,
        sessionId: activeSession?.sessionId,
      });
      setGradeResult(res);
      const firstFail = res.testResults.findIndex((t) => t.verdict !== "AC");
      setSelectedResultIdx(firstFail >= 0 ? firstFail : 0);

      // Refresh problem status & submissions list
      const refreshed = await api.getProblem(problem.slug);
      setProblem(refreshed.problem);
      setSubmissions(refreshed.submissions);
    } catch (err) {
      setGradeError((err as Error).message);
    } finally {
      setGrading(false);
      setGradingMode(null);
    }
  }, [problem, grading, dialect, sqlByDialect, unlockedHintTier, elapsedSec, activeSession]);

  const handleReset = useCallback(() => {
    if (!problem) return;
    const starter = buildStarterSql(problem, dialect);
    handleSqlChange(starter);
  }, [problem, dialect, handleSqlChange]);

  const handleUnlockHint = async (tier: 1 | 2 | 3) => {
    if (!problem) return;
    if (tier > unlockedHintTier) {
      setUnlockedHintTier(tier);
      void api.recordHint({ problemId: problem.id, dialect, tier }).catch(() => undefined);
    }
  };

  const handleLoadSolution = async () => {
    if (!problem || solution || loadingSolution) return;
    setLoadingSolution(true);
    try {
      const res = await api.getSolution(problem.slug);
      setSolution(res);
    } finally {
      setLoadingSolution(false);
    }
  };

  // Drag handlers for split panes
  const startHorizontalDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setLeftWidthPct(Math.min(65, Math.max(28, pct)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const startVerticalDrag = (e: React.MouseEvent) => {
    e.preventDefault();
    const onMove = (ev: MouseEvent) => {
      if (!rightPaneRef.current) return;
      const rect = rightPaneRef.current.getBoundingClientRect();
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      setEditorHeightPct(Math.min(78, Math.max(25, pct)));
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100vh-3.25rem)] items-center justify-center text-sm text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading workspace...
      </div>
    );
  }

  if (loadError || !problem) {
    return (
      <div className="mx-auto max-w-xl p-8 text-center">
        <p className="mb-4 text-sm text-rose-500">{loadError || "Problem not found."}</p>
        <Link
          href="/problems"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2 text-sm font-medium text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Problems
        </Link>
      </div>
    );
  }

  const primarySkillInfo = SKILL_MAP[problem.primarySkill];
  const activeResultTest = gradeResult?.testResults[selectedResultIdx];
  const activePublicTest = problem.publicTestCases[selectedPublicIdx];

  const sessionIdx = activeSession
    ? activeSession.items.findIndex((i) => i.slug === problem.slug || i.problemId === problem.id)
    : -1;
  const sessionItem = activeSession && sessionIdx >= 0 ? activeSession.items[sessionIdx] : null;
  const prevSessionItem = activeSession && sessionIdx > 0 ? activeSession.items[sessionIdx - 1] : null;
  const nextSessionItem =
    activeSession && sessionIdx >= 0 && sessionIdx < activeSession.items.length - 1
      ? activeSession.items[sessionIdx + 1]
      : null;

  const navigateSessionItem = (target: NonNullable<typeof sessionItem>) => {
    if (!activeSession) return;
    router.push(`/problems/${target.slug}?session=${activeSession.sessionId}&dialect=${target.suggestedDialect}`);
  };

  const handleSkipInSession = async () => {
    if (!problem || !activeSession) return;
    void api.recordSkip({ problemId: problem.id, sessionId: activeSession.sessionId }).catch(() => undefined);
    if (nextSessionItem) {
      navigateSessionItem(nextSessionItem);
    } else {
      clearActiveSession();
      router.push("/");
    }
  };

  return (
    <div className="flex h-[calc(100vh-3.25rem)] flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Adaptive Session Navigation Strip (when inside an active session) */}
      {activeSession && sessionItem && (
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/[0.08] px-3 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
              <Zap className="h-3.5 w-3.5" />
              Adaptive Session ({sessionIdx + 1}/{activeSession.items.length})
            </span>
            <span className="hidden truncate text-[var(--text-secondary)] sm:inline">
              · {sessionItem.reasonDetail}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!prevSessionItem}
              onClick={() => prevSessionItem && navigateSessionItem(prevSessionItem)}
              className="inline-flex items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" /> Prev
            </button>
            <button
              type="button"
              onClick={() => void handleSkipInSession()}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-amber-700 hover:bg-amber-500/10 dark:text-amber-300"
            >
              <SkipForward className="h-3 w-3" /> Skip
            </button>
            {nextSessionItem ? (
              <button
                type="button"
                onClick={() => navigateSessionItem(nextSessionItem)}
                className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
              >
                Next <ChevronRight className="h-3 w-3" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  clearActiveSession();
                  router.push("/");
                }}
                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-500"
              >
                Finish Session
              </button>
            )}
            <button
              type="button"
              title="Exit Adaptive Session"
              onClick={() => {
                clearActiveSession();
                setActiveSession(null);
              }}
              className="ml-1 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Workspace Action Bar */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/problems"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            title="Back to Problem Bank"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
          <h1 className="truncate text-sm font-semibold text-[var(--text-primary)]">{problem.title}</h1>
          <DifficultyBadge difficulty={problem.difficulty} />
          <div className="hidden lg:block">
            <TrackBadge track={problem.track} />
          </div>
          <div className="hidden xl:block">
            <DialectBadges
              mysqlSolved={problem.status.mysqlSolved}
              postgresSolved={problem.status.postgresSolved}
            />
          </div>
        </div>

        {/* Center/Right: Dialect Switcher + Timer + Run / Submit */}
        <div className="flex shrink-0 items-center gap-2">
          {/* Dialect Toggle Pill */}
          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDialect("mysql")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                dialect === "mysql"
                  ? "bg-amber-500/20 text-amber-700 shadow-xs dark:text-amber-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              MySQL 8 {problem.status.mysqlSolved && <span className="text-emerald-500">✓</span>}
            </button>
            <button
              type="button"
              onClick={() => setDialect("postgres")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                dialect === "postgres"
                  ? "bg-sky-500/20 text-sky-700 shadow-xs dark:text-sky-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              PostgreSQL 16 {problem.status.postgresSolved && <span className="text-emerald-500">✓</span>}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            title={timerRunning ? "Pause timer" : "Resume timer"}
            className="hidden h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 font-mono text-xs text-[var(--text-secondary)] sm:inline-flex"
          >
            <Clock className="h-3.5 w-3.5" />
            {formatTimer(elapsedSec)}
          </button>

          <button
            type="button"
            disabled={grading}
            onClick={() => void handleRun()}
            title="Run public test cases (Ctrl/Cmd + Enter)"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-slate-200/70 disabled:opacity-50 dark:hover:bg-slate-700/70"
          >
            {grading && gradingMode === "run" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Play className="h-3.5 w-3.5 text-sky-500" />
            )}
            <span>Run</span>
          </button>

          <button
            type="button"
            disabled={grading}
            onClick={() => void handleSubmit()}
            title="Submit against all public + hidden edge-case tests (Ctrl/Cmd + Shift + Enter)"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
          >
            {grading && gradingMode === "submit" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>Submit</span>
          </button>
        </div>
      </div>

      {/* Main Split-Pane Area */}
      <div ref={containerRef} className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT PANE */}
        <style>{`@media (min-width: 1024px) { #stg-left-pane { width: ${leftWidthPct}%; } }`}</style>
        <section
          id="stg-left-pane"
          className="flex min-h-[300px] min-w-0 shrink-0 flex-col overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:min-h-0 lg:border-b-0 lg:border-r"
        >
          <div className="flex h-full min-w-0 flex-col">
            {/* Left Tab Header */}
            <div className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 text-xs">
              <TabButton active={leftTab === "description"} onClick={() => setLeftTab("description")} icon={<BookOpen className="h-3.5 w-3.5" />} label="Description" />
              <TabButton active={leftTab === "schema"} onClick={() => setLeftTab("schema")} icon={<Database className="h-3.5 w-3.5" />} label="Schema" />
              <TabButton active={leftTab === "dialect"} onClick={() => setLeftTab("dialect")} icon={<Lightbulb className="h-3.5 w-3.5" />} label="Dialect" />
              <TabButton active={leftTab === "coach"} onClick={() => setLeftTab("coach")} icon={<Sparkles className="h-3.5 w-3.5 text-emerald-500" />} label="AI Coach" />
              <TabButton active={leftTab === "submissions"} onClick={() => setLeftTab("submissions")} icon={<History className="h-3.5 w-3.5" />} label={`History (${submissions.length})`} />
              <TabButton
                active={leftTab === "solution"}
                onClick={() => {
                  setLeftTab("solution");
                  void handleLoadSolution();
                }}
                icon={<Code2 className="h-3.5 w-3.5" />}
                label="Solution"
              />
            </div>

            {/* Left Tab Content */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {leftTab === "description" && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-medium text-[var(--text-secondary)]">
                      Skill: <strong className="text-[var(--text-primary)]">{primarySkillInfo?.name ?? problem.primarySkill}</strong>
                    </span>
                    <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-muted)]">
                      {problem.publicTestCases.length} public · {problem.hiddenTestCount} hidden tests
                    </span>
                    <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[var(--text-muted)]">
                      Order: {problem.gradingRules.orderSensitive ? "Strict" : "Ignored"}
                    </span>
                  </div>

                  <MarkdownView content={problem.statementMd} />

                  {problem.constraintsMd && (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                      <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Constraints &amp; Edge Cases
                      </div>
                      <MarkdownView content={problem.constraintsMd} />
                    </div>
                  )}

                  {/* Quick Schema Overview */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        Tables
                      </span>
                      <button
                        type="button"
                        onClick={() => setLeftTab("schema")}
                        className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        Inspect full schema →
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {problem.schemaMetadata.tables.map((t) => (
                        <button
                          key={t.name}
                          type="button"
                          onClick={() => setLeftTab("schema")}
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)] hover:border-sky-500/50"
                        >
                          {t.name} <span className="text-[var(--text-muted)]">({t.columns.length})</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Spoiler-guarded Traps */}
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                        Edge-Case Traps Tested ({problem.traps.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => setRevealTrapTags((v) => !v)}
                        className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                      >
                        {revealTrapTags ? "Hide" : "Reveal spoiler"}
                      </button>
                    </div>
                    {revealTrapTags && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {problem.traps.map((tag) => (
                          <span
                            key={tag}
                            title={TRAP_MAP[tag]?.description}
                            className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                          >
                            {TRAP_MAP[tag]?.label ?? tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {leftTab === "schema" && (
                <SchemaExplorer
                  problem={problem}
                  dialect={dialect}
                  onInsertIdentifier={(text) => handleSqlChange(`${sqlByDialect[dialect]}${text}`)}
                />
              )}

              {leftTab === "dialect" && (
                <div className="space-y-5">
                  <div className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Dialect Parity: MySQL 8 vs PostgreSQL 16
                    </h3>
                    <div className="rounded-lg border border-amber-500/25 bg-amber-500/[0.06] p-3">
                      <div className="mb-1 text-xs font-semibold text-amber-700 dark:text-amber-300">MySQL 8.0</div>
                      <MarkdownView content={problem.dialectNotes.mysql} />
                    </div>
                    <div className="rounded-lg border border-sky-500/25 bg-sky-500/[0.06] p-3">
                      <div className="mb-1 text-xs font-semibold text-sky-700 dark:text-sky-300">PostgreSQL 16</div>
                      <MarkdownView content={problem.dialectNotes.postgres} />
                    </div>
                    {problem.dialectNotes.keyDifferences.length > 0 && (
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                        <div className="mb-1.5 text-xs font-semibold text-[var(--text-primary)]">Key Differences</div>
                        <ul className="list-disc space-y-1.5 pl-4 text-xs text-[var(--text-secondary)]">
                          {problem.dialectNotes.keyDifferences.map((d, i) => (
                            <li key={i}>
                              <MarkdownView content={d} className="text-xs" />
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* 3-Tier Progressive Hints */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                        Progressive Hints (3 Tiers)
                      </h3>
                      <span className="text-[11px] text-[var(--text-muted)]">
                        Unlocked: {unlockedHintTier}/3
                      </span>
                    </div>

                    {([1, 2, 3] as const).map((tier) => {
                      const titles = ["Tier 1 · Edge-Case Nudge", "Tier 2 · Query Strategy", "Tier 3 · SQL Skeleton"];
                      const unlocked = unlockedHintTier >= tier;
                      const canUnlock = tier === 1 || unlockedHintTier >= tier - 1;
                      return (
                        <div
                          key={tier}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-semibold text-[var(--text-primary)]">
                              {titles[tier - 1]}
                            </span>
                            {!unlocked && (
                              <button
                                type="button"
                                disabled={!canUnlock}
                                onClick={() => void handleUnlockHint(tier)}
                                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                              >
                                <Lock className="h-3 w-3" /> Unlock
                              </button>
                            )}
                          </div>
                          {unlocked && (
                            <div className="mt-2">
                              {tier === 3 ? (
                                <pre className="overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 font-mono text-xs text-[var(--text-primary)]">
                                  <code>{problem.hints[tier - 1] ?? ""}</code>
                                </pre>
                              ) : (
                                <MarkdownView content={problem.hints[tier - 1] ?? ""} />
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {leftTab === "coach" && (
                <AiCoachPanel
                  problem={problem}
                  dialect={dialect}
                  currentSql={sqlByDialect[dialect]}
                  lastResult={gradeResult}
                  onHintTierUsed={(tier) => setUnlockedHintTier((prev) => (tier > prev ? tier : prev))}
                />
              )}

              {leftTab === "submissions" && (
                <div className="space-y-2.5">
                  {submissions.length === 0 ? (
                    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 text-center text-xs text-[var(--text-muted)]">
                      No submissions yet for this problem. Hit <strong>Submit</strong> to evaluate against all hidden edge cases.
                    </div>
                  ) : (
                    submissions.map((sub) => (
                      <div
                        key={sub.eventId}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <VerdictBadge verdict={sub.verdict} />
                            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[11px]">
                              {sub.dialect === "mysql" ? "MySQL 8" : "PG 16"}
                            </span>
                            <span className="text-[var(--text-secondary)]">
                              {sub.passedTests}/{sub.totalTests} tests · {sub.execTimeMs}ms
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {new Date(sub.ts).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDialect(sub.dialect);
                                handleSqlChange(sub.sql);
                              }}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                            >
                              Load SQL
                            </button>
                          </div>
                        </div>
                        {sub.triggeredTraps.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {sub.triggeredTraps.map((t) => (
                              <span
                                key={t}
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300"
                              >
                                Trap: {TRAP_MAP[t]?.label ?? t}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {leftTab === "solution" && (
                <div className="space-y-4">
                  {loadingSolution ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading verified reference solutions...
                    </div>
                  ) : solution ? (
                    <>
                      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                        <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                          Explanation
                        </div>
                        <MarkdownView content={solution.explanationMd} />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                            Reference · MySQL 8.0
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDialect("mysql");
                              handleSqlChange(solution.mysqlSql);
                            }}
                            className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            Copy to Editor
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                          <code>{solution.mysqlSql}</code>
                        </pre>
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                            Reference · PostgreSQL 16
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setDialect("postgres");
                              handleSqlChange(solution.postgresSql);
                            }}
                            className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                          >
                            Copy to Editor
                          </button>
                        </div>
                        <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                          <code>{solution.postgresSql}</code>
                        </pre>
                      </div>
                    </>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Horizontal Resize Handle (Desktop) */}
        <div
          onMouseDown={startHorizontalDrag}
          title="Drag to resize panes"
          className="hidden w-1.5 shrink-0 cursor-col-resize bg-transparent transition hover:bg-sky-500/40 lg:block"
        />

        {/* RIGHT PANE: Top Editor + Bottom Results */}
        <section ref={rightPaneRef} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {/* Top: Monaco SQL Editor */}
          <div style={{ height: `${editorHeightPct}%` }} className="min-h-[180px] min-w-0 shrink-0 overflow-hidden">
            <SqlEditor
              value={sqlByDialect[dialect]}
              onChange={handleSqlChange}
              dialect={dialect}
              schema={problem.schemaMetadata}
              onRun={() => void handleRun()}
              onSubmit={() => void handleSubmit()}
              onReset={handleReset}
              saveStatus={saveStatus}
            />
          </div>

          {/* Vertical Resize Handle */}
          <div
            onMouseDown={startVerticalDrag}
            title="Drag to resize editor / result pane"
            className="h-1.5 shrink-0 cursor-row-resize border-y border-[var(--border-subtle)] bg-[var(--bg-app)] transition hover:bg-sky-500/40"
          />

          {/* Bottom: Testcase / Test Result / Explain Plan */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-panel)]">
            <div className="flex h-9 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-xs">
              <div className="flex items-center gap-1">
                <TabButton
                  active={bottomTab === "testcase"}
                  onClick={() => setBottomTab("testcase")}
                  icon={<TableProperties className="h-3.5 w-3.5" />}
                  label={`Testcase (${problem.publicTestCases.length})`}
                />
                <TabButton
                  active={bottomTab === "result"}
                  onClick={() => setBottomTab("result")}
                  icon={
                    gradeResult?.verdict === "AC" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : gradeResult ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-500" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )
                  }
                  label="Test Result"
                />
                <TabButton
                  active={bottomTab === "explain"}
                  onClick={() => setBottomTab("explain")}
                  icon={<Activity className="h-3.5 w-3.5 text-purple-500" />}
                  label="Explain Plan"
                />
              </div>

              {gradeResult && (
                <div className="flex items-center gap-2 pr-1">
                  <VerdictBadge verdict={gradeResult.verdict} />
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    {gradeResult.passedTests}/{gradeResult.totalTests} · {gradeResult.totalExecTimeMs}ms
                  </span>
                </div>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              {bottomTab === "testcase" && (
                <div className="space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {problem.publicTestCases.map((tc, idx) => (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => {
                          setIsCustomSelected(false);
                          setSelectedPublicIdx(idx);
                        }}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                          !isCustomSelected && selectedPublicIdx === idx
                            ? "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Case {idx + 1}: {tc.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setIsCustomSelected(true)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                        isCustomSelected
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <Plus className="h-3 w-3" /> Custom Case
                    </button>
                  </div>

                  {isCustomSelected ? (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--text-secondary)]">
                          Write custom <code className="font-mono">INSERT INTO ...</code> seed SQL — we grade your query against the verified reference solution on this exact input!
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const first = problem.publicTestCases[0];
                              setCustomSeed(
                                dialect === "mysql" ? (first?.seedMysql ?? "") : (first?.seedPostgres ?? "")
                              );
                            }}
                            className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            Reset to Case 1
                          </button>
                          <button
                            type="button"
                            disabled={grading}
                            onClick={() => void handleRun(customSeed)}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" /> Run Custom Case
                          </button>
                        </div>
                      </div>
                      <textarea
                        value={customSeed}
                        onChange={(e) => setCustomSeed(e.target.value)}
                        rows={6}
                        spellCheck={false}
                        placeholder="INSERT INTO ... VALUES (...); (Leave empty to test empty-table edge case!)"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ) : (
                    activePublicTest && (
                      <div className="space-y-2">
                        {activePublicTest.description && (
                          <p className="text-xs text-[var(--text-secondary)]">{activePublicTest.description}</p>
                        )}
                        <div>
                          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                            Seed Data ({dialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"})
                          </div>
                          <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
                            <code>
                              {(dialect === "mysql" ? activePublicTest.seedMysql : activePublicTest.seedPostgres) ||
                                "-- (empty tables)"}
                            </code>
                          </pre>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {bottomTab === "explain" && (
                <ExplainPlanViewer
                  problemId={problem.id}
                  dialect={dialect}
                  sql={sqlByDialect[dialect]}
                  customSeed={isCustomSelected ? customSeed : undefined}
                />
              )}

              {bottomTab === "result" && (
                <div className="space-y-3">
                  {grading ? (
                    <div className="flex items-center gap-2 py-8 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
                      Executing on real {dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"} sandbox...
                    </div>
                  ) : gradeError ? (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                      {gradeError}
                    </div>
                  ) : !gradeResult ? (
                    <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                      Press <strong>Run</strong> (<code className="font-mono">Ctrl/Cmd + Enter</code>) for public tests or{" "}
                      <strong>Submit</strong> (<code className="font-mono">Ctrl/Cmd + Shift + Enter</code>) for full edge-case grading.
                    </div>
                  ) : (
                    <>
                      {/* Dual-Dialect Challenge CTA Banner after AC */}
                      {gradeResult.verdict === "AC" && gradeResult.mode === "submit" && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" />
                            <span className="font-semibold">
                              All {gradeResult.totalTests} public &amp; hidden edge-case tests passed on{" "}
                              {dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"}!
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setLeftTab("coach")}
                              className="rounded-md border border-emerald-500/40 bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                            >
                              AI Code Review
                            </button>
                            {((dialect === "mysql" && !problem.status.postgresSolved) ||
                              (dialect === "postgres" && !problem.status.mysqlSolved)) && (
                              <button
                                type="button"
                                onClick={() => setDialect(dialect === "mysql" ? "postgres" : "mysql")}
                                className="rounded-md bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
                              >
                                Dual-Dialect Challenge: Switch to{" "}
                                {dialect === "mysql" ? "PostgreSQL 16" : "MySQL 8"} →
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Triggered Traps Banner */}
                      {gradeResult.triggeredTraps.length > 0 && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-3 text-xs">
                          <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Edge-Case Traps Triggered
                          </div>
                          <div className="space-y-1">
                            {gradeResult.triggeredTraps.map((t) => (
                              <div key={t} className="text-[var(--text-secondary)]">
                                <strong className="text-[var(--text-primary)]">{TRAP_MAP[t]?.label ?? t}:</strong>{" "}
                                {TRAP_MAP[t]?.defenseTip}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Test Case Pills */}
                      <div className="flex flex-wrap gap-1.5">
                        {gradeResult.testResults.map((tr, idx) => {
                          const pass = tr.verdict === "AC";
                          const selected = selectedResultIdx === idx;
                          return (
                            <button
                              key={tr.testCaseId}
                              type="button"
                              onClick={() => setSelectedResultIdx(idx)}
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                                selected
                                  ? pass
                                    ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                    : "border-rose-500/60 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              }`}
                            >
                              {pass ? (
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 text-rose-500" />
                              )}
                              <span>{tr.testCaseName}</span>
                              {tr.visibility === "hidden" && (
                                <span className="rounded bg-slate-500/20 px-1 text-[10px]">H</span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {/* Active Test Case Details & Cell Diff */}
                      {activeResultTest && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <VerdictBadge verdict={activeResultTest.verdict} />
                              <span className="font-medium text-[var(--text-primary)]">
                                {activeResultTest.testCaseName}
                              </span>
                              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                                {activeResultTest.execTimeMs}ms
                              </span>
                            </div>
                            {activeResultTest.description && (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                {activeResultTest.description}
                              </span>
                            )}
                          </div>

                          {activeResultTest.errorMessage && (
                            <pre className="overflow-x-auto rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs text-rose-700 dark:text-rose-300">
                              {activeResultTest.errorMessage}
                            </pre>
                          )}

                          {activeResultTest.diff && <CellDiffTable diff={activeResultTest.diff} />}

                          {/* Input Tables Preview (Public or Small Failed Hidden Tests) */}
                          {activeResultTest.inputPreview && Object.keys(activeResultTest.inputPreview).length > 0 && (
                            <details className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs">
                              <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">
                                Input Tables Preview ({Object.keys(activeResultTest.inputPreview).join(", ")})
                              </summary>
                              <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                                {Object.entries(activeResultTest.inputPreview).map(([tbl, data]) => (
                                  <div key={tbl} className="overflow-x-auto rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                                    <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] font-semibold">
                                      {tbl} ({data.rows.length} rows)
                                    </div>
                                    <table className="w-full text-left font-mono text-[11px]">
                                      <thead>
                                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                                          {data.columns.map((c) => (
                                            <th key={c} className="px-2 py-1">
                                              {c}
                                            </th>
                                          ))}
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[var(--border-subtle)]">
                                        {data.rows.length === 0 ? (
                                          <tr>
                                            <td colSpan={Math.max(1, data.columns.length)} className="px-2 py-2 text-center italic text-[var(--text-muted)]">
                                              (empty)
                                            </td>
                                          </tr>
                                        ) : (
                                          data.rows.map((r, ri) => (
                                            <tr key={ri}>
                                              {r.map((cell, ci) => (
                                                <td key={ci} className="px-2 py-1">
                                                  {cell === null ? <em className="text-[var(--text-muted)]">NULL</em> : String(cell)}
                                                </td>
                                              ))}
                                            </tr>
                                          ))
                                        )}
                                      </tbody>
                                    </table>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </div>
                      )}
                    </>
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

function TabButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium transition ${
        active
          ? "bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xs ring-1 ring-[var(--border-subtle)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
