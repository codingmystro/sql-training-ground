"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Loader2,
  Map as MapIcon,
  Play,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { saveActiveSession } from "@/lib/session-storage";
import type { DashboardResponse, SessionMode, SkillMasteryItem, Track } from "@/lib/types";
import { DifficultyBadge, TrackBadge, VerdictBadge } from "@/components/Badges";

function masteryColor(score: number, totalProblems: number): string {
  if (totalProblems === 0) {
    return "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 text-[var(--text-muted)] opacity-60";
  }
  if (score === 0) {
    return "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]";
  }
  if (score < 50) {
    return "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300";
  }
  if (score < 80) {
    return "border-amber-500/35 bg-amber-500/12 text-amber-700 dark:text-amber-300";
  }
  return "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
}

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Adaptive Session Launcher State
  const [sessionMode, setSessionMode] = useState<SessionMode>("balanced");
  const [sessionCount, setSessionCount] = useState(4);
  const [topicTrack, setTopicTrack] = useState<Track>("advanced");
  const [startingSession, setStartingSession] = useState(false);

  useEffect(() => {
    api
      .getDashboard()
      .then((res) => setData(res))
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const handleStartSession = async (override?: { mode?: SessionMode; trapId?: DashboardResponse["trapStats"][number]["trapId"] }) => {
    setStartingSession(true);
    try {
      const mode = override?.mode ?? sessionMode;
      const session = await api.createAdaptiveSession({
        mode,
        count: sessionCount,
        track: mode === "topic_focus" && !override?.trapId ? topicTrack : undefined,
        trapId: override?.trapId,
      });
      if (session.items.length > 0) {
        saveActiveSession(session);
        const first = session.items[0]!;
        router.push(`/problems/${first.slug}?session=${session.sessionId}&dialect=${first.suggestedDialect}`);
      } else {
        router.push("/problems");
      }
    } finally {
      setStartingSession(false);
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
          Could not connect to API server: {error || "Unknown error"}. Make sure{" "}
          <code className="font-mono">pnpm dev</code> and <code className="font-mono">pnpm db:up</code> are running.
        </div>
      </div>
    );
  }

  const coreSkills = data.skillMastery.filter((s) => s.track === "sql50_core");
  const advSkills = data.skillMastery.filter((s) => s.track === "advanced");
  const topTraps = data.trapStats.filter((t) => t.hits > 0).slice(0, 5);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6">
      {/* Hero Banner + Adaptive Session Launcher */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-2.5 lg:col-span-6">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              Offline-First · Real MySQL 8 &amp; PostgreSQL 16
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              SQL Training Ground
            </h1>
            <p className="max-w-xl text-sm text-[var(--text-secondary)]">
              Adaptive SQL training across all 34 micro-skills (SQL 50 Core → Advanced SQL) with SM-2 spaced repetition, cross-dialect challenges, and strict edge-case grading.
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link
                href="/roadmap"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-sky-500/50"
              >
                <MapIcon className="h-3.5 w-3.5 text-sky-500" />
                <span>34-Skill Roadmap</span>
              </Link>
              <Link
                href="/problems"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-sky-500/50"
              >
                <span>Browse All {data.kpis.totalProblems} Problems</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Start Adaptive Session Card */}
          <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-elevated)] p-4 lg:col-span-6">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <Zap className="h-4 w-4 text-emerald-500" />
                <span>Start Adaptive Session</span>
              </div>
              <div className="flex items-center gap-1 text-xs">
                {[3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSessionCount(n)}
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold transition ${
                      sessionCount === n
                        ? "bg-emerald-600 text-white"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {n} Qs
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              {(
                [
                  { id: "balanced", label: "Balanced", sub: "Weak + SRS + New" },
                  { id: "weakness_drill", label: "Weakness", sub: "Top Traps & Gaps" },
                  { id: "spaced_review", label: "SRS Review", sub: `${data.kpis.dueReviewsCount} due` },
                  { id: "topic_focus", label: "Topic Focus", sub: "Track Drill" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSessionMode(m.id)}
                  className={`rounded-lg border p-2 text-left transition ${
                    sessionMode === m.id
                      ? "border-emerald-500/60 bg-emerald-500/12 text-[var(--text-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:border-sky-500/40"
                  }`}
                >
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[10px] text-[var(--text-muted)]">{m.sub}</div>
                </button>
              ))}
            </div>

            {sessionMode === "topic_focus" && (
              <div className="mt-2.5 flex items-center gap-2 text-xs">
                <span className="text-[var(--text-muted)]">Track:</span>
                {(["sql50_core", "advanced"] as const).map((tr) => (
                  <button
                    key={tr}
                    type="button"
                    onClick={() => setTopicTrack(tr)}
                    className={`rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                      topicTrack === tr
                        ? "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {tr === "sql50_core" ? "SQL 50 Core" : "Advanced SQL"}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={startingSession}
              onClick={() => void handleStartSession()}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {startingSession ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4 fill-current" />
              )}
              <span>Launch {sessionCount}-Problem Adaptive Session</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          icon={<CheckCircle2 className="h-4 w-4 text-emerald-500" />}
          label="Problems Solved"
          value={`${data.kpis.solvedAnyCount} / ${data.kpis.totalProblems}`}
          sub={`MySQL: ${data.kpis.solvedMysqlCount} · PG: ${data.kpis.solvedPostgresCount} · Both: ${data.kpis.solvedBothCount}`}
        />
        <KpiCard
          icon={<Target className="h-4 w-4 text-sky-500" />}
          label="Active Skill Mastery"
          value={`${data.kpis.overallMastery}%`}
          sub={`${data.kpis.acceptedSubmissions} AC / ${data.kpis.totalSubmissions} submissions`}
        />
        <KpiCard
          icon={<CalendarClock className="h-4 w-4 text-purple-500" />}
          label="Due for Review (SM-2)"
          value={`${data.kpis.dueReviewsCount}`}
          sub="Auto-flips MySQL ↔ PostgreSQL"
        />
        <KpiCard
          icon={<Flame className="h-4 w-4 text-amber-500" />}
          label="Practice Streak"
          value={`${data.kpis.streakDays} day${data.kpis.streakDays === 1 ? "" : "s"}`}
          sub="Conflict-free JSONL sync"
        />
      </section>

      {/* Main Grid: Skill Heatmap (left 8 cols) + SRS Due / Top Traps / Recent (right 4 cols) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Skill Heatmap */}
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                34-Skill Mastery Heatmap
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                100% micro-skill coverage across Core SQL 50 &amp; Advanced SQL. Click any skill to filter problems.
              </p>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500/40" /> &lt;50%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500/40" /> 50–79%</span>
              <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/50" /> ≥80%</span>
            </div>
          </div>

          <SkillTrackGrid title="Track 1 · Core & LeetCode SQL 50 Foundation (20 Skills)" skills={coreSkills} />
          <SkillTrackGrid title="Track 2 · Advanced & Production SQL (14 Skills)" skills={advSkills} />
        </section>

        {/* Right Sidebar: Due Reviews + Top Traps + Recent Activity */}
        <div className="space-y-6 xl:col-span-4">
          {/* Spaced Repetition Due Queue */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-4 w-4 text-purple-500" />
                <h2 className="text-base font-semibold text-[var(--text-primary)]">Spaced Repetition Queue</h2>
              </div>
              {data.dueReviews.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleStartSession({ mode: "spaced_review" })}
                  className="text-xs font-semibold text-purple-600 hover:underline dark:text-purple-400"
                >
                  Review All →
                </button>
              )}
            </div>

            {data.dueReviews.length === 0 ? (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-muted)]">
                No reviews due today! Solved problems enter your SM-2 queue automatically (1d → 6d → EF×) and flip dialects on review.
              </p>
            ) : (
              <div className="space-y-2">
                {data.dueReviews.slice(0, 5).map((item) => (
                  <Link
                    key={item.problemId}
                    href={`/problems/${item.slug}?dialect=${item.suggestedDialect}`}
                    className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs transition hover:border-purple-500/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold text-[var(--text-primary)]">{item.title}</span>
                      <span className="shrink-0 rounded bg-purple-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-700 dark:text-purple-300">
                        Try {item.suggestedDialect === "mysql" ? "MySQL 8" : "PG 16"}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{item.overdueDays > 0 ? `Overdue ${item.overdueDays}d` : "Due today"}</span>
                      <span>EF {item.easeFactor}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Top Traps Radar */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
            <div className="mb-3 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Top Traps Triggered</h2>
            </div>

            {topTraps.length === 0 ? (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-muted)]">
                No traps triggered yet. Submit solutions against hidden edge cases to build your weakness radar!
              </p>
            ) : (
              <div className="space-y-2.5">
                {topTraps.map((trap) => (
                  <div
                    key={trap.trapId}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleStartSession({ mode: "topic_focus", trapId: trap.trapId })}
                        className="text-left font-semibold text-[var(--text-primary)] hover:underline"
                      >
                        {trap.label}
                      </button>
                      <span className="rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                        {trap.hits} hit{trap.hits === 1 ? "" : "s"} ({Math.round(trap.failRate * 100)}%)
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">{trap.defenseTip}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Submissions */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
            <h2 className="mb-3 text-base font-semibold text-[var(--text-primary)]">Recent Submissions</h2>
            {data.recentSubmissions.length === 0 ? (
              <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-muted)]">
                Your submission history will appear here automatically as you solve problems on Mac or Windows PC.
              </p>
            ) : (
              <div className="space-y-2">
                {data.recentSubmissions.slice(0, 6).map((sub) => (
                  <Link
                    key={sub.eventId}
                    href={`/problems/${sub.problemSlug}`}
                    className="block rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 text-xs transition hover:border-sky-500/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--text-primary)]">{sub.problemTitle}</span>
                      <VerdictBadge verdict={sub.verdict} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>
                        {sub.dialect === "mysql" ? "MySQL 8" : "PG 16"} · {sub.passedTests}/{sub.totalTests} tests ·{" "}
                        {sub.execTimeMs}ms
                      </span>
                      <span>{new Date(sub.ts).toLocaleDateString()}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Quick Recommended Problem Preview */}
      {data.recommendedProblem && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[var(--text-muted)]">Quick Single Problem:</span>
            <span className="font-semibold text-[var(--text-primary)]">{data.recommendedProblem.title}</span>
            <DifficultyBadge difficulty={data.recommendedProblem.difficulty} />
            <TrackBadge track={data.recommendedProblem.track} />
          </div>
          <Link
            href={`/problems/${data.recommendedProblem.slug}`}
            className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
          >
            Open Workspace →
          </Link>
        </section>
      )}
    </div>
  );
}

function KpiCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
      <div className="flex items-center justify-between text-xs font-medium text-[var(--text-muted)]">
        <span>{label}</span>
        {icon}
      </div>
      <div className="mt-2 text-2xl font-bold tracking-tight text-[var(--text-primary)]">{value}</div>
      <div className="mt-1 text-[11px] text-[var(--text-muted)]">{sub}</div>
    </div>
  );
}

function SkillTrackGrid({ title, skills }: { title: string; skills: SkillMasteryItem[] }) {
  return (
    <div className="space-y-2.5">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{title}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {skills.map((skill) => (
          <Link key={skill.skillId} href={`/problems?skill=${skill.skillId}`}>
            <div
              className={`rounded-lg border px-3 py-2 text-xs transition hover:ring-1 hover:ring-sky-500/60 ${masteryColor(
                skill.masteryScore,
                skill.totalProblems
              )}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{skill.name}</span>
                <span className="shrink-0 font-mono text-[11px] font-bold">{skill.masteryScore}%</span>
              </div>
              <div className="mt-1 flex items-center justify-between text-[10px] opacity-80">
                <span>{skill.groupLabel}</span>
                <span>
                  {skill.solvedProblems}/{skill.totalProblems} solved
                </span>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
