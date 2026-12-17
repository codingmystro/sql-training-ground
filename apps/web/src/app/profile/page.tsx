"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Gauge,
  Loader2,
  RotateCcw,
  Swords,
  Timer,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import { DifficultyBadge } from "@/components/Badges";
import type {
  GrowthStatus,
  InterviewSpeedTier,
  ProblemGrowth,
  ProblemRoundResult,
  ProfileResponse,
  RoundSummary,
} from "@/lib/types";

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function speedTierLabel(tier: InterviewSpeedTier): { text: string; cls: string } {
  if (tier === "quick") return { text: "Quick", cls: "text-emerald-700 dark:text-emerald-300" };
  if (tier === "average") return { text: "Average", cls: "text-amber-700 dark:text-amber-300" };
  if (tier === "slow") return { text: "Slow", cls: "text-rose-700 dark:text-rose-300" };
  return { text: "—", cls: "text-[var(--text-muted)]" };
}

const GROWTH_META: Record<GrowthStatus, { label: string; cls: string; help: string }> = {
  mastered: {
    label: "Mastered",
    cls: "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    help: "Clean solve in your latest round, and that round was measured.",
  },
  improving: {
    label: "Improving",
    cls: "border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    help: "Better than your first round, but not clean yet.",
  },
  struggling: {
    label: "Still struggling",
    cls: "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    help: "Your latest measured round went no better than your first.",
  },
  not_retried: {
    label: "Not retried yet",
    cls: "border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    help: "Only practiced in Round 1 so far.",
  },
  not_started: {
    label: "Not started",
    cls: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]",
    help: "No attempts in any round.",
  },
};

const FILTERS: Array<GrowthStatus | "all"> = [
  "all",
  "struggling",
  "improving",
  "not_retried",
  "mastered",
  "not_started",
];

function ActiveChip() {
  return (
    <span className="rounded border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
      Active
    </span>
  );
}

