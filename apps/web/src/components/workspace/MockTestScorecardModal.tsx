"use client";

import Link from "next/link";
import { Award, CheckCircle2, CircleDashed, X, XCircle } from "lucide-react";
import type { AdaptiveSession } from "@/lib/types";
import { DifficultyBadge } from "../Badges";

interface MockTestScorecardModalProps {
  open: boolean;
  session: AdaptiveSession;
  onClose: () => void;
  onExitTest: () => void;
}

export function MockTestScorecardModal({
  open,
  session,
  onClose,
  onExitTest,
}: MockTestScorecardModalProps) {
  if (!open) return null;

  const verdicts = session.mockVerdicts ?? {};
  const total = session.items.length;
  const passed = session.items.filter((it) => verdicts[it.problemId] === "AC").length;
  const pct = total > 0 ? Math.round((passed / total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Mock Test Scorecard ({total} Questions)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scorecard"
            className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto overscroll-contain p-5 text-xs">
          {/* Score Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-emerald-500/30 bg-emerald-500/[0.07] p-4">
            <div>
              <div className="text-xs font-semibold text-[var(--text-muted)]">
                Final score
              </div>
              <div className="mt-1 flex items-baseline gap-2.5">
                <span className="font-mono text-3xl font-bold tabular-nums text-[var(--text-primary)]">
                  {passed} / {total}
                </span>
                <span className="rounded bg-emerald-500/20 px-2 py-0.5 font-mono text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {pct}%
                </span>
              </div>
              <p className="mt-1 text-[var(--text-secondary)]">
                {pct >= 80
                  ? "Strong performance! You handled mixed difficulties cleanly."
                  : pct >= 50
                    ? "Solid effort — review the missed questions below to close the edge-case gaps."
                    : "Great diagnostic run! Click any missed question below to study its edge cases and solution."}
              </p>
            </div>
          </div>

          {/* Per-Question Breakdown (Reveals real difficulty + topic!) */}
          <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
            {session.items.map((item, idx) => {
              const v = verdicts[item.problemId];
              const ok = v === "AC";
              return (
                <div
                  key={item.problemId}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {ok ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                    ) : v ? (
                      <XCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                    ) : (
                      <CircleDashed className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-[var(--text-muted)]">Q{idx + 1}</span>
                        <span className="truncate font-semibold text-[var(--text-primary)]">{item.title}</span>
                        <DifficultyBadge difficulty={item.difficulty} />
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        Topic: {item.primarySkillName} · Status: {ok ? "Passed (AC)" : v ? `Failed (${v})` : "Not submitted"}
                      </div>
                    </div>
                  </div>

                  <Link
                    href={`/problems/${item.slug}`}
                    onClick={onExitTest}
                    className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1 text-[11px] font-semibold text-sky-600 hover:border-sky-500/40 dark:text-sky-400"
                  >
                    {ok ? "Review →" : "Study & solution →"}
                  </Link>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Stay here (unlock solutions)
          </button>
          <Link
            href="/"
            onClick={onExitTest}
            className="rounded bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
