"use client";

import { Gauge, Sparkles } from "lucide-react";
import type { GradingResponse } from "@stg/shared";

/**
 * Shown under an accepted submit: the big-data speed check (when the problem has one)
 * and up to 3 neatness notes. Only ever rendered after a pass, so it cannot spoil.
 */
export function QualityFeedback({ result }: { result: GradingResponse }) {
  const perf = result.performance;
  const style = result.style;
  if (!perf && !style) return null;

  const perfTone =
    perf?.status === "slow"
      ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200"
      : perf?.status === "average"
        ? "border-sky-500/35 bg-sky-500/[0.07] text-sky-900 dark:text-sky-200"
        : perf?.status === "fast"
        ? "border-emerald-500/35 bg-emerald-500/[0.07] text-emerald-900 dark:text-emerald-200"
        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]";

  return (
    <div className="space-y-2">
      {perf && (
        <div className={`rounded-lg border p-3 text-xs ${perfTone}`}>
          <div className="flex items-center gap-1.5 font-semibold">
            <Gauge className="h-3.5 w-3.5" />
            <span>
              Speed check:{" "}
              {perf.status === "slow"
                ? "slow"
                : perf.status === "average"
                  ? "average"
                  : perf.status === "fast"
                    ? "quick"
                    : "not measured"}
            </span>
          </div>
          <p className="mt-1 leading-relaxed">{perf.message}</p>
          {perf.userMs !== undefined && (
            <p className="mt-1 opacity-80">
              Time on the big data: {perf.userMs} ms
              {perf.referenceMs !== undefined ? ` (reference ${perf.referenceMs} ms)` : ""}. Shown for information
              only: seconds change from machine to machine, rows read do not.
            </p>
          )}
          {perf.status === "slow" && (
            <p className="mt-1 leading-relaxed opacity-90">
              It still counts as solved, and as clean in a Dragon Warrior round (tagged "slow" on your Profile). Only the
              Faster &amp; Cleaner course asks for a quick answer. The Explain Plan tab shows where the rows are read.
            </p>
          )}
        </div>
      )}

      {style && (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
            <Sparkles className="h-3.5 w-3.5 text-sky-500" />
            <span>{style.verdict === "neat" ? "Neat enough" : "Could be neater"}</span>
          </div>
          {style.verdict === "neat" ? (
            <p className="mt-1 text-[var(--text-secondary)]">
              No clumsy patterns found compared with the reference. Nothing to change.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {style.notes.map((n) => (
                <li key={n.rule} className="leading-relaxed text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">{n.title}.</span> {n.detail}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            Tips only; they never change your result. Open the Solution tab to compare your query with the reference.
          </p>
        </div>
      )}
    </div>
  );
}