function formatDate(ts: string): string {
  return new Date(ts).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function resultTooltip(r: ProblemRoundResult): string {
  const parts: string[] = [];
  if (r.status === "clean")
    parts.push(
      r.slow ? "Clean · slow: correct with no help, but slow on big data" : "Clean: first submit correct, no help",
    );
  else if (r.status === "solved") parts.push(`Solved after ${r.wrongBeforeAc ?? 0} wrong submit(s)`);
  else parts.push(r.submissions > 0 ? "Not solved" : "Opened help, never submitted");
  if (r.maxHintTier > 0) parts.push(`up to Hint ${r.maxHintTier}`);
  if (r.viewedSolution) parts.push("viewed solution");
  if (r.trapsHit.length > 0) parts.push(`traps: ${r.trapsHit.join(", ")}`);
  return `Round ${r.round}: ${parts.join(" · ")}`;
}

function ResultCell({ result }: { result: ProblemRoundResult | undefined }) {
  if (!result) {
    return <span className="text-[var(--text-muted)]">—</span>;
  }
  const map = {
    clean: { text: "✓", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300" },
    solved: { text: `~${result.wrongBeforeAc ?? 0}`, cls: "bg-amber-500/15 text-amber-800 dark:text-amber-300" },
    unsolved: { text: "✗", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  } as const;
  const m = map[result.status];
  const helped = result.status !== "clean" && (result.maxHintTier > 0 || result.viewedSolution);
  return (
    <span
      title={resultTooltip(result)}
      className={`inline-flex min-w-8 items-center justify-center rounded px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${m.cls}`}
    >
      {m.text}
      {result.slow && <sup className="ml-0.5 text-[9px]">slow</sup>}
      {helped && <sup className="ml-0.5 text-[9px]">{result.viewedSolution ? "S" : `H${result.maxHintTier}`}</sup>}
    </span>
  );
}

export default function ProfilePage() {
  const [data, setData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [filter, setFilter] = useState<GrowthStatus | "all">("all");

  const load = useCallback(async () => {
    try {
      setData(await api.getProfile());
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleMode = async (enabled: boolean) => {
    setSwitching(true);
    try {
      await api.setTrainingMode(enabled);
      setConfirming(false);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSwitching(false);
    }
  };

  const handleStartRound = async () => {
    if (!data) return;
    setStarting(true);
    try {
      await api.startRound(data.currentRound + 1);
      setConfirming(false);
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setStarting(false);
    }
  };

  const visibleProblems = useMemo<ProblemGrowth[]>(() => {
    if (!data) return [];
    return filter === "all" ? data.problems : data.problems.filter((p) => p.status === filter);
  }, [data, filter]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6" aria-busy="true" aria-label="Loading profile">
        <div className="h-7 w-48 animate-pulse rounded bg-[var(--bg-elevated)]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-36 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]" />
          <div className="h-36 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]" />
        </div>
        <div className="h-48 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-sm">
        <div role="alert" className="rounded-md border border-rose-500/35 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
          Could not load your profile{error ? `: ${error}` : "."}
        </div>
      </div>
    );
  }

  const inTraining = data.mode === "training";
  const inMistakeRound = data.currentRound > 0 && data.currentRound < data.firstMeasuredRound;
  const roundNumbers = data.rounds.map((r) => r.round);
  const practiced = data.problems.length - data.totals.not_started;

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Page Header */}
      <header className="border-b border-[var(--border-subtle)] pb-4">
        <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          Profile &amp; training rounds
        </h1>
        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
          Switch between Normal Practice and Dragon Warrior Training, track timed interviews, and review round-by-round
          mastery.
        </p>
      </header>

      {/* Practice Mode Split Panel */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Practice mode">
        <div
          className={`flex flex-col justify-between rounded-md border p-5 transition ${
            inTraining
              ? "border-[var(--border-subtle)] bg-[var(--bg-panel)]"
              : "border-sky-500/50 bg-[var(--bg-panel)]"
          }`}
        >
          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-sky-500" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Normal practice</h2>
              </div>
              {!inTraining && <ActiveChip />}
            </div>
            <p className="max-w-[70ch] text-xs leading-relaxed text-[var(--text-secondary)]">
              Practice the way the app always worked. Every result counts toward mastery, trap stats, and the Weakness
              Report.
            </p>
          </div>

          {inTraining && (
            <div className="mt-4">
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleMode(false)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {switching && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                Switch to normal practice
              </button>
            </div>
          )}
        </div>

        <div
          className={`flex flex-col justify-between rounded-md border p-5 transition ${
            inTraining
              ? inMistakeRound
                ? "border-amber-500/50 bg-[var(--bg-panel)]"
                : "border-emerald-500/50 bg-[var(--bg-panel)]"
              : "border-[var(--border-subtle)] bg-[var(--bg-panel)]"
          }`}
        >
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Swords
                  className={`h-4 w-4 ${inMistakeRound ? "text-amber-500" : "text-emerald-500"}`}
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Dragon Warrior training</h2>
                {data.currentRound > 0 && (
                  <span className="font-mono text-xs text-[var(--text-muted)]">
                    Round {data.currentRound} · {inMistakeRound ? "mistake round" : "measured"}
                  </span>
                )}
              </div>
              {inTraining && <ActiveChip />}
            </div>
            <p className="max-w-[70ch] text-xs leading-relaxed text-[var(--text-secondary)]">
              {data.currentRound === 0
                ? "Train in rounds. Round 1 is for making mistakes, and none of it counts against you. From Round 2 on, every round is measured, and a problem is mastered once you solve it cleanly: first submit correct, with no hints and no solution."
                : inMistakeRound
                  ? "Make as many mistakes as you like. Nothing in Round 1 lowers your mastery, trap stats, or Weakness Report. When you have been through the problems once, start Round 2 to measure your growth."
                  : "This round counts. A problem is mastered when your latest round on it is a clean solve: first submit correct, with no hints and no solution."}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!inTraining ? (
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleMode(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {switching ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {data.currentRound === 0 ? "Begin training: Round 1" : `Resume Round ${data.currentRound}`}
              </button>
            ) : !confirming ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/12 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Start Round {data.currentRound + 1}
              </button>
            ) : (
              <div className="w-full space-y-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--text-secondary)]">
                <p>
                  Start Round {data.currentRound + 1} for every problem? Everything you do in training from now on is
                  measured. Rounds can&apos;t be undone, but earlier rounds stay on this page.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="cursor-pointer rounded px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => void handleStartRound()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {starting && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
                    Start Round {data.currentRound + 1}
                  </button>
                </div>
              </div>
            )}
          </div>
          {error && (
            <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}
        </div>
      </section>

      {/* Timed Interview History (Course 5) */}
      <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 text-sky-500" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Timed interview history</h2>
            <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[11px] font-medium text-sky-700 dark:text-sky-300">
              Course 5
            </span>
          </div>
          {data.interviewHistory && data.interviewHistory.totalAttempts > 0 && (
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums text-[var(--text-secondary)]">
              <span>
                Attempts <strong className="font-mono text-[var(--text-primary)]">{data.interviewHistory.totalAttempts}</strong>
              </span>
              <span>
                Avg score{" "}
                <strong className="font-mono text-sky-700 dark:text-sky-300">
                  {data.interviewHistory.averageScorePct}%
                </strong>
              </span>
              {data.interviewHistory.bestTimeSec !== null && (
                <span>
                  Best 3/3{" "}
                  <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                    {formatMmSs(data.interviewHistory.bestTimeSec)}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>

        {!data.interviewHistory || data.interviewHistory.attempts.length === 0 ? (
          <div className="px-5 py-6 text-center text-xs text-[var(--text-muted)]">
            No timed interview attempts yet. Start a 30-minute, 3-question interview (no hints, no AI Coach) from{" "}
            <Link href="/" className="font-medium text-sky-600 hover:underline dark:text-sky-400">
              Study workbench · Course 5
            </Link>{" "}
            to track your interview pace over time.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {data.interviewHistory.attempts.map((attempt) => {
              const scorePct =
                attempt.totalQuestions > 0 ? Math.round((attempt.solvedCount / attempt.totalQuestions) * 100) : 0;
              return (
                <div key={attempt.eventId} className="space-y-2.5 px-5 py-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span
                        className={`rounded px-2 py-0.5 font-mono font-semibold tabular-nums ${
                          attempt.solvedCount === attempt.totalQuestions
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                        }`}
                      >
                        {attempt.solvedCount}/{attempt.totalQuestions} ({scorePct}%)
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-secondary)]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatMmSs(attempt.totalTimeSec)} / {formatMmSs(attempt.timeLimitSec)}
                      </span>
                      {attempt.timedOut && (
                        <span className="rounded border border-rose-500/30 bg-rose-500/10 px-1.5 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-300">
                          Timed out
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {new Date(attempt.ts).toLocaleString()}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {attempt.results.map((q, idx) => {
                      const tier = speedTierLabel(q.speedTier);
                      return (
                        <Link
                          key={`${attempt.eventId}-${q.problemId}`}
                          href={`/problems/${q.slug}`}
                          className="flex items-start justify-between gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 transition hover:border-sky-500/40"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              {q.solved ? (
                                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
                              ) : (
                                <XCircle className="h-3.5 w-3.5 shrink-0 text-rose-500" aria-hidden="true" />
                              )}
                              <span className="truncate font-medium text-[var(--text-primary)]">
                                Q{idx + 1}. {q.title}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-[var(--text-muted)]">
                              <span className="font-mono">{formatMmSs(q.timeSpentSec)}</span>
                              {q.solved && q.speedTier !== "not_measured" && (
                                <span className={`inline-flex items-center gap-0.5 font-medium ${tier.cls}`}>
                                  <Gauge className="h-2.5 w-2.5" aria-hidden="true" />
                                  {tier.text}
                                </span>
                              )}
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {data.currentRound === 0 ? (
        <section className="rounded-md border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
          Your round-by-round growth shows up here once you begin Dragon Warrior Training. Normal Practice history is
          not part of it.
        </section>
      ) : (
        <>
          {/* Growth Totals Strip */}
          <section
            className="grid grid-cols-2 gap-2.5 sm:grid-cols-5"
            aria-label="Training status totals"
          >
            {(["mastered", "improving", "struggling", "not_retried", "not_started"] as GrowthStatus[]).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={filter === s}
                title={GROWTH_META[s].help}
                onClick={() => setFilter(filter === s ? "all" : s)}
                className={`cursor-pointer rounded-md border p-3 text-left transition ${GROWTH_META[s].cls} ${
                  filter === s ? "ring-2 ring-sky-500/60 ring-offset-1 ring-offset-[var(--bg-app)]" : ""
                }`}
              >
                <div className="font-mono text-2xl font-semibold tabular-nums">{data.totals[s]}</div>
                <div className="text-xs font-medium">{GROWTH_META[s].label}</div>
              </button>
            ))}
          </section>

          {/* Round by round */}
          <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
            <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
              <TrendingUp className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Round by round</h2>
              <span className="text-xs tabular-nums text-[var(--text-muted)]">
                {practiced} {practiced === 1 ? "problem" : "problems"} practiced in training
              </span>
            </div>
            <div className="overflow-x-auto px-5 py-2">
              <table className="w-full text-xs tabular-nums">
                <thead>
                  <tr className="text-left text-[var(--text-muted)]">
                    <th className="py-2 pr-4 font-medium">Round</th>
                    <th className="py-2 pr-4 font-medium">Started</th>
                    <th className="py-2 pr-4 text-right font-medium">Practiced</th>
                    <th className="py-2 pr-4 text-right font-medium">Clean</th>
                    <th className="py-2 pr-4 text-right font-medium">Solved w/ help</th>
                    <th className="py-2 pr-4 text-right font-medium">Unsolved</th>
                    <th className="py-2 pr-4 text-right font-medium">Wrong submits</th>
                    <th className="py-2 text-right font-medium">Trap hits</th>
                  </tr>
                </thead>
                <tbody>
                  {data.rounds.map((r: RoundSummary) => (
                    <tr key={r.round} className="border-t border-[var(--border-subtle)]">
                      <td className="py-2.5 pr-4 font-semibold text-[var(--text-primary)]">
                        Round {r.round}
                        <span className="ml-1.5 font-normal text-[var(--text-muted)]">
                          {r.measured ? "measured" : "mistakes"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4 text-[var(--text-secondary)]">{formatDate(r.startedAt)}</td>
                      <td className="py-2.5 pr-4 text-right font-mono">{r.attempted}</td>
                      <td className="py-2.5 pr-4 text-right font-mono text-emerald-700 dark:text-emerald-400">
                        {r.clean}
                        {r.attempted > 0 && (
                          <span className="ml-1 text-[var(--text-muted)]">
                            ({Math.round((r.clean / r.attempted) * 100)}%)
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-amber-700 dark:text-amber-400">
                        {r.solved}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono text-rose-700 dark:text-rose-400">
                        {r.unsolved}
                      </td>
                      <td className="py-2.5 pr-4 text-right font-mono">{r.wrongSubmissions}</td>
                      <td className="py-2.5 text-right font-mono">{r.trapHits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Per-problem growth */}
          <section className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-3">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Problem growth</h2>
              <div className="flex flex-wrap gap-1 text-xs" role="group" aria-label="Filter problem growth">
                {FILTERS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    aria-pressed={filter === f}
                    onClick={() => setFilter(f)}
                    className={`cursor-pointer rounded px-2 py-1 font-medium transition ${
                      filter === f
                        ? "bg-[var(--bg-elevated)] text-[var(--text-primary)] ring-1 ring-[var(--border-strong)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {f === "all" ? `All (${data.problems.length})` : `${GROWTH_META[f].label} (${data.totals[f]})`}
                  </button>
                ))}
              </div>
            </div>
            <p className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 px-5 py-2 text-[11px] text-[var(--text-muted)]">
              ✓ clean · ~N solved after N wrong submits · ✗ not solved · H2/S = used Hint 2 / viewed solution. Hover a
              cell for details.
            </p>
            <div className="overflow-x-auto px-5 py-2">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[var(--text-muted)]">
                    <th className="py-2 pr-4 font-medium">Problem</th>
                    <th className="py-2 pr-4 font-medium">Level</th>
                    {roundNumbers.map((n) => (
                      <th key={n} className="py-2 pr-3 text-center font-mono font-medium">
                        R{n}
                      </th>
                    ))}
                    <th className="py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleProblems.map((p) => {
                    const byRound = new Map(p.results.map((r) => [r.round, r]));
                    return (
                      <tr key={p.problemId} className="border-t border-[var(--border-subtle)]">
                        <td className="py-2 pr-4">
                          <Link
                            href={`/problems/${p.slug}`}
                            className="font-medium text-[var(--text-primary)] hover:text-emerald-600 dark:hover:text-emerald-400"
                          >
                            {p.title}
                          </Link>
                        </td>
                        <td className="py-2 pr-4">
                          <DifficultyBadge difficulty={p.difficulty} />
                        </td>
                        {roundNumbers.map((n) => (
                          <td key={n} className="py-2 pr-3 text-center">
                            <ResultCell result={byRound.get(n)} />
                          </td>
                        ))}
                        <td className="py-2">
                          <span
                            title={GROWTH_META[p.status].help}
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[11px] font-medium ${GROWTH_META[p.status].cls}`}
                          >
                            {GROWTH_META[p.status].label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {visibleProblems.length === 0 && (
                    <tr>
                      <td colSpan={roundNumbers.length + 3} className="py-6 text-center text-xs text-[var(--text-muted)]">
                        Nothing here yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
