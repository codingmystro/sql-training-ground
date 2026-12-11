"use client";

import Link from "next/link";
import { Award, CheckCircle2, CircleDashed, Clock, Gauge, UserRound, X, XCircle } from "lucide-react";
import type { AdaptiveSession, InterviewSpeedTier } from "@/lib/types";
import { DifficultyBadge } from "../Badges";

interface TimedInterviewSummaryModalProps {
  open: boolean;
  session: AdaptiveSession;
  totalTimeSec: number;
  saving?: boolean;
  savedToProfile?: boolean;
  onClose: () => void;
  onExitInterview: () => void;
}

function formatMmSs(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function SpeedTierBadge({ tier }: { tier: InterviewSpeedTier }) {
  const styles: Record<InterviewSpeedTier, { label: string; cls: string }> = {
    quick: {
      label: "Quick",
      cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
    },
    average: {
      label: "Average",
      cls: "border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300",
    },
    slow: {
      label: "Slow",
      cls: "border-rose-500/35 bg-rose-500/15 text-rose-700 dark:text-rose-300",
    },
    not_measured: {
      label: "No big-data check",
      cls: "border-[var(--border-subtle)] bg-[var(--bg-panel)] text-[var(--text-muted)]",
    },
  };
  const info = styles[tier];
  return (
    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${info.cls}`}>
      <Gauge className="h-3 w-3" />
      {info.label}
    </span>
  );
}

export function TimedInterviewSummaryModal({
  open,
  session,
  totalTimeSec,
  saving = false,
  savedToProfile = false,
  onClose,
  onExitInterview,
}: TimedInterviewSummaryModalProps) {
  if (!open) return null;

  const verdicts = session.mockVerdicts ?? {};
  const questionTimes = session.interviewQuestionTimes ?? {};
  const speedTiers = session.interviewSpeedTiers ?? {};
  const total = session.items.length;
  const solved = session.items.filter((it) => verdicts[it.problemId] === "AC").length;
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;
  const limitSec = session.timeLimitSec ?? 1800;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Timed Interview Summary ({total} Questions)
            </h2>
            {session.interviewTimedOut && (
              <span className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
                Time&apos;s Up
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close interview summary"
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          {/* Score & Timing Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-4">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Interview Result
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold text-[var(--text-primary)]">
                  {solved} / {total}
                </span>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  {pct}%
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5" />
                  {formatMmSs(totalTimeSec)} / {formatMmSs(limitSec)}
                </span>
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                {solved === total
                  ? "Interview ready! You solved every question cleanly within the time limit with no hints."
                  : solved >= 2
                    ? "Solid interview pace — review the remaining problem below to lock down every edge case."
                    : "Good timed rehearsal! Practice the missed questions and retry another 30-minute round."}
              </p>
            </div>
            <div className="text-right text-[11px]">
              {saving ? (
                <span className="text-[var(--text-muted)]">Saving to profile...</span>
              ) : savedToProfile ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1 font-semibold text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> Saved to Profile
                </span>
              ) : null}
            </div>
          </div>

          {/* Per-Question Breakdown */}
          <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            {session.items.map((item, idx) => {
              const v = verdicts[item.problemId];
              const ok = v === "AC";
              const spent = questionTimes[item.problemId] ?? 0;
              const tier: InterviewSpeedTier = speedTiers[item.problemId] ?? "not_measured";
              return (
                <div
                  key={item.problemId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                    ) : v ? (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                    ) : (
                      <CircleDashed className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[var(--text-muted)]">Q{idx + 1}</span>
                        <span className="truncate font-semibold text-[var(--text-primary)]">{item.title}</span>
                        <DifficultyBadge difficulty={item.difficulty} />
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        <span>Status: {ok ? "Solved (AC)" : v ? `Unsolved (${v})` : "Not submitted"}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[var(--text-secondary)]">
                          <Clock className="h-3 w-3" /> {formatMmSs(spent)}
                        </span>
                        {ok && <SpeedTierBadge tier={tier} />}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/problems/${item.slug}`}
                    onClick={onExitInterview}
                    className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-semibold text-sky-600 hover:border-sky-500/40 dark:text-sky-400"
                  >
                    {ok ? "Review & Explain →" : "Study Solution →"}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Stay Here (Unlock Hints &amp; Coach)
          </button>
          <div className="flex items-center gap-2">
            <Link
              href="/profile"
              onClick={onExitInterview}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-sky-500/40"
            >
              <UserRound className="h-3.5 w-3.5" />
              View Profile History
            </Link>
            <Link
              href="/"
              onClick={onExitInterview}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
