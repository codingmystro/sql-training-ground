"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BookOpen, Loader2, RotateCcw, Swords, TrendingUp } from "lucide-react";
import { api } from "@/lib/api";
import { DifficultyBadge } from "@/components/Badges";
import type {
  GrowthStatus,
  ProblemGrowth,
  ProblemRoundResult,
  ProfileResponse,
  RoundSummary,
} from "@/lib/types";

const GROWTH_META: Record<GrowthStatus, { label: string; cls: string; help: string }> = {
  mastered: {
    label: "Mastered",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
    help: "Clean solve in your latest round, and that round was measured.",
  },
  improving: {
    label: "Improving",
    cls: "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
    help: "Better than your first round, but not clean yet.",
  },
  struggling: {
    label: "Still struggling",
    cls: "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
    help: "Your latest measured round went no better than your first.",
  },
  not_retried: {
    label: "Not retried yet",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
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
    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
      Active
    </span>
  );
}

function formatDate(ts: string): string {
  return new Date(ts).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function resultTooltip(r: ProblemRoundResult): string {
  const parts: string[] = [];
  if (r.status === "clean") parts.push(r.slow ? "Clean · slow: correct with no help, but slow on big data" : "Clean: first submit correct, no help");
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
    solved: { text: `~${result.wrongBeforeAc ?? 0}`, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-300" },
    unsolved: { text: "✗", cls: "bg-rose-500/15 text-rose-700 dark:text-rose-300" },
  } as const;
  const m = map[result.status];
  const helped = result.status !== "clean" && (result.maxHintTier > 0 || result.viewedSolution);
  return (
    <span
      title={resultTooltip(result)}
      className={`inline-flex min-w-8 items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold ${m.cls}`}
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
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading profile...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10 text-sm text-rose-600">
        Could not load your profile{error ? `: ${error}` : "."}
      </div>
    );
  }

  const inTraining = data.mode === "training";
  const inMistakeRound = data.currentRound > 0 && data.currentRound < data.firstMeasuredRound;
  const roundNumbers = data.rounds.map((r) => r.round);
  const practiced = data.problems.length - data.totals.not_started;

  return (
    <div className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6">
      {/* Practice mode */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div
          className={`rounded-2xl border p-5 transition ${
            inTraining
              ? "border-[var(--border-subtle)] bg-[var(--bg-panel)] opacity-80"
              : "border-sky-500/50 bg-sky-500/5 ring-1 ring-sky-500/30"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-sky-500" />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Normal Practice</h2>
            </div>
            {!inTraining && <ActiveChip />}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Practice the way the app always worked. Every result counts toward mastery, trap stats and the Weakness
            Report.
          </p>
          {inTraining && (
            <button
              type="button"
              disabled={switching}
              onClick={() => void handleMode(false)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] disabled:opacity-60"
            >
              {switching && <Loader2 className="h-4 w-4 animate-spin" />}
              Switch to Normal Practice
            </button>
          )}
        </div>

        <div
          className={`rounded-2xl border p-5 transition ${
            inTraining
              ? inMistakeRound
                ? "border-amber-500/50 bg-amber-500/5 ring-1 ring-amber-500/30"
                : "border-emerald-500/50 bg-emerald-500/5 ring-1 ring-emerald-500/30"
              : "border-[var(--border-subtle)] bg-[var(--bg-panel)]"
          }`}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Swords className={`h-5 w-5 ${inMistakeRound ? "text-amber-500" : "text-emerald-500"}`} />
              <h2 className="text-base font-semibold text-[var(--text-primary)]">Dragon Warrior Training</h2>
              {data.currentRound > 0 && (
                <span className="text-sm text-[var(--text-muted)]">
                  Round {data.currentRound} · {inMistakeRound ? "mistake round" : "measured"}
                </span>
              )}
            </div>
            {inTraining && <ActiveChip />}
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            {data.currentRound === 0
              ? "Train in rounds. Round 1 is for making mistakes, and none of it counts against you. From Round 2 on, every round is measured, and a problem is mastered once you solve it cleanly: first submit correct, with no hints and no solution."
              : inMistakeRound
                ? "Make as many mistakes as you like. Nothing in Round 1 lowers your mastery, trap stats or Weakness Report. When you have been through the problems once, start Round 2 to measure your growth."
                : "This round counts. A problem is mastered when your latest round on it is a clean solve: first submit correct, with no hints and no solution."}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!inTraining ? (
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleMode(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-500/25 disabled:opacity-60 dark:text-emerald-300"
              >
                {switching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Swords className="h-4 w-4" />}
                {data.currentRound === 0 ? "Begin training: Round 1" : `Resume Round ${data.currentRound}`}
              </button>
            ) : !confirming ? (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-500/25 dark:text-emerald-300"
              >
                <RotateCcw className="h-4 w-4" />
                Start Round {data.currentRound + 1}
              </button>
            ) : (
              <div className="w-full space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-[var(--text-secondary)]">
                <p>
                  Start Round {data.currentRound + 1} for every problem? Everything you do in training from now on is
                  measured. Rounds can&apos;t be undone, but earlier rounds stay on this page.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirming(false)}
                    className="rounded-md px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={starting}
                    onClick={() => void handleStartRound()}
                    className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500 disabled:opacity-60"
                  >
                    {starting && <Loader2 className="h-3 w-3 animate-spin" />}
                    Start Round {data.currentRound + 1}
                  </button>
                </div>
              </div>
            )}
          </div>
          {error && <p className="mt-2 text-xs text-rose-600">{error}</p>}
        </div>
      </section>

      {data.currentRound === 0 ? (
        <section className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
          Your round-by-round growth shows up here once you begin Dragon Warrior Training. Normal Practice history is
          not part of it.
        </section>
      ) : (
      <>
      {/* Totals */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(["mastered", "improving", "struggling", "not_retried", "not_started"] as GrowthStatus[]).map((s) => (
          <button
            key={s}
            type="button"
            title={GROWTH_META[s].help}
            onClick={() => setFilter(filter === s ? "all" : s)}
            className={`rounded-xl border p-3 text-left transition ${GROWTH_META[s].cls} ${
              filter === s ? "ring-2 ring-offset-1 ring-offset-[var(--bg-panel)]" : ""
            }`}
          >
            <div className="text-2xl font-semibold">{data.totals[s]}</div>
            <div className="text-xs font-medium">{GROWTH_META[s].label}</div>
          </button>
        ))}
      </section>

      {/* Round by round */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
        <div className="mb-3 flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Round by round</h2>
          <span className="text-xs text-[var(--text-muted)]">{practiced} {practiced === 1 ? "problem" : "problems"} practiced in training</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--text-muted)]">
                <th className="py-1.5 pr-4 font-medium">Round</th>
                <th className="py-1.5 pr-4 font-medium">Started</th>
                <th className="py-1.5 pr-4 text-right font-medium">Practiced</th>
                <th className="py-1.5 pr-4 text-right font-medium">Clean</th>
                <th className="py-1.5 pr-4 text-right font-medium">Solved with mistakes or help</th>
                <th className="py-1.5 pr-4 text-right font-medium">Unsolved</th>
                <th className="py-1.5 pr-4 text-right font-medium">Wrong submits</th>
                <th className="py-1.5 text-right font-medium">Trap hits</th>
              </tr>
            </thead>
            <tbody>
              {data.rounds.map((r: RoundSummary) => (
                <tr key={r.round} className="border-t border-[var(--border-subtle)]">
                  <td className="py-2 pr-4 font-semibold text-[var(--text-primary)]">
                    Round {r.round}
                    <span className="ml-1.5 text-xs font-normal text-[var(--text-muted)]">
                      {r.measured ? "measured" : "mistakes"}
                    </span>
                  </td>
                  <td className="py-2 pr-4 text-[var(--text-secondary)]">{formatDate(r.startedAt)}</td>
                  <td className="py-2 pr-4 text-right">{r.attempted}</td>
                  <td className="py-2 pr-4 text-right text-emerald-600 dark:text-emerald-400">
                    {r.clean}
                    {r.attempted > 0 && (
                      <span className="ml-1 text-xs text-[var(--text-muted)]">
                        ({Math.round((r.clean / r.attempted) * 100)}%)
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right text-amber-600 dark:text-amber-400">{r.solved}</td>
                  <td className="py-2 pr-4 text-right text-rose-600 dark:text-rose-400">{r.unsolved}</td>
                  <td className="py-2 pr-4 text-right">{r.wrongSubmissions}</td>
                  <td className="py-2 text-right">{r.trapHits}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Per-problem growth */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Problem growth</h2>
          <div className="flex flex-wrap gap-1 text-xs">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  filter === f
                    ? "bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f === "all" ? `All (${data.problems.length})` : `${GROWTH_META[f].label} (${data.totals[f]})`}
              </button>
            ))}
          </div>
        </div>
        <p className="mb-3 text-xs text-[var(--text-muted)]">
          ✓ clean · ~N solved after N wrong submits · ✗ not solved · H2/S = used Hint 2 / viewed solution. Hover a cell
          for details.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[var(--text-muted)]">
                <th className="py-1.5 pr-4 font-medium">Problem</th>
                <th className="py-1.5 pr-4 font-medium">Level</th>
                {roundNumbers.map((n) => (
                  <th key={n} className="py-1.5 pr-3 text-center font-medium">
                    R{n}
                  </th>
                ))}
                <th className="py-1.5 font-medium">Status</th>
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
                        className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${GROWTH_META[p.status].cls}`}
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
