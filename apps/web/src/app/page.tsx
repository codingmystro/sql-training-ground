"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Database,
  Download,
  Eye,
  Flame,
  GraduationCap,
  Layers,
  Loader2,
  Lock,
  MessageSquareText,
  Play,
  Shuffle,
  Tag,
  Timer,
} from "lucide-react";
import { api } from "@/lib/api";
import { saveActiveSession } from "@/lib/session-storage";
import type {
  DashboardResponse,
  Difficulty,
  InterviewHistorySummary,
  ProblemListItem,
  PublicBusinessCaseSummary,
  SkillGroupId,
} from "@/lib/types";
import { DifficultyBadge, VerdictBadge } from "@/components/Badges";

type DashboardMode = "courses" | "mock_test" | "topics";
type CourseLevel = "easy" | "medium" | "hard" | "faster" | "interview";

const COURSE_META: Array<{
  level: CourseLevel;
  index: string;
  step: string;
  name: string;
  tagline: string;
  barColor: string;
  activeBorder: string;
  activeText: string;
}> = [
  {
    level: "easy",
    index: "01",
    step: "Course 1",
    name: "Beginner",
    tagline: "Warm-up 1-table SELECT/WHERE, DISTINCT, NULL logic, GROUP BY/HAVING & basic LEFT JOIN.",
    barColor: "bg-emerald-500",
    activeBorder: "border-emerald-500",
    activeText: "text-emerald-700 dark:text-emerald-400",
  },
  {
    level: "medium",
    index: "02",
    step: "Course 2",
    name: "Intermediate",
    tagline: "SQL 50 interview traps: Anti-Join (NOT EXISTS), ON vs WHERE, subqueries, window ranking & dates.",
    barColor: "bg-amber-500",
    activeBorder: "border-amber-500",
    activeText: "text-amber-700 dark:text-amber-400",
  },
  {
    level: "hard",
    index: "03",
    step: "Course 3",
    name: "Advanced",
    tagline: "Senior SQL: rolling window frames, median, gaps & islands, cohorts, funnels, recursive CTE & JSON.",
    barColor: "bg-rose-500",
    activeBorder: "border-rose-500",
    activeText: "text-rose-700 dark:text-rose-400",
  },
  {
    level: "faster",
    index: "04",
    step: "Course 4",
    name: "Faster & Cleaner",
    tagline: "Same answer, less work: index-friendly filters, one-pass joins and windows on big hidden data.",
    barColor: "bg-sky-500",
    activeBorder: "border-sky-500",
    activeText: "text-sky-700 dark:text-sky-400",
  },
  {
    level: "interview",
    index: "05",
    step: "Course 5",
    name: "Interview Ready",
    tagline:
      "30-min timed interviews (no hints), Explain Your Answer, 4 open-ended business cases & 16-table ShopPulse database.",
    barColor: "bg-sky-500",
    activeBorder: "border-sky-500",
    activeText: "text-sky-700 dark:text-sky-400",
  },
];

/** Lessons of a course, in teaching order. */
function courseItems(problems: ProblemListItem[], level: CourseLevel): ProblemListItem[] {
  if (level === "faster") {
    return problems
      .filter((p) => p.speedLesson)
      .sort((a, b) => (a.speedLesson?.order ?? 0) - (b.speedLesson?.order ?? 0));
  }
  if (level === "interview") {
    return problems
      .filter((p) => Boolean(p.interviewSchema))
      .sort((a, b) => (a.interviewSchema?.order ?? 0) - (b.interviewSchema?.order ?? 0));
  }
  return problems.filter((p) => p.difficulty === level && !p.isTidyLesson && !p.interviewSchema);
}

/** A lesson is done when solved without peeking; in Course 4 the answer must also be fast. */
function lessonDone(p: ProblemListItem, level: CourseLevel): boolean {
  if (p.status.needsIndependentRetry) return false;
  if (level === "faster") {
    return p.isTidyLesson
      ? Boolean(p.status.mysqlNeat || p.status.postgresNeat)
      : Boolean(p.status.mysqlFast || p.status.postgresFast);
  }
  return p.status.mysqlSolved || p.status.postgresSolved;
}

