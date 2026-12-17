"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Code2,
  Database,
  Eye,
  History,
  List,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Send,
  SkipForward,
  Sparkles,
  TableProperties,
  Timer,
  X,
  XCircle,
  Zap,
} from "lucide-react";
import { TRAP_MAP } from "@stg/shared";
import { api } from "@/lib/api";
import { clearActiveSession, loadActiveSession, saveActiveSession } from "@/lib/session-storage";
import type {
  AdaptiveSession,
  Dialect,
  GradingResponse,
  InterviewQuestionResult,
  InterviewSpeedTier,
  ProblemExamplePreview,
  ProblemListItem,
  PublicProblemDetail,
  SolutionResponse,
  SubmissionEvaluatedEvent,
} from "@/lib/types";
import { DialectBadges, VerdictBadge } from "../Badges";
import { MarkdownView } from "../MarkdownView";
import { CellDiffTable } from "./CellDiffTable";
import { SqlEditor } from "./SqlEditor";
import { AiCoachPanel } from "./AiCoachPanel";
import { ExplainPlanViewer } from "./ExplainPlanViewer";
import { LeetCodeProblemDescription } from "./LeetCodeProblemDescription";
import { SchemaExplorer } from "./SchemaExplorer";
import { ExplainAnswerCard } from "./ExplainAnswerCard";
import { FailureDiagnosisBox } from "./FailureDiagnosisBox";
import { ResultComparisonView } from "./ResultComparisonView";
import { MockTestScorecardModal } from "./MockTestScorecardModal";
import { TimedInterviewSummaryModal } from "./TimedInterviewSummaryModal";
import { QualityFeedback } from "./QualityFeedback";
import {
  buildWorkspaceProblemHref,
  COURSE_SHORT_LABEL,
  CourseProblemDrawer,
  getCourseProblems,
  type CourseLevel,
} from "./CourseProblemDrawer";

type LeftTab = "description" | "schema" | "solution" | "submissions" | "coach";
type BottomTab = "testcase" | "result" | "explain";
type MobilePane = "left" | "editor" | "results";

