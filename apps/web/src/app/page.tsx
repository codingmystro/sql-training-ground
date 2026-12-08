"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Flame,
  Loader2,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";
import { api } from "@/lib/api";
import { saveActiveSession } from "@/lib/session-storage";
import type { DashboardResponse, ProblemListItem, Track } from "@/lib/types";
import { DifficultyBadge, VerdictBadge } from "@/components/Badges";

export default function DashboardPage() {
  const router = useRouter();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [problems, setProblems] = useState<ProblemListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trackTab, setTrackTab] = useState<"all" | Track>("all");
  const [startingSession, setStartingSession] = useState(false);

  useEffect(() => {
    Promise.all([api.getDashboard(), api.getProblems()])
      .then(([dash, probRes]) => {
        setData(dash);
        setProblems(probRes.items);
      })
      .catch((err) => setError((err as Error).message))
      .finally(() => setLoading(false));
  }, []);

  const skillNameById = useMemo(() => {
    const map = new Map<string, string>();
    if (data) {
      for (const s of data.skillMastery) {
        map.set(s.skillId, s.name);
      }
    }
    return map;
  }, [data]);

  const handleQuickSession = async (opts?: {
    mode?: "balanced" | "weakness_drill" | "spaced_review" | "topic_focus";
    trapId?: DashboardResponse["trapStats"][number]["trapId"];
    skillId?: DashboardResponse["skillMastery"][number]["skillId"];
  }) => {
    setStartingSession(true);
    try {
      const session = await api.createAdaptiveSession({
        mode: opts?.mode ?? "balanced",
        count: 4,
        trapId: opts?.trapId,
        skillId: opts?.skillId,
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
          Could not connect to API server: {error || "Unknown error"}. Make sure the app is running.
        </div>
      </div>
    );
  }

  // Primary "Next Action" target: due review first, otherwise recommended next unsolved problem
  const firstDue = data.dueReviews[0] ?? null;
  const nextTarget = firstDue
    ? {
        eyebrow: firstDue.overdueDays > 0 ? `Due for Review · Overdue ${firstDue.overdueDays}d` : "Due for Review Today",
        eyebrowTone: "purple" as const,
        title: firstDue.title,
        difficulty: firstDue.difficulty,
        skillName: skillNameById.get(firstDue.primarySkill) ?? firstDue.primarySkill,
        href: `/problems/${firstDue.slug}?dialect=${firstDue.suggestedDialect}`,
        ctaLabel: `Review in ${firstDue.suggestedDialect === "mysql" ? "MySQL 8" : "PostgreSQL 16"}`,
      }
    : data.recommendedProblem
      ? {
          eyebrow: data.kpis.solvedAnyCount === 0 ? "Start Here · First Problem" : "Recommended Next Problem",
          eyebrowTone: "emerald" as const,
          title: data.recommendedProblem.title,
          difficulty: data.recommendedProblem.difficulty,
          skillName: skillNameById.get(data.recommendedProblem.primarySkill) ?? data.recommendedProblem.primarySkill,
          href: `/problems/${data.recommendedProblem.slug}`,
          ctaLabel: "Solve Now",
        }
      : null;

  // Compact Progress %
  const solvedPct =
    data.kpis.totalProblems > 0
      ? Math.round((data.kpis.solvedAnyCount / data.kpis.totalProblems) * 100)
      : 0;

  // Weak skills: ONLY skills the user actually attempted and struggled with (<80% mastery)
  const weakSkills = data.skillMastery
    .filter((s) => s.attempts > 0 && s.masteryScore < 80)
    .sort((a, b) => a.masteryScore - b.masteryScore || b.attempts - a.attempts)
    .slice(0, 5);

  const topTraps = data.trapStats.filter((t) => t.hits > 0).slice(0, 4);

  // Problems list for the main practice queue (unsolved first, then solved, filtered by track tab)
  const difficultyRank: Record<string, number> = { easy: 0, medium: 1, hard: 2 };
  const queuedProblems = problems
    .filter((p) => (trackTab === "all" ? true : p.track === trackTab))
    .sort((a, b) => {
      const aSolved = a.status.mysqlSolved || a.status.postgresSolved ? 1 : 0;
      const bSolved = b.status.mysqlSolved || b.status.postgresSolved ? 1 : 0;
      if (aSolved !== bSolved) return aSolved - bSolved;
      // Struggling problems (attempted but unsolved) float near the top
      const aStruggling = !aSolved && a.status.attempts > 0 ? 0 : 1;
      const bStruggling = !bSolved && b.status.attempts > 0 ? 0 : 1;
      if (aStruggling !== bStruggling) return aStruggling - bStruggling;
      if (a.track !== b.track) return a.track === "sql50_core" ? -1 : 1;
      return (difficultyRank[a.difficulty] ?? 1) - (difficultyRank[b.difficulty] ?? 1);
    })
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Top Row: Clear Single Next Action (left) + Compact Progress (right) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Next Action Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-500/30 bg-[var(--bg-panel)] p-6 lg:col-span-8">
          {nextTarget ? (
            <>
              <div className="space-y-2.5">
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                    nextTarget.eyebrowTone === "purple"
                      ? "bg-purple-500/15 text-purple-700 dark:text-purple-300"
                      : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  {nextTarget.eyebrow}
                </div>

                <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                  {nextTarget.title}
                </h1>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <DifficultyBadge difficulty={nextTarget.difficulty} />
                  <span>·</span>
                  <span>{nextTarget.skillName}</span>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Link
                  href={nextTarget.href}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-500"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{nextTarget.ctaLabel}</span>
                </Link>

                <button
                  type="button"
                  disabled={startingSession}
                  onClick={() => void handleQuickSession({ mode: "balanced" })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-emerald-500/50 disabled:opacity-50"
                >
                  {startingSession ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Zap className="h-3.5 w-3.5 text-emerald-500" />
                  )}
                  <span>4-Problem Practice Session</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <h1 className="text-xl font-bold text-[var(--text-primary)]">All problems completed!</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                Browse the problem bank or generate fresh AI practice problems.
              </p>
              <Link
                href="/problems"
                className="mt-2 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
              >
                <span>Open Problems</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          )}
        </div>

        {/* Compact Progress Summary */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 lg:col-span-4">
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Your Progress
              </span>
              <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {solvedPct}%
              </span>
            </div>

            <div>
              <div className="text-2xl font-bold text-[var(--text-primary)]">
                {data.kpis.solvedAnyCount}{" "}
                <span className="text-sm font-medium text-[var(--text-muted)]">
                  / {data.kpis.totalProblems} solved
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${solvedPct}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-center text-xs">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2">
                <div className="font-mono font-bold text-[var(--text-primary)]">
                  {data.kpis.solvedMysqlCount}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">MySQL 8</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2">
                <div className="font-mono font-bold text-[var(--text-primary)]">
                  {data.kpis.solvedPostgresCount}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">PG 16</div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2">
                <div className="inline-flex items-center justify-center gap-1 font-mono font-bold text-[var(--text-primary)]">
                  <Flame className="h-3 w-3 text-amber-500" />
                  {data.kpis.streakDays}d
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">Streak</div>
              </div>
            </div>
          </div>

          <Link
            href="/problems"
            className="mt-4 inline-flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-sky-500/40 hover:text-[var(--text-primary)]"
          >
            <span>Browse all {data.kpis.totalProblems} problems</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      {/* Main Content: Practice Queue (left 7 cols) + Weaknesses & Recent (right 5 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Clean Problem List (Next to Practice) */}
        <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Up Next to Practice</h2>

            <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[11px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "sql50_core", label: "SQL 50 Core" },
                  { id: "advanced", label: "Advanced" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTrackTab(t.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition ${
                    trackTab === t.id
                      ? "bg-[var(--bg-panel)] text-[var(--text-primary)] shadow-2xs"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-[var(--border-subtle)]">
            {queuedProblems.map((p) => {
              const solved = p.status.mysqlSolved || p.status.postgresSolved;
              const struggling = !solved && p.status.attempts >= 2;
              return (
                <Link
                  key={p.id}
                  href={`/problems/${p.slug}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 text-xs transition hover:bg-[var(--bg-elevated)]/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {solved ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : struggling ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-[var(--border-subtle)]" />
                    )}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">{p.title}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span className="truncate">
                          {skillNameById.get(p.primarySkill) ?? p.primarySkill}
                        </span>
                        {struggling && (
                          <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.2 font-medium text-amber-700 dark:text-amber-300">
                            {p.status.attempts} tries · retry
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <DifficultyBadge difficulty={p.difficulty} />
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Right: Weak Skills to Focus On + Due Reviews (only if due) + Recent Activity */}
        <div className="space-y-5 lg:col-span-5">
          {/* Weak Skills & Repeated Mistakes (replaces noisy 34-skill heatmap) */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Needs More Practice</h2>
              </div>
              {weakSkills.length > 0 && (
                <button
                  type="button"
                  disabled={startingSession}
                  onClick={() => void handleQuickSession({ mode: "weakness_drill" })}
                  className="text-xs font-semibold text-amber-600 hover:underline dark:text-amber-400"
                >
                  Drill Weaknesses →
                </button>
              )}
            </div>

            {weakSkills.length === 0 && topTraps.length === 0 ? (
              <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs leading-relaxed text-[var(--text-muted)]">
                No weak skills detected yet. As you submit solutions, any skill or edge-case trap you miss repeatedly will appear here with a direct practice button.
              </p>
            ) : (
              <div className="space-y-2.5">
                {weakSkills.map((sk) => (
                  <div
                    key={sk.skillId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[var(--text-primary)]">{sk.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {sk.solvedProblems}/{sk.totalProblems} solved · {sk.attempts} attempt{sk.attempts === 1 ? "" : "s"}
                      </div>
                    </div>
                    <Link
                      href={`/problems?skill=${sk.skillId}`}
                      className="shrink-0 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      Practice →
                    </Link>
                  </div>
                ))}

                {topTraps.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                      Common Mistakes Triggered
                    </div>
                    {topTraps.map((trap) => (
                      <button
                        key={trap.trapId}
                        type="button"
                        onClick={() => void handleQuickSession({ mode: "topic_focus", trapId: trap.trapId })}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-left text-xs transition hover:border-rose-500/40"
                      >
                        <span className="truncate font-medium text-[var(--text-primary)]">{trap.label}</span>
                        <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                          {trap.hits}× missed
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Due for Review — Only shown when there are actual reviews due */}
          {data.dueReviews.length > 0 && (
            <section className="rounded-2xl border border-purple-500/30 bg-[var(--bg-panel)] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-purple-500" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Due for Review ({data.dueReviews.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void handleQuickSession({ mode: "spaced_review" })}
                  className="text-xs font-semibold text-purple-600 hover:underline dark:text-purple-400"
                >
                  Review All →
                </button>
              </div>
              <div className="space-y-2">
                {data.dueReviews.slice(0, 4).map((item) => (
                  <Link
                    key={item.problemId}
                    href={`/problems/${item.slug}?dialect=${item.suggestedDialect}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs transition hover:border-purple-500/40"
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

          {/* Recent Submissions */}
          {data.recentSubmissions.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
              <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">Recent Submissions</h2>
              <div className="space-y-2">
                {data.recentSubmissions.slice(0, 4).map((sub) => (
                  <Link
                    key={sub.eventId}
                    href={`/problems/${sub.problemSlug}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs transition hover:border-sky-500/40"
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
  );
}
