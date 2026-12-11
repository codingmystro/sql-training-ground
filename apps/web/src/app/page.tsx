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
  ChevronDown,
  CheckCircle2,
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
  step: string;
  name: string;
  tagline: string;
  accent: string;
  barColor: string;
}> = [
  {
    level: "easy",
    step: "Course 1",
    name: "Beginner",
    tagline: "Warm-up 1-table SELECT/WHERE, DISTINCT, NULL logic, GROUP BY/HAVING & Basic LEFT JOIN.",
    accent: "border-emerald-500/40 bg-emerald-500/[0.06]",
    barColor: "bg-emerald-500",
  },
  {
    level: "medium",
    step: "Course 2",
    name: "Intermediate",
    tagline: "SQL 50 interview traps: Anti-Join (NOT EXISTS), ON vs WHERE, Subqueries, Window Ranking & Dates.",
    accent: "border-amber-500/40 bg-amber-500/[0.06]",
    barColor: "bg-amber-500",
  },
  {
    level: "hard",
    step: "Course 3",
    name: "Advanced",
    tagline: "Senior SQL: Rolling Window Frames, Median, Gaps & Islands, Cohorts, Funnels, Recursive CTE & JSON.",
    accent: "border-rose-500/40 bg-rose-500/[0.06]",
    barColor: "bg-rose-500",
  },
  {
    level: "faster",
    step: "Course 4",
    name: "Faster & Cleaner",
    tagline:
      "Same answer, less work: index-friendly filters, one-pass joins and windows on big hidden data.",
    accent: "border-sky-500/40 bg-sky-500/[0.06]",
    barColor: "bg-sky-500",
  },
  {
    level: "interview",
    step: "Course 5",
    name: "Interview Ready",
    tagline:
      "30-min timed interviews (no hints), Explain Your Answer, 4 open-ended business cases & 16-table ShopPulse database.",
    accent: "border-violet-500/40 bg-violet-500/[0.06]",
    barColor: "bg-violet-500",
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
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading dashboard...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-300">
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

  const courseProblems = courseItems(problems, selectedCourse);

  // Chapters = one per skill group, in the order the course first reaches it. Groups with a
  // single lesson are pooled into a final "More topics" chapter so the list stays short.
  const isDone = (p: ProblemListItem) => lessonDone(p, selectedCourse);
  const byGroup = new Map<string, ProblemListItem[]>();
  if (selectedCourse === "faster") {
    // One chapter, in lesson order (grouping by skill would scramble it).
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
      // Freeze every chapter's current state so "Expand all" -> toggle one behaves as expected.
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
      {/* Compact Header: Mode Switcher + Overall Progress */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-4">
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-xs">
          <ModeTab
            active={mode === "courses"}
            onClick={() => setMode("courses")}
            icon={<GraduationCap className="h-3.5 w-3.5" />}
            label="Course Path"
          />
          <ModeTab
            active={mode === "mock_test"}
            onClick={() => setMode("mock_test")}
            icon={<Shuffle className="h-3.5 w-3.5" />}
            label="Mock Test (5 Qs)"
          />
          <ModeTab
            active={mode === "topics"}
            onClick={() => setMode("topics")}
            icon={<Tag className="h-3.5 w-3.5" />}
            label="By Topic"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs">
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
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition ${
                data.practiceMode === "normal"
                  ? "border-sky-500/40 bg-sky-500/10 text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                  : (data.currentRound ?? 0) < (data.firstMeasuredRound ?? 2)
                    ? "border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
              }`}
            >
              {data.practiceMode === "normal" ? (
                "Normal Practice"
              ) : (
                <>
                  Dragon Warrior · Round {data.currentRound}
                  <span className="font-normal opacity-80">
                    · {(data.currentRound ?? 0) < (data.firstMeasuredRound ?? 2) ? "mistakes" : "measured"}
                  </span>
                </>
              )}
            </Link>
          )}
          <div className="flex items-center gap-2.5">
            <span className="font-semibold text-[var(--text-primary)]">
              {cleanlySolvedCount}/{problems.length} solved
            </span>
            <div className="h-2 w-24 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${solvedPct}%` }} />
            </div>
          </div>
          <span className="hidden text-[var(--text-muted)] sm:inline">
            MySQL: <strong className="text-[var(--text-primary)]">{data.kpis.solvedMysqlCount}</strong> · PG:{" "}
            <strong className="text-[var(--text-primary)]">{data.kpis.solvedPostgresCount}</strong>
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <Flame className="h-3.5 w-3.5 text-amber-500" />
            <strong className="text-[var(--text-primary)]">{data.kpis.streakDays}d</strong>
          </span>

          <span className="hidden h-4 w-px bg-[var(--border-subtle)] sm:inline-block" />

          <div className="inline-flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            <button
              type="button"
              disabled={exportingReport !== null}
              onClick={() => void handleDownloadWeaknessReport()}
              title="Download Markdown weakness report (.md)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-panel)] disabled:opacity-50"
            >
              {exportingReport === "download" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
              ) : (
                <Download className="h-3.5 w-3.5 text-emerald-500" />
              )}
              <span>Export Weakness Report</span>
            </button>
            <span className="h-4 w-px bg-[var(--border-subtle)]" />
            <button
              type="button"
              disabled={exportingReport !== null}
              onClick={() => void handleCopyWeaknessReport()}
              title="Copy Markdown weakness report to clipboard"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {exportingReport === "copy" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : copiedReport ? (
                <Check className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedReport ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>
      </section>

      {reportError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-700 dark:text-rose-300">
          Failed to export weakness report: {reportError}
        </div>
      )}

      {/* MODE 1: COURSE PATH (Beginner -> Intermediate -> Advanced) */}
      {mode === "courses" && (
        <div className="space-y-6">
          {/* 5 Course Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-5">
            {COURSE_META.map((c) => {
              const items = courseItems(problems, c.level).filter((p) => p.source === "curated");
              const isInterviewCourse = c.level === "interview";
              const solvedProblems = items.filter((p) => lessonDone(p, c.level)).length;
              const solvedCases = isInterviewCourse
                ? businessCases.filter((bc) => bc.completed).length
                : 0;
              const totalCount = isInterviewCourse ? items.length + businessCases.length : items.length;
              const done = isInterviewCourse ? solvedProblems + solvedCases : solvedProblems;
              const pct = totalCount > 0 ? Math.round((done / totalCount) * 100) : 0;
              const nextLesson = items.find((p) => !lessonDone(p, c.level)) ?? items[0];
              const isSelected = selectedCourse === c.level;

              return (
                <div
                  key={c.level}
                  onClick={() => setSelectedCourse(c.level)}
                  className={`flex cursor-pointer flex-col justify-between rounded-2xl border p-4 transition ${
                    isSelected
                      ? `${c.accent} ring-1 ring-inset ring-current/15`
                      : "border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-sky-500/40"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        {c.step}
                      </span>
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                        {done}/{totalCount}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-[var(--text-primary)]">{c.name}</h2>
                    <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{c.tagline}</p>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)] pt-0">
                      <div className={`h-full rounded-full ${c.barColor}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {isInterviewCourse ? (
                    <div className="mt-4 flex items-center justify-between pt-1">
                      <button
                        type="button"
                        disabled={startingInterview}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleStartTimedInterview();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-500 disabled:opacity-50"
                      >
                        {startingInterview ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Timer className="h-3 w-3" />
                        )}
                        <span>30m Interview</span>
                      </button>
                      <span className="text-[11px] font-medium text-[var(--text-muted)]">
                        {isSelected ? "Viewing ↓" : "Open"}
                      </span>
                    </div>
                  ) : (
                    nextLesson && (
                      <div className="mt-4 flex items-center justify-between pt-1">
                        <Link
                          href={`/problems/${nextLesson.slug}${c.level === "faster" ? "?course=faster" : ""}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          <span>{done === 0 ? "Start Course" : done === items.length ? "Review" : "Continue"}</span>
                        </Link>
                        <span className="text-[11px] font-medium text-[var(--text-muted)]">
                          {isSelected ? "Viewing ↓" : "View"}
                        </span>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>

          {/* Course Lessons List (left 8) + Needs Review & Recent (right 4) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {selectedCourse === "interview" ? (
              <div className="space-y-5 lg:col-span-8">
                {/* Part 1 & 2: Timed Interview Mode + Explain Your Answer */}
                <section className="rounded-2xl border border-violet-500/35 bg-[var(--bg-panel)] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                        <Timer className="h-3 w-3" />
                        Part 1 · Timed Interview Mode
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        30-Minute SQL Interview Simulation (3 Questions)
                      </h3>
                      <p className="max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
                        Picks 3 random problems you have attempted or mastered, with a strict 30-minute timer and no
                        hints, solutions, or AI Coach. Every completed round is saved to your{" "}
                        <Link href="/profile" className="font-semibold text-violet-600 hover:underline dark:text-violet-400">
                          Profile
                        </Link>{" "}
                        with per-problem time and speed tier.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={startingInterview}
                      onClick={() => void handleStartTimedInterview()}
                      className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-500 disabled:opacity-50"
                    >
                      {startingInterview ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Play className="h-4 w-4 fill-current" />
                      )}
                      <span>Start 30-Min Interview</span>
                    </button>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-2.5 text-xs sm:grid-cols-3">
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--text-muted)]">Attempts Logged</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-[var(--text-primary)]">
                        {interviewHistory?.totalAttempts ?? 0}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--text-muted)]">Average Score</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-violet-700 dark:text-violet-300">
                        {interviewHistory && interviewHistory.totalAttempts > 0
                          ? `${interviewHistory.averageScorePct}%`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
                      <div className="text-[11px] text-[var(--text-muted)]">Best 3/3 Time</div>
                      <div className="mt-0.5 font-mono text-base font-bold text-emerald-700 dark:text-emerald-300">
                        {interviewHistory?.bestTimeSec != null
                          ? `${String(Math.floor(interviewHistory.bestTimeSec / 60)).padStart(2, "0")}:${String(
                              interviewHistory.bestTimeSec % 60
                            ).padStart(2, "0")}`
                          : "—"}
                      </div>
                    </div>
                  </div>

                  {/* Part 2 callout: Explain Your Answer */}
                  <div className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs">
                    <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <div className="text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">Part 2 · Explain Your Answer:</strong> Every time
                      your Submit passes in regular practice, write a 2–5 sentence explanation of your SQL approach to
                      get interviewer-style feedback plus a realistic follow-up question.
                    </div>
                  </div>
                </section>

                {/* Part 3: Open-Ended Business Cases */}
                <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-sky-500" />
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        Part 3 · Open-Ended Business Cases ({businessCases.length} cases)
                      </h3>
                    </div>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Run exploratory SQL, then submit your root-cause conclusion
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
                    {businessCases.map((bc) => {
                      const doneCase = bc.completed;
                      return (
                        <Link
                          key={bc.id}
                          href={`/interview/cases/${bc.slug}`}
                          className={`flex flex-col justify-between rounded-xl border p-4 text-xs transition ${
                            doneCase
                              ? "border-emerald-500/40 bg-emerald-500/[0.05] hover:border-emerald-500/70"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-sky-500/50"
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
                                Case {bc.order}
                              </span>
                              <div className="flex items-center gap-1.5">
                                <DifficultyBadge difficulty={bc.difficulty} />
                                <span
                                  className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                                    doneCase
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                      : bc.bestHitCount > 0
                                        ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                                        : "bg-[var(--bg-panel)] text-[var(--text-muted)]"
                                  }`}
                                >
                                  {bc.bestHitCount}/{bc.totalCheckpoints} checkpoints
                                </span>
                              </div>
                            </div>
                            <h4 className="text-sm font-bold text-[var(--text-primary)]">{bc.title}</h4>
                            <p className="line-clamp-2 leading-relaxed text-[var(--text-secondary)]">
                              {bc.promptMd.replace(/\*\*/g, "")}
                            </p>
                          </div>
                          <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
                            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                              <Clock className="h-3 w-3" /> {bc.estimatedMinutes} min · {bc.tableCount} tables
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400">
                              Investigate <ArrowRight className="h-3 w-3" />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>

                {/* Part 4: Big Unfamiliar Database (ShopPulse 16 Tables) */}
                <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <Database className="h-4 w-4 text-violet-500" />
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        Part 4 · Big Unfamiliar Database: ShopPulse E-Commerce ({courseProblems.length} problems)
                      </h3>
                    </div>
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300">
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
            <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-8">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {COURSE_META.find((c) => c.level === selectedCourse)?.step}:{" "}
                    {COURSE_META.find((c) => c.level === selectedCourse)?.name} ({courseProblems.length} lessons)
                  </h3>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setAllChaptersOpen(!allChaptersOpen)}
                    className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {allChaptersOpen ? "Collapse all" : "Expand all"}
                  </button>
                  <Link
                    href="/problems"
                    className="text-xs font-medium text-sky-600 hover:underline dark:text-sky-400"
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
                        className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition hover:bg-[var(--bg-elevated)]"
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                            ch.done === ch.problems.length
                              ? "bg-emerald-500 text-white"
                              : "bg-[var(--bg-elevated)] text-[var(--text-primary)] ring-1 ring-[var(--border-subtle)]"
                          }`}
                        >
                          {ch.done === ch.problems.length ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">{ch.title}</span>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            {ch.problems.length} {ch.problems.length === 1 ? "lesson" : "lessons"} · {open ? "Hide" : "Show"} details
                          </span>
                        </span>
                        <span className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-[var(--bg-elevated)] sm:block">
                          <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
                        </span>
                        <span className="w-10 text-right font-mono text-xs text-[var(--text-secondary)]">
                          {ch.done}/{ch.problems.length}
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[var(--text-muted)] transition ${open ? "rotate-180" : ""}`}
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

            <div className="space-y-5 lg:col-span-4">
              {/* Needs Review / Viewed Solution / Repeated Failures */}
              <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                <div className="mb-3 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-500" />
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Needs Independent Retry ({needsRetryProblems.length})
                  </h3>
                </div>
                {needsRetryProblems.length === 0 ? (
                  <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    Any problem where you peek at the Solution or fail multiple attempts will be tracked here so you can come back and prove you can solve it on your own.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {needsRetryProblems.slice(0, 6).map((p) => (
                      <Link
                        key={p.id}
                        href={`/problems/${p.slug}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2.5 text-xs transition hover:border-amber-500/60"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-[var(--text-primary)]">
                            {p.displayNumber ? `${p.displayNumber}. ` : ""}
                            {p.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
                            {p.status.needsIndependentRetry
                              ? "Viewed Solution · solve again without peeking"
                              : `${p.status.attempts} attempts · retry`}
                          </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      </Link>
                    ))}
                  </div>
                )}
              </section>

              {/* Due Spaced Repetition (only if due) */}
              {data.dueReviews.length > 0 && (
                <section className="rounded-2xl border border-purple-500/30 bg-[var(--bg-panel)] p-5">
                  <div className="mb-3 flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-purple-500" />
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      Due for Review ({data.dueReviews.length})
                    </h3>
                  </div>
                  <div className="space-y-2">
                    {data.dueReviews.slice(0, 4).map((item) => (
                      <Link
                        key={item.problemId}
                        href={`/problems/${item.slug}?dialect=${item.suggestedDialect}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs hover:border-purple-500/40"
                      >
                        <span className="truncate font-semibold text-[var(--text-primary)]">{item.title}</span>
                        <span className="shrink-0 rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                          {item.suggestedDialect === "mysql" ? "MySQL 8" : "PG 16"}
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}

              {/* Recent Submissions (only if non-empty) */}
              {data.recentSubmissions.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                  <h3 className="mb-3 text-sm font-bold text-[var(--text-primary)]">Recent Submissions</h3>
                  <div className="space-y-2">
                    {data.recentSubmissions.slice(0, 4).map((sub) => (
                      <Link
                        key={sub.eventId}
                        href={`/problems/${sub.problemSlug}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs hover:border-sky-500/40"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--text-primary)]">{sub.problemTitle}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {sub.dialect === "mysql" ? "MySQL 8" : "PG 16"} · {sub.passedTests}/{sub.totalTests} passed
                          </div>
                        </div>
                        <VerdictBadge verdict={sub.verdict} />
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: BLIND MOCK TEST (5 Mixed Questions + Grading Scorecard) */}
      {mode === "mock_test" && (
        <section className="mx-auto max-w-3xl space-y-5 rounded-2xl border border-indigo-500/30 bg-[var(--bg-panel)] p-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <Award className="h-3.5 w-3.5" />
              Interview Simulation · 5 Blind Questions
            </div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">Blind SQL Mock Test</h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              Simulates a real technical SQL assessment. Questions are randomly selected and shuffled so you must diagnose the right approach yourself.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Shuffle className="h-3.5 w-3.5 text-indigo-500" />
                Shuffled Mix
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                5 random questions mixed across difficulty levels, prioritizing unsolved &amp; retry items.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Lock className="h-3.5 w-3.5 text-indigo-500" />
                True Blind Mode
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Difficulty badges, topic tags, Hints, Solutions &amp; AI Coach stay locked until you finish.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                <Award className="h-3.5 w-3.5 text-emerald-500" />
                Instant Scorecard
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Click <strong>Finish &amp; Grade Test</strong> anytime to see your X/5 score and unlock full review.
              </p>
            </div>
          </div>

          {/* Mix Picker */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-secondary)]">Choose Exam Mix:</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  { id: "full", title: "Full Mix (Recommended)", desc: "1 Beginner · 2 Intermediate · 2 Advanced" },
                  { id: "foundation", title: "Foundation Mix", desc: "2 Beginner · 3 Intermediate (SQL 50 prep)" },
                  { id: "advanced", title: "Senior Mix", desc: "2 Intermediate · 3 Advanced" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMockMix(opt.id)}
                  className={`rounded-xl border p-3.5 text-left text-xs transition ${
                    mockMix === opt.id
                      ? "border-indigo-500/60 bg-indigo-500/12 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-indigo-500/40"
                  }`}
                >
                  <div className="font-bold text-[var(--text-primary)]">{opt.title}</div>
                  <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={startingMock}
            onClick={() => void handleStartMockTest()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {startingMock ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4 fill-current" />
            )}
            <span>Start 5-Question Blind Mock Test</span>
          </button>
        </section>
      )}

      {/* MODE 3: PRACTICE BY TOPIC (8 Clear Grouped Topics) */}
      {mode === "topics" && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: 8 Topic Cards */}
          <div className="space-y-2.5 lg:col-span-5">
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
                  onClick={() => setSelectedTopicId(bucket.id)}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left text-xs transition ${
                    active
                      ? "border-sky-500/60 bg-sky-500/10"
                      : "border-[var(--border-subtle)] bg-[var(--bg-panel)] hover:border-sky-500/40"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[var(--text-primary)]">{bucket.label}</div>
                    <div className="mt-0.5 line-clamp-1 text-[11px] text-[var(--text-muted)]">{bucket.desc}</div>
                  </div>
                  <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                    {done}/{bucketProbs.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Right: Problems in Selected Topic */}
          <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-7">
            <div className="border-b border-[var(--border-subtle)] px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-sky-500" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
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
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 font-semibold transition ${
        active
          ? "bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-xs ring-1 ring-[var(--border-subtle)]"
          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
      className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition hover:bg-[var(--bg-elevated)]/70"
    >
      <div className="flex min-w-0 items-center gap-3">
        {solvedCleanly ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
        ) : needsRetry ? (
          <Eye className="h-4 w-4 shrink-0 text-amber-500" />
        ) : problem.status.attempts >= 2 ? (
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
        ) : (
          <span className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-subtle)]" />
        )}

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate font-semibold text-[var(--text-primary)]">
              {problem.displayNumber ? `${problem.displayNumber}. ` : ""}
              {problem.title}
            </span>
            {needsRetry && (
              <span className="shrink-0 rounded-full border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                Viewed Solution · Retry
              </span>
            )}
            {solvedButSlow && (
              <span className="shrink-0 rounded-full border border-sky-500/35 bg-sky-500/15 px-1.5 py-0.2 text-[10px] font-semibold text-sky-800 dark:text-sky-300">
                {problem.isTidyLesson ? "Correct · make it neater" : "Correct · make it faster"}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">{skillName}</div>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2.5">
        <DifficultyBadge difficulty={problem.difficulty} />
        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      </div>
    </Link>
  );
}