const TOPIC_BUCKETS: Array<{
  id: string;
  label: string;
  desc: string;
  groups: SkillGroupId[];
}> = [
  {
    id: "filtering_null",
    label: "Filtering, Dates & NULL Logic",
    desc: "WHERE precedence, 3-valued NULL logic, LIKE/regex & timestamp boundaries",
    groups: ["filtering_null"],
  },
  {
    id: "joins_sets",
    label: "Joins, Anti-Join & Sets",
    desc: "LEFT JOIN ON vs WHERE, NOT EXISTS, self-joins, fan-out dedup & UNION ALL",
    groups: ["joins_sets"],
  },
  {
    id: "aggregation",
    label: "Aggregation & Grouping",
    desc: "GROUP BY vs HAVING, conditional CASE SUM, division by zero & NULL aggregates",
    groups: ["aggregation"],
  },
  {
    id: "subqueries_cte",
    label: "Subqueries & Multi-Step CTEs",
    desc: "Correlated subqueries, EXISTS vs IN traps & clean CTE pipelines",
    groups: ["subqueries_cte"],
  },
  {
    id: "windows",
    label: "Window Functions",
    desc: "ROW_NUMBER/DENSE_RANK ties, running totals, ROWS vs RANGE frames, LAG/LEAD & Median",
    groups: ["core_window", "advanced_window"],
  },
  {
    id: "intervals_funnels",
    label: "Streaks, Intervals, Cohorts & Funnels",
    desc: "Gaps & islands, overlapping intervals, date spine fill, retention & peak concurrency",
    groups: ["classic_hard"],
  },
  {
    id: "recursive_cte",
    label: "Recursive CTEs & Graphs",
    desc: "Org chart rollups, cycle-safe graph traversal & missing-number series generation",
    groups: ["recursive_cte"],
  },
  {
    id: "json_pivot_opt",
    label: "Pivoting, JSON & Optimization",
    desc: "Conditional pivoting, JSON extraction & index-friendly sargable predicates",
    groups: ["reshaping_json", "optimization"],
  },
];

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [problems, setProblems] = useState<ProblemListItem[]>([]);
  const [businessCases, setBusinessCases] = useState<PublicBusinessCaseSummary[]>([]);
  const [interviewHistory, setInterviewHistory] = useState<InterviewHistorySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<DashboardMode>("courses");
  const [selectedCourse, setSelectedCourse] = useState<CourseLevel>("easy");
  const [selectedTopicId, setSelectedTopicId] = useState<string>(TOPIC_BUCKETS[0]!.id);
  const [mockMix, setMockMix] = useState<"full" | "foundation" | "advanced">("full");
  const [startingMock, setStartingMock] = useState(false);
  const [startingInterview, setStartingInterview] = useState(false);
  const [exportingReport, setExportingReport] = useState<"download" | "copy" | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [chapterOverrides, setChapterOverrides] = useState<Record<string, boolean>>({});
  const [allChaptersOpen, setAllChaptersOpen] = useState(false);

  useEffect(() => {
    setChapterOverrides({});
    setAllChaptersOpen(false);
  }, [selectedCourse]);

  useEffect(() => {
    Promise.all([
      api.getDashboard(),
      api.getProblems(),
      api.getBusinessCases().catch(() => ({ items: [] as PublicBusinessCaseSummary[], total: 0 })),
      api.getProfile().catch(() => null),
    ])
      .then(([dash, probRes, casesRes, profileRes]) => {
        setData(dash);
        setProblems(probRes.items);
        setBusinessCases(casesRes.items);
        setInterviewHistory(profileRes?.interviewHistory ?? null);
        // Auto-select the lowest course level that still has unsolved / retry problems
        const hasEasyPending = probRes.items.some(
          (p) =>
            p.difficulty === "easy" &&
            !p.interviewSchema &&
            (!(p.status.mysqlSolved || p.status.postgresSolved) || p.status.needsIndependentRetry)
        );
        const hasMedPending = probRes.items.some(
          (p) =>
            p.difficulty === "medium" &&
            !p.interviewSchema &&
            (!(p.status.mysqlSolved || p.status.postgresSolved) || p.status.needsIndependentRetry)
        );
        const hasHardPending = probRes.items.some(
          (p) =>
            p.difficulty === "hard" &&
            !p.interviewSchema &&
            (!(p.status.mysqlSolved || p.status.postgresSolved) || p.status.needsIndependentRetry)
        );
        if (hasEasyPending) setSelectedCourse("easy");
        else if (hasMedPending) setSelectedCourse("medium");
        else if (hasHardPending) setSelectedCourse("hard");
        else setSelectedCourse("interview");
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const groupLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data?.skillMastery ?? []) map.set(s.group, s.groupLabel);
    return map;
  }, [data]);

  const skillMetaById = useMemo(() => {
    const map = new Map<string, { name: string; group: SkillGroupId }>();
    if (data) {
      for (const s of data.skillMastery) {
        map.set(s.skillId, { name: s.name, group: s.group });
      }
    }
    return map;
  }, [data]);

  const handleStartMockTest = async (mixOverride?: "full" | "foundation" | "advanced") => {
    setStartingMock(true);
    try {
      const session = await api.createMockTest({ mix: mixOverride ?? mockMix, count: 5 });
      if (session.items.length > 0) {
        saveActiveSession(session);
        const first = session.items[0]!;
        router.push(`/problems/${first.slug}?session=${session.sessionId}&dialect=mysql`);
      }
    } finally {
      setStartingMock(false);
    }
  };

  const handleStartTimedInterview = async () => {
    setStartingInterview(true);
    try {
      const session = await api.createTimedInterview({ count: 3, timeLimitSec: 1800 });
      if (session.items.length > 0) {
        const started = { ...session, interviewStartedAt: new Date().toISOString() };
        saveActiveSession(started);
        const first = started.items[0]!;
        router.push(`/problems/${first.slug}?session=${started.sessionId}&dialect=${first.suggestedDialect}`);
      }
    } finally {
      setStartingInterview(false);
    }
  };

  const handleDownloadWeaknessReport = async () => {
    setExportingReport("download");
    setReportError(null);
    try {
      const { markdown, filename } = await api.getWeaknessReportMd();
      const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setReportError((err as Error).message);
    } finally {
      setExportingReport(null);
    }
  };

  const handleCopyWeaknessReport = async () => {
    setExportingReport("copy");
    setReportError(null);
    try {
      const { markdown } = await api.getWeaknessReportMd();
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdown);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = markdown;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand("copy");
        textarea.remove();
      }
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2000);
    } catch (err) {
      setReportError((err as Error).message);
    } finally {
      setExportingReport(null);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading dashboard">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
          <div className="h-7 w-64 animate-pulse rounded bg-[var(--bg-elevated)]" />
          <div className="h-7 w-72 animate-pulse rounded bg-[var(--bg-elevated)]" />
        </div>
        <div className="flex gap-4 border-b border-[var(--border-subtle)] pb-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-8 w-32 animate-pulse rounded bg-[var(--bg-elevated)]" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-96 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-8" />
          <div className="h-64 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-4" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-md border border-rose-500/35 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300">
          Could not connect to API server: {error || "Unknown error"}. Make sure the app is running.
        </div>
      </div>
    );
  }

  const cleanlySolvedCount = problems.filter(
    (p) => (p.status.mysqlSolved || p.status.postgresSolved) && !p.status.needsIndependentRetry
  ).length;
  const solvedPct = problems.length > 0 ? Math.round((cleanlySolvedCount / problems.length) * 100) : 0;

  // Problems flagged as needing independent retry (viewed solution) or repeatedly failed
  const needsRetryProblems = problems.filter(
    (p) =>
      p.status.needsIndependentRetry ||
      (!(p.status.mysqlSolved || p.status.postgresSolved) && p.status.attempts >= 2)
  );

  const courseStats = COURSE_META.map((c) => {
    const items = courseItems(problems, c.level).filter((p) => p.source === "curated");
    const isInterviewCourse = c.level === "interview";
    const solvedProblems = items.filter((p) => lessonDone(p, c.level)).length;
    const solvedCases = isInterviewCourse ? businessCases.filter((bc) => bc.completed).length : 0;
    const totalCount = isInterviewCourse ? items.length + businessCases.length : items.length;
    const done = isInterviewCourse ? solvedProblems + solvedCases : solvedProblems;
    const pct = totalCount > 0 ? Math.round((done / totalCount) * 100) : 0;
    const nextLesson = items.find((p) => !lessonDone(p, c.level)) ?? items[0];
    return { meta: c, items, totalCount, done, pct, nextLesson };
  });

  const activeCourseStat = courseStats.find((s) => s.meta.level === selectedCourse) ?? courseStats[0]!;
  const courseProblems = courseItems(problems, selectedCourse);

  // Chapters = one per skill group, in the order the course first reaches it. Groups with a
  // single lesson are pooled into a final "More topics" chapter so the list stays short.
  const isDone = (p: ProblemListItem) => lessonDone(p, selectedCourse);
  const byGroup = new Map<string, ProblemListItem[]>();
  if (selectedCourse === "faster") {
    byGroup.set("faster_speed", courseProblems.filter((p) => !p.isTidyLesson));
    const tidy = courseProblems.filter((p) => p.isTidyLesson);
    if (tidy.length > 0) byGroup.set("faster_tidy", tidy);
  }
  for (const p of selectedCourse === "faster" ? [] : courseProblems) {
    const group = skillMetaById.get(p.primarySkill)?.group ?? "other";
    const list = byGroup.get(group) ?? [];
    list.push(p);
    byGroup.set(group, list);
  }
  const courseChapters: Array<{ key: string; title: string; problems: ProblemListItem[]; done: number }> = [];
  const leftovers: ProblemListItem[] = [];
  for (const [group, list] of byGroup) {
    if (list.length < 2 && !group.startsWith("faster_")) {
      leftovers.push(...list);
      continue;
    }
    courseChapters.push({
      key: group,
      title:
        group === "faster_speed"
          ? "Speed: read less data"
          : group === "faster_tidy"
            ? "Tidy: same answer, easier to read"
            : (groupLabelById.get(group) ?? group).replace(/^[A-Z]\.\s*/, ""),
      problems: list,
      done: 0,
    });
  }
  if (leftovers.length > 0) {
    courseChapters.push({ key: "more", title: "More topics", problems: leftovers, done: 0 });
  }
  for (const ch of courseChapters) ch.done = ch.problems.filter(isDone).length;
  // Open by default: the chapter holding your next unfinished lesson.
  const defaultOpenKey =
    courseChapters.find((ch) => ch.done < ch.problems.length)?.key ?? courseChapters[0]?.key;
  const isChapterOpen = (key: string) =>
    allChaptersOpen || (chapterOverrides[key] ?? key === defaultOpenKey);
  const toggleChapter = (key: string) => {
    const nowOpen = isChapterOpen(key);
    setAllChaptersOpen(false);
    setChapterOverrides((prev) => {
      const next: Record<string, boolean> = { ...prev };
      for (const ch of courseChapters) next[ch.key] = isChapterOpen(ch.key);
      next[key] = !nowOpen;
      return next;
    });
  };

  const selectedTopic = TOPIC_BUCKETS.find((t) => t.id === selectedTopicId) ?? TOPIC_BUCKETS[0]!;
  const diffOrder: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };
  const topicProblems = problems
    .filter((p) => {
      const meta = skillMetaById.get(p.primarySkill);
      return meta ? selectedTopic.groups.includes(meta.group) : false;
    })
    .sort((a, b) => diffOrder[a.difficulty] - diffOrder[b.difficulty] || (a.displayNumber ?? 0) - (b.displayNumber ?? 0));

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Study Session Header */}
      <header className="space-y-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
              Study workbench
            </h1>
            {data.practiceMode !== undefined && (
              <Link
                href="/profile"
                title={
                  data.practiceMode === "normal"
                    ? "Normal Practice: every result counts. Open Profile to enter Dragon Warrior Training."
                    : (data.currentRound ?? 0) < (data.firstMeasuredRound ?? 2)
                      ? "Training Round 1 is your mistake round: nothing here lowers mastery, trap stats or the Weakness Report."
                      : "Measured training round: results count toward mastery, trap stats and the Weakness Report."
                }
                className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-xs font-medium transition ${
                  data.practiceMode === "normal"
                    ? "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                    : (data.currentRound ?? 0) < (data.firstMeasuredRound ?? 2)
                      ? "border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300"
                      : "border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300"
                }`}
              >
                {data.practiceMode === "normal" ? (
                  "Normal practice"
                ) : (
                  <>
                    Dragon Warrior · Round {data.currentRound}
                    <span className="opacity-80">
                      · {(data.currentRound ?? 0) < (data.firstMeasuredRound ?? 2) ? "mistakes" : "measured"}
                    </span>
                  </>
                )}
              </Link>
            )}
          </div>

          {/* Progress telemetry + Weakness Report export */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="tabular-nums font-medium text-[var(--text-primary)]">
                {cleanlySolvedCount}/{problems.length} solved
              </span>
              <div
                className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                aria-hidden="true"
              >
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width]"
                  style={{ width: `${solvedPct}%` }}
                />
              </div>
            </div>

            <span className="hidden tabular-nums text-[var(--text-muted)] sm:inline">
              MySQL <strong className="font-medium text-[var(--text-primary)]">{data.kpis.solvedMysqlCount}</strong>
              {" · "}PG{" "}
              <strong className="font-medium text-[var(--text-primary)]">{data.kpis.solvedPostgresCount}</strong>
            </span>

            <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text-muted)]">
              <Flame className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
              <strong className="font-medium text-[var(--text-primary)]">{data.kpis.streakDays}d</strong>
            </span>

            <span className="hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block" aria-hidden="true" />

            <div className="inline-flex items-center overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
              <button
                type="button"
                disabled={exportingReport !== null}
                onClick={() => void handleDownloadWeaknessReport()}
                title="Download Markdown weakness report (.md)"
                className="inline-flex cursor-pointer items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exportingReport === "download" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                )}
                <span>Weakness report</span>
              </button>
              <span className="h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              <button
                type="button"
                disabled={exportingReport !== null}
                onClick={() => void handleCopyWeaknessReport()}
                title="Copy Markdown weakness report to clipboard"
                className="inline-flex cursor-pointer items-center gap-1 px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {exportingReport === "copy" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : copiedReport ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedReport ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mode Switcher — flat hairline underline tabs */}
        <div className="flex items-center gap-6 overflow-x-auto text-xs" role="tablist" aria-label="Study mode">
          <ModeTab
            active={mode === "courses"}
            onClick={() => setMode("courses")}
            icon={<GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Course path"
          />
          <ModeTab
            active={mode === "mock_test"}
            onClick={() => setMode("mock_test")}
            icon={<Shuffle className="h-3.5 w-3.5" aria-hidden="true" />}
            label="Mock test (5 Qs)"
          />
          <ModeTab
            active={mode === "topics"}
            onClick={() => setMode("topics")}
            icon={<Tag className="h-3.5 w-3.5" aria-hidden="true" />}
            label="By topic"
          />
        </div>
      </header>

      {reportError && (
        <div
          role="alert"
          className="rounded-md border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300"
        >
          Failed to export weakness report: {reportError}
        </div>
      )}

      {/* MODE 1: COURSE PATH */}
      {mode === "courses" && (
        <div className="space-y-5">
          {/* Horizontal Course Index Rail (replaces 5 bulky rounded-2xl cards) */}
          <nav
            aria-label="Courses"
            className="flex items-stretch gap-1 overflow-x-auto border-b border-[var(--border-subtle)]"
          >
            {courseStats.map(({ meta, done, totalCount }) => {
              const isSelected = selectedCourse === meta.level;
              return (
                <button
                  key={meta.level}
                  type="button"
                  aria-current={isSelected ? "page" : undefined}
                  onClick={() => setSelectedCourse(meta.level)}
                  className={`flex shrink-0 cursor-pointer items-center gap-2.5 border-b-2 px-3.5 py-2.5 text-left text-xs transition ${
                    isSelected
                      ? `${meta.activeBorder} text-[var(--text-primary)]`
                      : "border-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <span
                    className={`font-mono text-[11px] font-semibold ${
                      isSelected ? meta.activeText : "text-[var(--text-muted)]"
                    }`}
                  >
                    {meta.index}
                  </span>
                  <span className={isSelected ? "font-semibold" : "font-medium"}>{meta.name}</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {done}/{totalCount}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Focused Active Course Banner + Single Primary CTA */}
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-3.5">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {activeCourseStat.meta.step}: {activeCourseStat.meta.name}
                </h2>
                <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                  {activeCourseStat.done}/{activeCourseStat.totalCount} complete ({activeCourseStat.pct}%)
                </span>
              </div>
              <p className="max-w-[70ch] text-xs leading-relaxed text-[var(--text-secondary)]">
                {activeCourseStat.meta.tagline}
              </p>
              <div className="h-1 max-w-xs overflow-hidden rounded-full bg-[var(--bg-elevated)]" aria-hidden="true">
                <div
                  className={`h-full rounded-full transition-[width] ${activeCourseStat.meta.barColor}`}
                  style={{ width: `${activeCourseStat.pct}%` }}
                />
              </div>
            </div>

            <div className="shrink-0">
              {activeCourseStat.meta.level === "interview" ? (
                <button
                  type="button"
                  disabled={startingInterview}
                  onClick={() => void handleStartTimedInterview()}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {startingInterview ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Start 30m interview</span>
                </button>
              ) : (
                activeCourseStat.nextLesson && (
                  <Link
                    href={`/problems/${activeCourseStat.nextLesson.slug}${
                      activeCourseStat.meta.level === "faster" ? "?course=faster" : ""
                    }`}
                    className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span>
                      {activeCourseStat.done === 0
                        ? "Start course"
                        : activeCourseStat.done === activeCourseStat.items.length
                          ? "Review course"
                          : "Continue next lesson"}
                    </span>
                  </Link>
                )
              )}
            </div>
          </section>

          {/* Course Lessons List (left 8) + Retry / Review / Recent Sidebar (right 4) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {selectedCourse === "interview" ? (
              <div className="space-y-5 lg:col-span-8">
                {/* Part 1 & 2: Timed Interview Mode + Explain Your Answer */}
                <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                    <div className="space-y-1">
                      <h3 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                        <Timer className="h-4 w-4 text-sky-500" aria-hidden="true" />
                        <span>Timed interview simulation (30 min · 3 questions)</span>
                      </h3>
                      <p className="max-w-[65ch] text-xs leading-relaxed text-[var(--text-secondary)]">
                        Picks 3 random problems you have attempted or mastered, with a strict 30-minute timer and no
                        hints, solutions, or AI Coach. Completed rounds are logged on your{" "}
                        <Link href="/profile" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
                          Profile
                        </Link>{" "}
                        with per-problem time and speed tier.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={() => void handleStartTimedInterview()}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-md bg-sky-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      )}
                      <span>Start 30-min interview</span>
                    </button>
                  </div>

                  {/* Flat 3-column hairline metric strip (zero nested cards) */}
                  <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                    <div className="px-5 py-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Attempts logged</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {interviewHistory?.totalAttempts ?? 0}
                      </div>
                    </div>
                    <div className="px-5 py-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Average score</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                        {interviewHistory && interviewHistory.totalAttempts > 0
                          ? `${interviewHistory.averageScorePct}%`
                          : "—"}
                      </div>
                    </div>
                    <div className="px-5 py-3">
                      <div className="text-[11px] text-[var(--text-muted)]">Best 3/3 time</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                        {interviewHistory?.bestTimeSec != null
                          ? `${String(Math.floor(interviewHistory.bestTimeSec / 60)).padStart(2, "0")}:${String(
                              interviewHistory.bestTimeSec % 60
                            ).padStart(2, "0")}`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Part 2 footer strip: Explain Your Answer */}
                  <div className="flex items-start gap-2.5 border-t border-[var(--border-subtle)] px-5 py-3 text-xs">
                    <MessageSquareText
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                      aria-hidden="true"
                    />
                    <p className="leading-relaxed text-[var(--text-secondary)]">
                      <strong className="font-semibold text-[var(--text-primary)]">Explain your answer:</strong>{" "}
                      Whenever your Submit passes in regular practice, write a 2–5 sentence explanation of your SQL
                      approach to receive interviewer-style feedback plus a follow-up question.
                    </p>
                  </div>
                </section>

                {/* Part 3: Open-Ended Business Cases */}
                <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-sky-500" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Open-ended business cases ({businessCases.length})
                      </h3>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Run exploratory SQL, then submit your root-cause conclusion
                    </span>
                  </div>

                  <div className="divide-y divide-[var(--border-subtle)]">
                    {businessCases.map((bc) => {
                      const doneCase = bc.completed;
                      return (
                        <Link
                          key={bc.id}
                          href={`/interview/cases/${bc.slug}`}
                          className="flex flex-col justify-between gap-3 px-5 py-3.5 text-xs transition hover:bg-[var(--bg-elevated)]/70 sm:flex-row sm:items-center"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">
                                Case {bc.order}
                              </span>
                              <span className="font-semibold text-[var(--text-primary)]">{bc.title}</span>
                              <DifficultyBadge difficulty={bc.difficulty} />
                            </div>
                            <p className="line-clamp-2 max-w-[65ch] leading-relaxed text-[var(--text-secondary)]">
                              {bc.promptMd.replace(/\*\*/g, "")}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
                                doneCase
                                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                  : bc.bestHitCount > 0
                                    ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                    : "bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                              }`}
                            >
                              {bc.bestHitCount}/{bc.totalCheckpoints} checkpoints
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <Clock className="h-3 w-3" aria-hidden="true" />
                              <span className="tabular-nums">
                                {bc.estimatedMinutes}m · {bc.tableCount} tables
                              </span>
                              <ArrowRight className="h-3 w-3 text-sky-500" aria-hidden="true" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>

                {/* Part 4: Big Unfamiliar Database (ShopPulse 16 Tables) */}
                <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-sky-500" aria-hidden="true" />
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        ShopPulse e-commerce database ({courseProblems.length} problems)
                      </h3>
                    </div>
                    <span className="rounded border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300">
                      16 tables · ~4,300 rows · Schema Browser
                    </span>
                  </div>
                  <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-5 py-2.5 text-xs text-[var(--text-secondary)]">
                    Realistic multi-table e-commerce schema seeded identically on MySQL 8 and PostgreSQL 16. Finding
                    which tables and foreign keys you need is part of each challenge.
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {courseProblems.map((p) => (
                      <ProblemRow
                        key={p.id}
                        problem={p}
                        skillName={skillMetaById.get(p.primarySkill)?.name ?? p.primarySkill}
                        interviewCourse
                      />
                    ))}
                  </div>
                </section>
              </div>
            ) : (
              <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {activeCourseStat.meta.step}: {activeCourseStat.meta.name} ({courseProblems.length} lessons)
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setAllChaptersOpen(!allChaptersOpen)}
                      className="cursor-pointer font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                    >
                      {allChaptersOpen ? "Collapse all" : "Expand all"}
                    </button>
                    <Link
                      href="/problems"
                      className="font-medium text-sky-600 hover:underline dark:text-sky-400"
                    >
                      All {problems.length} problems →
                    </Link>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {courseChapters.map((ch, idx) => {
                    const open = isChapterOpen(ch.key);
                    const pct = ch.problems.length > 0 ? Math.round((ch.done / ch.problems.length) * 100) : 0;
                    return (
                      <div key={ch.key}>
                        <button
                          type="button"
                          onClick={() => toggleChapter(ch.key)}
                          aria-expanded={open}
                          className="flex w-full cursor-pointer items-center gap-3 px-5 py-3 text-left transition hover:bg-[var(--bg-elevated)]"
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-semibold ${
                              ch.done === ch.problems.length
                                ? "bg-emerald-700 text-white"
                                : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {ch.done === ch.problems.length ? (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              idx + 1
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium text-[var(--text-primary)]">
                              {ch.title}
                            </span>
                            <span className="text-[11px] text-[var(--text-muted)]">
                              {ch.problems.length} {ch.problems.length === 1 ? "lesson" : "lessons"}
                            </span>
                          </span>
                          <span
                            className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-[var(--bg-elevated)] sm:block"
                            aria-hidden="true"
                          >
                            <span
                              className="block h-full rounded-full bg-emerald-500"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className="w-10 text-right font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                            {ch.done}/{ch.problems.length}
                          </span>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition ${
                              open ? "rotate-180" : ""
                            }`}
                            aria-hidden="true"
                          />
                        </button>
                        {open && (
                          <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30">
                            {ch.problems.map((p) => (
                              <ProblemRow
                                key={p.id}
                                problem={p}
                                skillName={
                                  selectedCourse === "faster" && p.speedLesson
                                    ? `Lesson ${p.speedLesson.order}: ${p.speedLesson.title}`
                                    : (skillMetaById.get(p.primarySkill)?.name ?? p.primarySkill)
                                }
                                speedCourse={selectedCourse === "faster"}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Right Sidebar: Retry / Review / Recent (flat hairline panels, zero nested boxes) */}
            <aside className="space-y-5 lg:col-span-4" aria-label="Study queue and activity">
              {/* Needs Independent Retry */}
              <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                    <span>Needs independent retry</span>
                  </h3>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {needsRetryProblems.length}
                  </span>
                </div>
                {needsRetryProblems.length === 0 ? (
                  <p className="px-4 py-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    Problems where you peek at the Solution or fail multiple attempts appear here so you can come back
                    and solve them independently.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {needsRetryProblems.slice(0, 6).map((p) => (
                      <Link
                        key={p.id}
                        href={`/problems/${p.slug}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs transition hover:bg-[var(--bg-elevated)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">
                            {p.displayNumber ? `${p.displayNumber}. ` : ""}
                            {p.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                            {p.status.needsIndependentRetry
                              ? "Viewed solution · solve again without peeking"
                              : `${p.status.attempts} attempts · retry`}
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              {/* Due Spaced Repetition */}
              {data.dueReviews.length > 0 && (
                <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
                    <h3 className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <CalendarClock className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                      <span>Due for review</span>
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                      {data.dueReviews.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {data.dueReviews.slice(0, 4).map((item) => (
                      <Link
                        key={item.problemId}
                        href={`/problems/${item.slug}?dialect=${item.suggestedDialect}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs transition hover:bg-[var(--bg-elevated)]"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">{item.title}</span>
                        <span className="shrink-0 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-sky-700 dark:text-sky-300">
                          {item.suggestedDialect === "mysql" ? "MySQL 8" : "PG 16"}
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Submissions */}
              {data.recentSubmissions.length > 0 && (
                <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="border-b border-[var(--border-subtle)] px-4 py-3">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">Recent submissions</h3>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {data.recentSubmissions.slice(0, 4).map((sub) => (
                      <Link
                        key={sub.eventId}
                        href={`/problems/${sub.problemSlug}`}
                        className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs transition hover:bg-[var(--bg-elevated)]"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">{sub.problemTitle}</div>
                          <div className="text-[11px] tabular-nums text-[var(--text-muted)]">
                            {sub.dialect === "mysql" ? "MySQL 8" : "PG 16"} · {sub.passedTests}/{sub.totalTests} passed
                          </div>
                        </div>
                        <VerdictBadge verdict={sub.verdict} />
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* MODE 2: BLIND MOCK TEST */}
      {mode === "mock_test" && (
        <section className="mx-auto max-w-3xl overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
          <div className="space-y-1.5 border-b border-[var(--border-subtle)] px-6 py-5">
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Blind SQL mock test (5 questions)
            </h2>
            <p className="max-w-[65ch] text-xs leading-relaxed text-[var(--text-secondary)]">
              Simulates a technical SQL assessment. Questions are shuffled across topics with difficulty tags, hints,
              solutions, and AI Coach locked until you finish.
            </p>
          </div>

          <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/35 text-xs sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="px-5 py-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Shuffle className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
                <span>Shuffled mix</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                5 random questions mixed across difficulty levels, prioritizing unsolved and retry items.
              </p>
            </div>
            <div className="px-5 py-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Lock className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                <span>True blind mode</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                Difficulty badges, topic tags, hints, solutions, and AI Coach stay locked until you finish.
              </p>
            </div>
            <div className="px-5 py-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Award className="h-3.5 w-3.5 text-emerald-500" aria-hidden="true" />
                <span>Instant scorecard</span>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-muted)]">
                Click <strong className="text-[var(--text-secondary)]">Finish &amp; grade test</strong> anytime to view
                your X/5 score and unlock full review.
              </p>
            </div>
          </div>

          <div className="space-y-4 px-6 py-5">
            <div className="space-y-2">
              <div className="text-xs font-medium text-[var(--text-secondary)]">Choose exam mix</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    { id: "full", title: "Full mix (recommended)", desc: "1 Beginner · 2 Intermediate · 2 Advanced" },
                    { id: "foundation", title: "Foundation mix", desc: "2 Beginner · 3 Intermediate (SQL 50 prep)" },
                    { id: "advanced", title: "Senior mix", desc: "2 Intermediate · 3 Advanced" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={mockMix === opt.id}
                    onClick={() => setMockMix(opt.id)}
                    className={`cursor-pointer rounded-md border p-3 text-left text-xs transition ${
                      mockMix === opt.id
                        ? "border-sky-500 bg-sky-500/10 text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{opt.title}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={startingMock}
              onClick={() => void handleStartMockTest()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {startingMock ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
              <span>Start 5-question blind mock test</span>
            </button>
          </div>
        </section>
      )}

      {/* MODE 3: PRACTICE BY TOPIC */}
      {mode === "topics" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Flat hairline topic ledger */}
          <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-5">
            <div className="border-b border-[var(--border-subtle)] px-4 py-3 text-xs font-semibold text-[var(--text-primary)]">
              Topics ({TOPIC_BUCKETS.length})
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {TOPIC_BUCKETS.map((bucket) => {
                const bucketProbs = problems.filter((p) => {
                  const meta = skillMetaById.get(p.primarySkill);
                  return meta ? bucket.groups.includes(meta.group) : false;
                });
                const done = bucketProbs.filter(
                  (p) => (p.status.mysqlSolved || p.status.postgresSolved) && !p.status.needsIndependentRetry
                ).length;
                const active = selectedTopicId === bucket.id;

                return (
                  <button
                    key={bucket.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedTopicId(bucket.id)}
                    className={`flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left text-xs transition ${
                      active
                        ? "bg-sky-500/10 text-[var(--text-primary)]"
                        : "hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className={`font-semibold ${active ? "text-sky-700 dark:text-sky-300" : "text-[var(--text-primary)]"}`}>
                        {bucket.label}
                      </div>
                      <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">{bucket.desc}</div>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                      {done}/{bucketProbs.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Problems in Selected Topic */}
          <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-7">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-500" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  {selectedTopic.label} ({topicProblems.length} problems)
                </h3>
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">{selectedTopic.desc}</p>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {topicProblems.map((p) => (
                <ProblemRow
                  key={p.id}
                  problem={p}
                  skillName={skillMetaById.get(p.primarySkill)?.name ?? p.primarySkill}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

function ModeTab({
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
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 border-b-2 pb-2 pt-0.5 font-medium transition ${
        active
          ? "border-emerald-500 text-[var(--text-primary)]"
          : "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      }`}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

function ProblemRow({
  problem,
  skillName,
  speedCourse = false,
  interviewCourse = false,
}: {
  problem: ProblemListItem;
  skillName: string;
  speedCourse?: boolean;
  interviewCourse?: boolean;
}) {
  const solvedAny = problem.status.mysqlSolved || problem.status.postgresSolved;
  const needsRetry = Boolean(problem.status.needsIndependentRetry);
  const fastAny = problem.isTidyLesson
    ? Boolean(problem.status.mysqlNeat || problem.status.postgresNeat)
    : Boolean(problem.status.mysqlFast || problem.status.postgresFast);
  const solvedCleanly = (speedCourse ? fastAny : solvedAny) && !needsRetry;
  const solvedButSlow = speedCourse && solvedAny && !fastAny && !needsRetry;
  const courseQuery = speedCourse ? "?course=faster" : interviewCourse ? "?course=interview" : "";

  return (
    <Link
      href={`/problems/${problem.slug}${courseQuery}`}
      className="flex items-center justify-between gap-3 px-5 py-2.5 text-xs transition hover:bg-[var(--bg-elevated)]/70"
    >
      <div className="flex min-w-0 items-center gap-3">
        {solvedCleanly ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
        ) : needsRetry ? (
          <Eye className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
        ) : problem.status.attempts >= 2 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
        ) : (
          <span
            className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-strong)]"
            aria-hidden="true"
          />
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-medium text-[var(--text-primary)]">
              {problem.displayNumber ? (
                <span className="mr-1 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                  {problem.displayNumber}.
                </span>
              ) : null}
              {problem.title}
            </span>
            {needsRetry && (
              <span className="shrink-0 rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                Viewed solution · retry
              </span>
            )}
            {solvedButSlow && (
              <span className="shrink-0 rounded border border-sky-500/35 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:text-sky-300">
                {problem.isTidyLesson ? "Correct · make it neater" : "Correct · make it faster"}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{skillName}</div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <DifficultyBadge difficulty={problem.difficulty} />
        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
      </div>
    </Link>
  );
}