export function ProblemWorkspace({ slug }: { slug: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionParam = searchParams.get("session");
  const dialectParam = searchParams.get("dialect");
  const courseParam = searchParams.get("course");

  const [activeSession, setActiveSession] = useState<AdaptiveSession | null>(null);
  const [problem, setProblem] = useState<PublicProblemDetail | null>(null);
  const [examples, setExamples] = useState<ProblemExamplePreview[]>([]);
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
  const [mobilePane, setMobilePane] = useState<MobilePane>("left");
  const [focusMode, setFocusMode] = useState(false);
  const [resultCollapsed, setResultCollapsed] = useState(false);
  const [selectedPublicIdx, setSelectedPublicIdx] = useState(0);
  const [isCustomSelected, setIsCustomSelected] = useState(false);
  const [customSeed, setCustomSeed] = useState("");
  const [selectedResultIdx, setSelectedResultIdx] = useState(0);

  const [grading, setGrading] = useState(false);
  const [gradingMode, setGradingMode] = useState<"run" | "submit" | null>(null);
  const [gradeResult, setGradeResult] = useState<GradingResponse | null>(null);
  const [gradeError, setGradeError] = useState<string | null>(null);

  const [unlockedHintTier, setUnlockedHintTier] = useState<0 | 1 | 2 | 3>(0);
  const [solution, setSolution] = useState<SolutionResponse | null>(null);
  const [loadingSolution, setLoadingSolution] = useState(false);
  const [solutionUnlockedInSession, setSolutionUnlockedInSession] = useState(false);
  const [recordingSolutionView, setRecordingSolutionView] = useState(false);
  const [scorecardOpen, setScorecardOpen] = useState(false);
  const [interviewModalOpen, setInterviewModalOpen] = useState(false);
  const [savingInterview, setSavingInterview] = useState(false);
  const [interviewRemainingSec, setInterviewRemainingSec] = useState(1800);
  const [interviewTotalElapsedSec, setInterviewTotalElapsedSec] = useState(0);
  const finishingInterviewRef = useRef(false);
  const activeSessionRef = useRef<AdaptiveSession | null>(null);
  const [allProblems, setAllProblems] = useState<ProblemListItem[]>([]);
  const [loadingProblems, setLoadingProblems] = useState(false);
  const [courseDrawerOpen, setCourseDrawerOpen] = useState(false);

  // Sync Focus Mode with root HTML attribute so TopNav hides cleanly without losing workspace state
  useEffect(() => {
    if (focusMode) {
      document.documentElement.dataset.focusMode = "true";
    } else {
      delete document.documentElement.dataset.focusMode;
    }
    return () => {
      delete document.documentElement.dataset.focusMode;
    };
  }, [focusMode]);

  // Load full problem list once for course Prev/Next navigation and the course drawer
  useEffect(() => {
    let active = true;
    setLoadingProblems(true);
    api
      .getProblems()
      .then((res) => {
        if (active) setAllProblems(res.items);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoadingProblems(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Optional Timer (off by default to keep practice relaxed; preference saved in localStorage)
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerEnabled, setTimerEnabled] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem("stg_timer_enabled") === "1") {
        setTimerEnabled(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleTimer = () => {
    setTimerEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("stg_timer_enabled", next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Resizable Split Panes
  const [leftWidthPct, setLeftWidthPct] = useState(42);
  const [editorHeightPct, setEditorHeightPct] = useState(58);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  // Load active Adaptive / Mock / Timed Interview Session if present
  useEffect(() => {
    finishingInterviewRef.current = false;
    if (sessionParam) {
      const loaded = loadActiveSession(sessionParam);
      if (loaded?.isTimedInterview && !loaded.interviewStartedAt) {
        const initialized: AdaptiveSession = {
          ...loaded,
          interviewStartedAt: new Date().toISOString(),
        };
        saveActiveSession(initialized);
        setActiveSession(initialized);
      } else {
        setActiveSession(loaded);
      }
      if (loaded?.isTimedInterview) {
        const limit = loaded.timeLimitSec ?? 1800;
        const startedMs = loaded.interviewStartedAt ? new Date(loaded.interviewStartedAt).getTime() : Date.now();
        const elapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
        setInterviewTotalElapsedSec(Math.min(limit, elapsed));
        setInterviewRemainingSec(Math.max(0, limit - elapsed));
      }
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

  // Load problem + saved drafts (blank by default for new problems)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setGradeResult(null);
    setSolution(null);
    setSolutionUnlockedInSession(false);
    setUnlockedHintTier(0);
    setElapsedSec(0);
    setIsCustomSelected(false);
    setSaveStatus("idle");

    api
      .getProblem(slug)
      .then(async (res) => {
        if (!active) return;
        setProblem(res.problem);
        setExamples(res.examples ?? []);
        setSubmissions(res.submissions);
        setCustomSeed(res.problem.publicTestCases[0]?.seedMysql ?? "");

        const [mysqlDraft, pgDraft] = await Promise.all([
          api.getDraft(res.problem.id, "mysql").catch(() => ({ sql: null })),
          api.getDraft(res.problem.id, "postgres").catch(() => ({ sql: null })),
        ]);
        if (!active) return;
        // "Tidy this query" lessons start from the clumsy query instead of an empty editor.
        const starter = res.problem.starterSql ?? "";
        setSqlByDialect({
          mysql: mysqlDraft.sql || starter,
          postgres: pgDraft.sql || starter,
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

  // Session elapsed timer (runs only when user turns timer on)
  useEffect(() => {
    if (!timerEnabled) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerEnabled]);

  const finishTimedInterview = useCallback(async (timedOut: boolean) => {
    const current = activeSessionRef.current;
    if (!current || !current.isTimedInterview) return;
    if (current.interviewFinished) {
      setInterviewModalOpen(true);
      return;
    }
    if (finishingInterviewRef.current) return;
    finishingInterviewRef.current = true;

    const limitSec = current.timeLimitSec ?? 1800;
    const startedMs = current.interviewStartedAt
      ? new Date(current.interviewStartedAt).getTime()
      : Date.now();
    const totalTimeSec = timedOut
      ? limitSec
      : Math.min(limitSec, Math.max(1, Math.floor((Date.now() - startedMs) / 1000)));
    setInterviewTotalElapsedSec(totalTimeSec);
    if (timedOut) setInterviewRemainingSec(0);

    const verdicts = current.mockVerdicts ?? {};
    const qTimes = current.interviewQuestionTimes ?? {};
    const tiers = current.interviewSpeedTiers ?? {};

    const finishedSession: AdaptiveSession = {
      ...current,
      interviewFinished: true,
      interviewTimedOut: timedOut,
    };
    activeSessionRef.current = finishedSession;
    setActiveSession(finishedSession);
    saveActiveSession(finishedSession);
    setInterviewModalOpen(true);

    if (!current.interviewSaved) {
      setSavingInterview(true);
      try {
        const results: InterviewQuestionResult[] = current.items.map((item) => {
          const verdict = verdicts[item.problemId];
          return {
            problemId: item.problemId,
            slug: item.slug,
            title: item.title,
            difficulty: item.difficulty,
            solved: verdict === "AC",
            ...(verdict ? { verdict } : {}),
            timeSpentSec: qTimes[item.problemId] ?? 0,
            speedTier: tiers[item.problemId] ?? "not_measured",
          };
        });
        await api.saveInterviewAttempt({
          sessionId: current.sessionId,
          timeLimitSec: limitSec,
          totalTimeSec,
          timedOut,
          results,
        });
        const savedSession: AdaptiveSession = { ...finishedSession, interviewSaved: true };
        activeSessionRef.current = savedSession;
        setActiveSession(savedSession);
        saveActiveSession(savedSession);
      } catch {
        // Keep modal open even if save fails; user can retry or see local summary
      } finally {
        setSavingInterview(false);
      }
    }
  }, []);

  // Timed Interview live countdown + per-question time tracking
  useEffect(() => {
    if (!activeSession?.isTimedInterview || activeSession.interviewFinished) return;
    if (!activeSession.interviewStartedAt) return;
    const limitSec = activeSession.timeLimitSec ?? 1800;
    const startedMs = new Date(activeSession.interviewStartedAt).getTime();
    const currentProblemId = problem?.id;

    const tick = () => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
      const remaining = Math.max(0, limitSec - elapsed);
      setInterviewTotalElapsedSec(Math.min(limitSec, elapsed));
      setInterviewRemainingSec(remaining);

      if (currentProblemId && activeSessionRef.current && !activeSessionRef.current.interviewFinished) {
        const prevTimes = activeSessionRef.current.interviewQuestionTimes ?? {};
        const nextSession: AdaptiveSession = {
          ...activeSessionRef.current,
          interviewQuestionTimes: {
            ...prevTimes,
            [currentProblemId]: (prevTimes[currentProblemId] ?? 0) + 1,
          },
        };
        activeSessionRef.current = nextSession;
        saveActiveSession(nextSession);
        setActiveSession(nextSession);
      }

      if (remaining <= 0) {
        void finishTimedInterview(true);
      }
    };

    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [
    activeSession?.isTimedInterview,
    activeSession?.interviewFinished,
    activeSession?.interviewStartedAt,
    activeSession?.timeLimitSec,
    problem?.id,
    finishTimedInterview,
  ]);

  const handleSqlChange = useCallback(
    (nextSql: string) => {
      setSqlByDialect((prev) => ({ ...prev, [dialect]: nextSql }));
      setSaveStatus("idle");
    },
    [dialect]
  );

  const handleSaveDraft = useCallback(async () => {
    if (!problem) return;
    setSaveStatus("saving");
    try {
      await api.saveDraft(problem.id, dialect, sqlByDialect[dialect]);
      setSaveStatus("saved");
    } catch {
      setSaveStatus("idle");
    }
  }, [problem, dialect, sqlByDialect]);

  const handleRun = useCallback(
    async (customSeedOverride?: string) => {
      if (!problem || grading) return;
      setGrading(true);
      setGradingMode("run");
      setGradeError(null);
      setBottomTab("result");
      setResultCollapsed(false);
      setMobilePane("results");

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
    setResultCollapsed(false);
    setMobilePane("results");

    try {
      const res = await api.submitSql({
        problemId: problem.id,
        dialect,
        sql: sqlByDialect[dialect],
        hintsUsedMaxTier: unlockedHintTier,
        durationSec: timerEnabled ? elapsedSec : undefined,
        sessionId: activeSession?.sessionId,
      });
      setGradeResult(res);
      const firstFail = res.testResults.findIndex((t) => t.verdict !== "AC");
      setSelectedResultIdx(firstFail >= 0 ? firstFail : 0);

      // Record per-question verdict (and speed tier for Timed Interview)
      const latestSession = activeSessionRef.current ?? activeSession;
      if (latestSession?.isMockTest || latestSession?.isTimedInterview) {
        const prevVerdicts = latestSession.mockVerdicts ?? {};
        const nextVerdict = prevVerdicts[problem.id] === "AC" ? "AC" : res.verdict;
        const prevTiers = latestSession.interviewSpeedTiers ?? {};
        let nextTiers = prevTiers;
        if (latestSession.isTimedInterview && res.verdict === "AC") {
          const rawSpeed = res.performance?.status;
          const mappedTier: InterviewSpeedTier =
            rawSpeed === "fast"
              ? "quick"
              : rawSpeed === "average"
                ? "average"
                : rawSpeed === "slow"
                  ? "slow"
                  : "not_measured";
          nextTiers = { ...prevTiers, [problem.id]: mappedTier };
        }
        const updatedSession: AdaptiveSession = {
          ...latestSession,
          mockVerdicts: { ...prevVerdicts, [problem.id]: nextVerdict },
          ...(latestSession.isTimedInterview ? { interviewSpeedTiers: nextTiers } : {}),
        };
        activeSessionRef.current = updatedSession;
        setActiveSession(updatedSession);
        saveActiveSession(updatedSession);
      }

      // Refresh problem status & submissions list
      const refreshed = await api.getProblem(problem.slug);
      setProblem(refreshed.problem);
      setSubmissions(refreshed.submissions);
      setAllProblems((prev) =>
        prev.map((item) =>
          item.id === refreshed.problem.id
            ? {
                ...item,
                status: {
                  ...item.status,
                  mysqlSolved: refreshed.problem.status.mysqlSolved,
                  postgresSolved: refreshed.problem.status.postgresSolved,
                  mysqlFast: refreshed.problem.status.mysqlFast,
                  postgresFast: refreshed.problem.status.postgresFast,
                  mysqlNeat: refreshed.problem.status.mysqlNeat,
                  postgresNeat: refreshed.problem.status.postgresNeat,
                  attempts: refreshed.problem.status.attempts,
                  viewedSolution: refreshed.problem.status.viewedSolution,
                  needsIndependentRetry: refreshed.problem.status.needsIndependentRetry,
                },
              }
            : item
        )
      );
    } catch (err) {
      setGradeError((err as Error).message);
    } finally {
      setGrading(false);
      setGradingMode(null);
    }
  }, [problem, grading, dialect, sqlByDialect, unlockedHintTier, timerEnabled, elapsedSec, activeSession]);

  const handleClear = useCallback(async () => {
    setSqlByDialect((prev) => ({ ...prev, [dialect]: problem?.starterSql ?? "" }));
    setSaveStatus("idle");
    if (!problem) return;
    await api.saveDraft(problem.id, dialect, "").catch(() => undefined);
  }, [problem, dialect]);

  const handleLoadSolution = async () => {
    if (!problem || solution || loadingSolution) return;
    setLoadingSolution(true);
    try {
      const s = await api.getSolution(problem.slug);
      setSolution(s);
    } finally {
      setLoadingSolution(false);
    }
  };

  const handleRevealSolution = async () => {
    if (!problem) return;
    setRecordingSolutionView(true);
    try {
      await api.recordSolutionViewed({ problemId: problem.id, dialect });
      setSolutionUnlockedInSession(true);
      const refreshed = await api.getProblem(problem.slug);
      setProblem(refreshed.problem);
    } catch {
      setSolutionUnlockedInSession(true);
    } finally {
      setRecordingSolutionView(false);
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

  const isBlindMock = Boolean(activeSession?.isMockTest && !activeSession.mockFinished);
  const isTimedInterview = Boolean(activeSession?.isTimedInterview);
  const isTimedInterviewActive = Boolean(isTimedInterview && !activeSession?.interviewFinished);
  const isExamLocked = isBlindMock || isTimedInterviewActive;
  const isSolvedCleanly = Boolean(
    (problem.status.mysqlSolved || problem.status.postgresSolved) && !problem.status.needsIndependentRetry
  );
  const canSeeSolutionUnblurred = isSolvedCleanly || solutionUnlockedInSession;

  const currentListItem = allProblems.find((item) => item.slug === problem.slug || item.id === problem.id);
  const activeCourse: CourseLevel =
    currentListItem?.interviewSchema || problem.interviewSchema || courseParam === "interview"
      ? "interview"
      : currentListItem?.isTidyLesson || (courseParam === "faster" && Boolean(currentListItem?.speedLesson))
        ? "faster"
        : problem.difficulty;
  const courseProblems = getCourseProblems(allProblems, activeCourse);
  const courseIdx = courseProblems.findIndex((item) => item.slug === problem.slug || item.id === problem.id);
  const prevCourseProblem = courseIdx > 0 ? courseProblems[courseIdx - 1] : null;
  const nextCourseProblem =
    courseIdx >= 0 && courseIdx < courseProblems.length - 1 ? courseProblems[courseIdx + 1] : null;
  const formatCourseProblemTitle = (item: ProblemListItem) =>
    activeCourse === "faster" && item.speedLesson
      ? `Lesson ${item.speedLesson.order}: ${item.speedLesson.title}`
      : `${item.displayNumber ? `${item.displayNumber}. ` : ""}${item.title}`;

  const navigateSessionItem = (target: NonNullable<typeof sessionItem>) => {
    if (!activeSession) return;
    router.push(`/problems/${target.slug}?session=${activeSession.sessionId}&dialect=${target.suggestedDialect}`);
  };

  const handleFinishMockTest = () => {
    if (!activeSession) return;
    const finished: AdaptiveSession = { ...activeSession, mockFinished: true };
    setActiveSession(finished);
    saveActiveSession(finished);
    setScorecardOpen(true);
  };

  const handleSkipInSession = async () => {
    if (!problem || !activeSession) return;
    void api.recordSkip({ problemId: problem.id, sessionId: activeSession.sessionId }).catch(() => undefined);
    if (nextSessionItem) {
      navigateSessionItem(nextSessionItem);
    } else if (activeSession.isTimedInterview) {
      void finishTimedInterview(false);
    } else if (activeSession.isMockTest) {
      handleFinishMockTest();
    } else {
      clearActiveSession();
      router.push("/");
    }
  };

  return (
    <div className="flex h-[calc(100vh-var(--nav-height))] flex-col overflow-hidden bg-[var(--bg-app)]">
      {/* Timed Interview Strip OR Blind Mock Test Strip OR Adaptive Session Strip */}
      {activeSession && sessionItem && (
        activeSession.isTimedInterview ? (
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-amber-500/35 bg-amber-500/[0.08] px-3 text-xs">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isTimedInterviewActive ? "Timed interview" : "Interview review"}</span>
              </span>

              {/* Countdown Timer */}
              <span
                className={`inline-flex shrink-0 items-center gap-1 rounded border px-2 py-0.5 font-mono text-xs font-semibold ${
                  !isTimedInterviewActive
                    ? "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]"
                    : interviewRemainingSec <= 60
                      ? "border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                      : interviewRemainingSec <= 300
                        ? "border-amber-500/50 bg-amber-500/20 text-amber-800 dark:text-amber-300"
                        : "border-sky-500/40 bg-[var(--bg-panel)] text-sky-700 dark:text-sky-300"
                }`}
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                <span>{formatTimer(interviewRemainingSec)}</span>
              </span>

              {/* Clickable Q1..Q3 Navigator */}
              <div className="flex shrink-0 items-center gap-1">
                {activeSession.items.map((it, i) => {
                  const v = activeSession.mockVerdicts?.[it.problemId];
                  const active = i === sessionIdx;
                  return (
                    <button
                      key={it.problemId}
                      type="button"
                      onClick={() => navigateSessionItem(it)}
                      className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded px-2 font-mono text-xs font-semibold transition-colors ${
                        active
                          ? "bg-sky-700 text-white"
                          : v === "AC"
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : v
                              ? "border border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span>Q{i + 1}</span>
                      {v === "AC" && <Check className="h-3 w-3" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>

              {isTimedInterviewActive && (
                <span className="hidden shrink-0 items-center gap-1 rounded border border-amber-500/30 bg-[var(--bg-panel)] px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300 md:inline-flex">
                  <Lock className="h-3 w-3" aria-hidden="true" /> No hints · No AI Coach
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {nextSessionItem && (
                <button
                  type="button"
                  onClick={() => navigateSessionItem(nextSessionItem)}
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/40"
                >
                  Next Q <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void finishTimedInterview(false)}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-sky-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-sky-600"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeSession.interviewFinished ? "View summary" : "Finish interview"}</span>
              </button>
              <button
                type="button"
                aria-label="Exit timed interview"
                title="Exit timed interview"
                onClick={() => {
                  clearActiveSession();
                  setActiveSession(null);
                }}
                className="ml-0.5 cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : activeSession.isMockTest ? (
          <div className="flex h-10 shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-sky-500/35 bg-sky-500/[0.08] px-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-300">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{isBlindMock ? "Blind mock test" : "Mock test review"}</span>
              </span>

              {/* Clickable Q1..Q5 Navigator */}
              <div className="flex shrink-0 items-center gap-1">
                {activeSession.items.map((it, i) => {
                  const v = activeSession.mockVerdicts?.[it.problemId];
                  const active = i === sessionIdx;
                  return (
                    <button
                      key={it.problemId}
                      type="button"
                      onClick={() => navigateSessionItem(it)}
                      className={`inline-flex h-6 cursor-pointer items-center gap-1 rounded px-2 font-mono text-xs font-semibold transition-colors ${
                        active
                          ? "bg-sky-700 text-white"
                          : v === "AC"
                            ? "border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : v
                              ? "border border-rose-500/40 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                              : "border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      <span>Q{i + 1}</span>
                      {v === "AC" && <Check className="h-3 w-3" aria-hidden="true" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {nextSessionItem && (
                <button
                  type="button"
                  onClick={() => navigateSessionItem(nextSessionItem)}
                  className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/40"
                >
                  Next Q <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={handleFinishMockTest}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-sky-700 px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-sky-600"
              >
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{activeSession.mockFinished ? "View scorecard" : "Finish & grade"}</span>
              </button>
              <button
                type="button"
                aria-label="Exit mock test"
                title="Exit mock test"
                onClick={() => {
                  clearActiveSession();
                  setActiveSession(null);
                }}
                className="ml-0.5 cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
        <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-emerald-500/25 bg-emerald-500/[0.08] px-3 text-xs">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Practice session ({sessionIdx + 1}/{activeSession.items.length})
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
              className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev
            </button>
            <button
              type="button"
              onClick={() => void handleSkipInSession()}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-xs font-medium text-amber-800 hover:bg-amber-500/10 dark:text-amber-300"
            >
              <SkipForward className="h-3 w-3" aria-hidden="true" /> Skip
            </button>
            {nextSessionItem ? (
              <button
                type="button"
                onClick={() => navigateSessionItem(nextSessionItem)}
                className="inline-flex cursor-pointer items-center gap-0.5 rounded bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                Next <ChevronRight className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  clearActiveSession();
                  router.push("/");
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white hover:bg-emerald-600"
              >
                Finish session
              </button>
            )}
            <button
              type="button"
              aria-label="Exit practice session"
              title="Exit practice session"
              onClick={() => {
                clearActiveSession();
                setActiveSession(null);
              }}
              className="ml-1 cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
        )
      )}

      {/* Compact 44px Workbench Action Bar */}
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            aria-label="Back to Dashboard"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
          {!activeSession && (
            <div className="inline-flex shrink-0 items-center rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <button
                type="button"
                onClick={() => setCourseDrawerOpen(true)}
                className="inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-l px-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)]"
                title={`Browse lessons in ${COURSE_SHORT_LABEL[activeCourse]}`}
              >
                <List className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Problem list</span>
              </button>
              <div className="h-4 w-px bg-[var(--border-subtle)]" />
              <button
                type="button"
                disabled={!prevCourseProblem}
                onClick={() =>
                  prevCourseProblem &&
                  router.push(buildWorkspaceProblemHref(prevCourseProblem.slug, activeCourse, dialect))
                }
                title={
                  prevCourseProblem
                    ? `Previous: ${formatCourseProblemTitle(prevCourseProblem)}`
                    : "First lesson in this course"
                }
                aria-label="Previous problem"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <div className="h-4 w-px bg-[var(--border-subtle)]" />
              <button
                type="button"
                disabled={!nextCourseProblem}
                onClick={() =>
                  nextCourseProblem &&
                  router.push(buildWorkspaceProblemHref(nextCourseProblem.slug, activeCourse, dialect))
                }
                title={
                  nextCourseProblem
                    ? `Next: ${formatCourseProblemTitle(nextCourseProblem)}`
                    : "Last lesson in this course"
                }
                aria-label="Next problem"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-r text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <span className="hidden truncate text-xs font-semibold text-[var(--text-primary)] md:inline">
            {isExamLocked
              ? `Q${sessionIdx + 1}. ${problem.title}`
              : problem.displayNumber
                ? `${problem.displayNumber}. ${problem.title}`
                : problem.title}
          </span>
          {!isExamLocked && (
            <div className="hidden 2xl:block">
              <DialectBadges
                mysqlSolved={problem.status.mysqlSolved}
                postgresSolved={problem.status.postgresSolved}
              />
            </div>
          )}
        </div>

        {/* Right: Focus Mode + Dialect Switcher + Timer + Run / Submit */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setFocusMode((v) => !v)}
            aria-pressed={focusMode}
            title={focusMode ? "Exit focus mode (show top navigation)" : "Focus mode (hide top navigation)"}
            className={`hidden h-7 cursor-pointer items-center gap-1 rounded border px-2 text-xs font-medium transition-colors md:inline-flex ${
              focusMode
                ? "border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            {focusMode ? (
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{focusMode ? "Exit focus" : "Focus"}</span>
          </button>

          {/* Dialect Toggle */}
          <div className="inline-flex rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setDialect("mysql")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-sm px-2 py-0.5 font-medium transition-colors ${
                dialect === "mysql"
                  ? "bg-[var(--bg-panel)] text-amber-800 dark:text-amber-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>MySQL</span>
              {problem.status.mysqlSolved && <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={() => setDialect("postgres")}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-sm px-2 py-0.5 font-medium transition-colors ${
                dialect === "postgres"
                  ? "bg-[var(--bg-panel)] text-sky-700 dark:text-sky-300"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>PG 16</span>
              {problem.status.postgresSolved && <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />}
            </button>
          </div>

          {!isTimedInterviewActive && (
            <button
              type="button"
              onClick={toggleTimer}
              aria-label={timerEnabled ? "Turn off timer" : "Turn on timer"}
              title={timerEnabled ? "Click to hide & turn off timer" : "Timer is off — click to turn on"}
              className={`hidden h-7 cursor-pointer items-center gap-1 rounded border text-xs transition-colors sm:inline-flex ${
                timerEnabled
                  ? "border-sky-500/40 bg-sky-500/10 px-2 font-mono text-sky-700 hover:bg-sky-500/15 dark:text-sky-300"
                  : "w-7 justify-center border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {timerEnabled && <span>{formatTimer(elapsedSec)}</span>}
            </button>
          )}

          <button
            type="button"
            disabled={grading}
            onClick={() => void handleRun()}
            title="Run public test cases (Ctrl/Cmd + Enter)"
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] disabled:opacity-50"
          >
            {grading && gradingMode === "run" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
            )}
            <span>Run</span>
          </button>

          <button
            type="button"
            disabled={grading}
            onClick={() => void handleSubmit()}
            title="Submit against all public + hidden edge-case tests (Ctrl/Cmd + Shift + Enter)"
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-600 disabled:opacity-50"
          >
            {grading && gradingMode === "submit" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Submit</span>
          </button>
        </div>
      </div>

      {/* Mobile Pane Switcher (< 1024px) */}
      <div
        role="tablist"
        aria-label="Workspace panes"
        className="grid shrink-0 grid-cols-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] text-xs lg:hidden"
      >
        {(
          [
            { id: "left", label: "Problem" },
            { id: "editor", label: "SQL Editor" },
            {
              id: "results",
              label: gradeResult ? `Result (${gradeResult.verdict})` : "Results",
            },
          ] as const
        ).map((tab) => {
          const active = mobilePane === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setMobilePane(tab.id)}
              className={`cursor-pointer border-b-2 py-2.5 font-medium transition-colors ${
                active
                  ? "border-sky-500 text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-muted)]"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Main Split-Pane Area */}
      <div ref={containerRef} className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT PANE */}
        <style>{`@media (min-width: 1024px) { #stg-left-pane { width: ${leftWidthPct}%; } }`}</style>
        <section
          id="stg-left-pane"
          className={`${
            mobilePane === "left" ? "flex flex-1" : "hidden"
          } min-h-0 min-w-0 shrink-0 flex-col overflow-hidden bg-[var(--bg-panel)] lg:flex lg:flex-none lg:border-r lg:border-[var(--border-subtle)]`}
        >
          <div className="flex h-full min-w-0 flex-col">
            {/* Left Underline Tab Header */}
            <div className="flex h-9 shrink-0 items-stretch gap-1 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 text-xs">
              <TabButton
                active={leftTab === "description"}
                onClick={() => setLeftTab("description")}
                icon={<BookOpen className="h-3.5 w-3.5" aria-hidden="true" />}
                label="Description"
              />
              <TabButton
                active={leftTab === "schema"}
                onClick={() => setLeftTab("schema")}
                icon={<Database className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />}
                label={
                  problem.schemaMetadata.tables.length >= 6
                    ? `Schema (${problem.schemaMetadata.tables.length})`
                    : "Schema"
                }
              />
              <TabButton
                active={leftTab === "solution"}
                onClick={() => {
                  setLeftTab("solution");
                  void handleLoadSolution();
                }}
                icon={<Code2 className="h-3.5 w-3.5" aria-hidden="true" />}
                label="Solution"
              />
              <TabButton
                active={leftTab === "submissions"}
                onClick={() => setLeftTab("submissions")}
                icon={<History className="h-3.5 w-3.5" aria-hidden="true" />}
                label={`History (${submissions.length})`}
              />
              <TabButton
                active={leftTab === "coach"}
                onClick={() => setLeftTab("coach")}
                icon={<Sparkles className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />}
                label="AI Coach"
              />
            </div>

            {/* Left Tab Content */}
            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
              {leftTab === "description" && (
                <LeetCodeProblemDescription
                  problem={problem}
                  dialect={dialect}
                  examples={examples}
                  onOpenCoach={() => setLeftTab("coach")}
                  onOpenSchema={() => setLeftTab("schema")}
                  blindMode={isExamLocked}
                  blindQuestionIndex={sessionIdx >= 0 ? sessionIdx : undefined}
                />
              )}

              {leftTab === "schema" && (
                <SchemaExplorer
                  schemaMetadata={problem.schemaMetadata}
                  ddl={problem.ddl}
                  dialect={dialect}
                  onInsertIdentifier={(id) =>
                    handleSqlChange(sqlByDialect[dialect] ? `${sqlByDialect[dialect]} ${id}` : id)
                  }
                />
              )}

              {leftTab === "coach" && (
                isExamLocked ? (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/[0.06] p-6 text-center text-xs">
                    <Lock className="mx-auto mb-2 h-6 w-6 text-amber-500" aria-hidden="true" />
                    <div className="font-semibold text-[var(--text-primary)]">
                      {isTimedInterviewActive
                        ? "Hints and AI Coach are locked during timed interview"
                        : "AI Coach is locked during mock test"}
                    </div>
                    <p className="mt-1.5 text-[var(--text-secondary)]">
                      {isTimedInterviewActive ? (
                        <>
                          Solve the 3 interview questions on your own before the timer ends, or click{" "}
                          <strong className="text-[var(--text-primary)]">Finish interview</strong> above to review.
                        </>
                      ) : (
                        <>
                          Complete your 5 questions and click{" "}
                          <strong className="text-[var(--text-primary)]">Finish &amp; grade</strong> above to unlock coaching and solutions.
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <AiCoachPanel
                    key={problem.id}
                    problem={problem}
                    dialect={dialect}
                    currentSql={sqlByDialect[dialect]}
                    lastResult={gradeResult}
                    unlockedHintTier={unlockedHintTier}
                    onHintTierUsed={(tier) => setUnlockedHintTier((prev) => (tier > prev ? tier : prev))}
                  />
                )
              )}

              {leftTab === "submissions" && (
                <div className="space-y-2.5">
                  {submissions.length === 0 ? (
                    <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-6 text-center text-xs text-[var(--text-muted)]">
                      No submissions yet for this problem. Hit <strong>Submit</strong> to evaluate against all hidden edge cases.
                    </div>
                  ) : (
                    submissions.map((sub) => (
                      <div
                        key={sub.eventId}
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <VerdictBadge verdict={sub.verdict} />
                            <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-xs">
                              {sub.dialect === "mysql" ? "MySQL 8" : "PG 16"}
                            </span>
                            <span className="font-mono text-[var(--text-secondary)]">
                              {sub.passedTests}/{sub.totalTests} tests · {sub.execTimeMs}ms
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-[var(--text-muted)]">
                              {new Date(sub.ts).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setDialect(sub.dialect);
                                handleSqlChange(sub.sql);
                                setMobilePane("editor");
                              }}
                              className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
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
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 text-xs font-medium text-rose-700 dark:text-rose-300"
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
                isExamLocked ? (
                  <div className="rounded-md border border-amber-500/30 bg-amber-500/[0.06] p-6 text-center text-xs">
                    <Lock className="mx-auto mb-2 h-6 w-6 text-amber-500" aria-hidden="true" />
                    <div className="font-semibold text-[var(--text-primary)]">
                      {isTimedInterviewActive
                        ? "Solution is locked during timed interview"
                        : "Solution is locked during mock test"}
                    </div>
                    <p className="mt-1.5 text-[var(--text-secondary)]">
                      {isTimedInterviewActive ? (
                        <>
                          Work through your 3 questions under the 30-minute timer, then click{" "}
                          <strong className="text-[var(--text-primary)]">Finish interview</strong> to unlock all solutions.
                        </>
                      ) : (
                        <>
                          Solve as many of the 5 questions as you can on your own, then click{" "}
                          <strong className="text-[var(--text-primary)]">Finish &amp; grade</strong> to unlock all solutions.
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="relative space-y-4">
                    {loadingSolution ? (
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading verified reference solutions...
                      </div>
                    ) : solution ? (
                      <>
                        {!canSeeSolutionUnblurred && (
                          <div className="absolute inset-0 z-10 flex items-start justify-center pt-10">
                            <div className="mx-4 max-w-sm space-y-3 rounded-2xl border border-amber-500/40 bg-[var(--bg-panel)]/95 p-5 text-center shadow-xl backdrop-blur-xs">
                              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                <Lock className="h-5 w-5" />
                              </div>
                              <div className="space-y-1">
                                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                  Reveal Reference Solution?
                                </h3>
                                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                                  You haven&apos;t solved this problem independently yet. Viewing the solution will flag it as{" "}
                                  <strong className="text-amber-700 dark:text-amber-300">
                                    Viewed Solution · Needs Retry
                                  </strong>{" "}
                                  so you&apos;ll be reminded to solve it again without peeking.
                                </p>
                              </div>
                              <div className="flex items-center justify-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setLeftTab("description")}
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  Keep Trying
                                </button>
                                <button
                                  type="button"
                                  disabled={recordingSolutionView}
                                  onClick={() => void handleRevealSolution()}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50"
                                >
                                  {recordingSolutionView ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Eye className="h-3.5 w-3.5" />
                                  )}
                                  <span>Yes, Show Solution</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        <div
                          className={`space-y-4 transition ${
                            !canSeeSolutionUnblurred ? "pointer-events-none select-none blur-md opacity-60" : ""
                          }`}
                        >
                          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
                            <div className="mb-1.5 text-xs font-semibold text-[var(--text-primary)]">
                              Explanation
                            </div>
                            <MarkdownView content={solution.explanationMd} />
                          </div>
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                                Reference · MySQL 8.0
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDialect("mysql");
                                  handleSqlChange(solution.mysqlSql);
                                  setMobilePane("editor");
                                }}
                                className="cursor-pointer text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                              >
                                Copy to editor
                              </button>
                            </div>
                            <pre className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-editor)] p-3 font-mono text-xs text-[var(--text-primary)]">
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
                                  setMobilePane("editor");
                                }}
                                className="cursor-pointer text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
                              >
                                Copy to editor
                              </button>
                            </div>
                            <pre className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-editor)] p-3 font-mono text-xs text-[var(--text-primary)]">
                              <code>{solution.postgresSql}</code>
                            </pre>
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                )
              )}
            </div>
          </div>
        </section>

        {/* Horizontal Resize Handle (Desktop) */}
        <div
          onMouseDown={startHorizontalDrag}
          title="Drag to resize panes"
          className="hidden w-1 shrink-0 cursor-col-resize bg-transparent transition-colors hover:bg-sky-500/40 lg:block"
        />

        {/* RIGHT PANE: Top Editor + Bottom Results */}
        <section
          ref={rightPaneRef}
          className={`${
            mobilePane === "left" ? "hidden" : "flex"
          } min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:flex`}
        >
          {/* Top: Monaco SQL Editor */}
          <div
            style={{
              height: resultCollapsed ? undefined : `${editorHeightPct}%`,
            }}
            className={`${
              mobilePane === "editor" ? "flex-1" : "hidden lg:block"
            } ${resultCollapsed ? "lg:flex-1" : "lg:shrink-0"} min-h-[180px] min-w-0 overflow-hidden`}
          >
            <SqlEditor
              value={sqlByDialect[dialect]}
              onChange={handleSqlChange}
              dialect={dialect}
              schema={problem.schemaMetadata}
              onRun={() => void handleRun()}
              onSubmit={() => void handleSubmit()}
              onSaveDraft={() => void handleSaveDraft()}
              onClear={() => void handleClear()}
              saveStatus={saveStatus}
            />
          </div>

          {/* Vertical Resize Handle (Desktop, hidden when results collapsed) */}
          {!resultCollapsed && (
            <div
              onMouseDown={startVerticalDrag}
              title="Drag to resize editor / result pane"
              className="hidden h-1 shrink-0 cursor-row-resize border-y border-[var(--border-subtle)] bg-[var(--bg-app)] transition-colors hover:bg-sky-500/40 lg:block"
            />
          )}

          {/* Bottom: Testcase / Test Result / Explain Plan */}
          <div
            className={`${
              mobilePane === "results" ? "flex flex-1" : "hidden lg:flex"
            } ${resultCollapsed ? "lg:shrink-0 lg:flex-none" : "lg:flex-1"} min-h-0 min-w-0 flex-col overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:border-t-0`}
          >
            <div className="flex h-9 shrink-0 items-stretch justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 text-xs">
              <div className="flex items-stretch gap-1 overflow-x-auto">
                <TabButton
                  active={bottomTab === "testcase"}
                  onClick={() => {
                    setBottomTab("testcase");
                    setResultCollapsed(false);
                  }}
                  icon={<TableProperties className="h-3.5 w-3.5" aria-hidden="true" />}
                  label={`Testcase (${problem.publicTestCases.length})`}
                />
                <TabButton
                  active={bottomTab === "result"}
                  onClick={() => {
                    setBottomTab("result");
                    setResultCollapsed(false);
                  }}
                  icon={
                    gradeResult?.verdict === "AC" ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                    ) : gradeResult ? (
                      <XCircle className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                    ) : (
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    )
                  }
                  label="Test result"
                />
                <TabButton
                  active={bottomTab === "explain"}
                  onClick={() => {
                    setBottomTab("explain");
                    setResultCollapsed(false);
                  }}
                  icon={<Activity className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />}
                  label="Explain plan"
                />
              </div>

              <div className="flex shrink-0 items-center gap-2 pr-1">
                {gradeResult && (
                  <div className="flex items-center gap-2">
                    <VerdictBadge verdict={gradeResult.verdict} />
                    <span className="hidden font-mono text-xs text-[var(--text-muted)] sm:inline">
                      {gradeResult.passedTests}/{gradeResult.totalTests} · {gradeResult.totalExecTimeMs}ms
                    </span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setResultCollapsed((v) => !v)}
                  aria-label={resultCollapsed ? "Expand result panel" : "Collapse result panel"}
                  title={resultCollapsed ? "Expand result panel" : "Collapse result panel to maximize editor"}
                  className="hidden h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] lg:inline-flex"
                >
                  {resultCollapsed ? (
                    <>
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Expand</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Collapse</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className={`${resultCollapsed ? "lg:hidden" : ""} min-h-0 flex-1 overflow-y-auto p-3.5`}>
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
                            className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600 disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" aria-hidden="true" /> Run custom case
                          </button>
                        </div>
                      </div>
                      <textarea
                        aria-label="Custom SQL seed"
                        value={customSeed}
                        onChange={(e) => setCustomSeed(e.target.value)}
                        rows={6}
                        spellCheck={false}
                        placeholder="INSERT INTO … VALUES (…); (Leave empty to test empty-table edge case)"
                        className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)] focus:border-sky-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70"
                      />
                    </div>
                  ) : (
                    activePublicTest && (
                      <div className="space-y-2">
                        {activePublicTest.description && (
                          <p className="text-xs text-[var(--text-secondary)]">{activePublicTest.description}</p>
                        )}
                        <div>
                          <div className="mb-1 text-xs font-semibold text-[var(--text-muted)]">
                            Seed data ({dialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"})
                          </div>
                          <pre className="overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs text-[var(--text-primary)]">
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
                      <Loader2 className="h-4 w-4 animate-spin text-sky-500" aria-hidden="true" />
                      Executing on real {dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"} sandbox…
                      {gradingMode === "submit" && problem.hasSpeedCheck && " Then the speed check on big data (a few seconds)."}
                    </div>
                  ) : gradeError ? (
                    <div role="alert" className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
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
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs">
                          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span className="font-semibold">
                              All {gradeResult.totalTests} public &amp; hidden edge-case tests passed on{" "}
                              {dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"}!
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {!isExamLocked && (
                              <button
                                type="button"
                                onClick={() => setLeftTab("coach")}
                                className="cursor-pointer rounded border border-emerald-500/40 bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-300"
                              >
                                AI code review
                              </button>
                            )}
                            {((dialect === "mysql" && !problem.status.postgresSolved) ||
                              (dialect === "postgres" && !problem.status.mysqlSolved)) && (
                              <button
                                type="button"
                                onClick={() => setDialect(dialect === "mysql" ? "postgres" : "mysql")}
                                className="cursor-pointer rounded bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-600"
                              >
                                Dual-dialect challenge: switch to{" "}
                                {dialect === "mysql" ? "PostgreSQL 16" : "MySQL 8"} →
                              </button>
                            )}
                            {!activeSession && nextCourseProblem && (
                              <Link
                                href={buildWorkspaceProblemHref(nextCourseProblem.slug, activeCourse, dialect)}
                                className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-600"
                              >
                                Next problem <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                              </Link>
                            )}
                          </div>
                        </div>
                      )}

                      {gradeResult.verdict === "AC" && gradeResult.mode === "submit" && (
                        <QualityFeedback result={gradeResult} />
                      )}

                      {gradeResult.verdict === "AC" && gradeResult.mode === "submit" && !isExamLocked && (
                        <ExplainAnswerCard
                          key={`${problem.id}-${dialect}-${gradeResult.totalExecTimeMs}`}
                          problemId={problem.id}
                          dialect={dialect}
                          userSql={sqlByDialect[dialect]}
                        />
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

                      {/* Active Test Case Details, Automatic Edge-Case Diagnosis & Cell Diff */}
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
                          </div>

                          {activeResultTest.errorMessage && (
                            <pre className="overflow-x-auto rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs text-rose-700 dark:text-rose-300">
                              {activeResultTest.errorMessage}
                            </pre>
                          )}

                          {/* What happened first (your rows vs expected rows), then why. */}
                          {activeResultTest.diff?.comparison ? (
                            <ResultComparisonView comparison={activeResultTest.diff.comparison} />
                          ) : (
                            activeResultTest.diff && <CellDiffTable diff={activeResultTest.diff} />
                          )}

                          {activeResultTest.verdict !== "AC" && !isExamLocked && (
                            <FailureDiagnosisBox
                              problemId={problem.id}
                              testResult={activeResultTest}
                              userSql={sqlByDialect[dialect]}
                              dialect={dialect}
                              orderSensitive={problem.gradingRules.orderSensitive}
                              onAskAiCoach={() => setLeftTab("coach")}
                            />
                          )}

                          {/* Input Tables Preview (Public failed tests open by default; Hidden tests stay collapsed to train edge-case thinking) */}
                          {activeResultTest.inputPreview && Object.keys(activeResultTest.inputPreview).length > 0 && (
                            <details
                              key={`${activeResultTest.testCaseId}-${activeResultTest.verdict}`}
                              open={activeResultTest.verdict !== "AC" && activeResultTest.visibility === "public"}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs"
                            >
                              <summary className="cursor-pointer font-semibold text-[var(--text-secondary)]">
                                {activeResultTest.visibility === "hidden"
                                  ? `Hidden Edge-Case Input (click to reveal: ${Object.keys(activeResultTest.inputPreview).join(", ")})`
                                  : `Input Tables for This Test (${Object.keys(activeResultTest.inputPreview).join(", ")})`}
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

      {!activeSession && (
        <CourseProblemDrawer
          open={courseDrawerOpen}
          onClose={() => setCourseDrawerOpen(false)}
          currentSlug={problem.slug}
          currentCourse={activeCourse}
          dialect={dialect}
          problems={allProblems}
          loading={loadingProblems}
        />
      )}

      {activeSession?.isMockTest && (
        <MockTestScorecardModal
          open={scorecardOpen}
          session={activeSession}
          onClose={() => setScorecardOpen(false)}
          onExitTest={() => {
            clearActiveSession();
            setActiveSession(null);
            setScorecardOpen(false);
          }}
        />
      )}

      {activeSession?.isTimedInterview && (
        <TimedInterviewSummaryModal
          open={interviewModalOpen}
          session={activeSession}
          totalTimeSec={interviewTotalElapsedSec}
          saving={savingInterview}
          savedToProfile={Boolean(activeSession.interviewSaved)}
          onClose={() => setInterviewModalOpen(false)}
          onExitInterview={() => {
            clearActiveSession();
            setActiveSession(null);
            setInterviewModalOpen(false);
          }}
        />
      )}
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
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 px-2.5 text-xs font-medium transition-colors ${
        active
          ? "border-sky-500 text-[var(--text-primary)]"
          : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}
