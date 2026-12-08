"use client";

import { useState } from "react";
import { Bot, CheckCircle2, Loader2, Sparkles, WifiOff } from "lucide-react";
import { api } from "@/lib/api";
import type { CoachResponse, Dialect, GradingResponse, PublicProblemDetail } from "@/lib/types";
import { MarkdownView } from "../MarkdownView";

interface AiCoachPanelProps {
  problem: PublicProblemDetail;
  dialect: Dialect;
  currentSql: string;
  lastResult: GradingResponse | null;
  onHintTierUsed?: (tier: 1 | 2 | 3) => void;
}

export function AiCoachPanel({
  problem,
  dialect,
  currentSql,
  lastResult,
  onHintTierUsed,
}: AiCoachPanelProps) {
  const [loadingTier, setLoadingTier] = useState<1 | 2 | 3 | "review" | null>(null);
  const [hintsByTier, setHintsByTier] = useState<Partial<Record<1 | 2 | 3, CoachResponse>>>({});
  const [review, setReview] = useState<CoachResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isSolvedCurrent =
    lastResult?.verdict === "AC" ||
    (dialect === "mysql" ? problem.status.mysqlSolved : problem.status.postgresSolved);

  const handleAskHint = async (tier: 1 | 2 | 3) => {
    setLoadingTier(tier);
    setError(null);
    try {
      const firstError = lastResult?.testResults.find((t) => t.errorMessage)?.errorMessage;
      const res = await api.askCoachHint({
        problemId: problem.id,
        dialect,
        userSql: currentSql,
        tier,
        lastVerdict: lastResult?.verdict,
        lastError: firstError,
        triggeredTraps: lastResult?.triggeredTraps ?? [],
      });
      setHintsByTier((prev) => ({ ...prev, [tier]: res }));
      onHintTierUsed?.(tier);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingTier(null);
    }
  };

  const handleAskReview = async () => {
    setLoadingTier("review");
    setError(null);
    try {
      const res = await api.askCoachReview({
        problemId: problem.id,
        dialect,
        userSql: currentSql,
      });
      setReview(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingTier(null);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
        <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
          <Bot className="h-4 w-4 text-emerald-500" />
          <span>SQL Coach ({dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"})</span>
        </div>
        <p className="mt-1 text-[var(--text-secondary)]">
          Inspects your live SQL in the editor, latest verdict, and triggered edge-case traps — without revealing raw hidden data. Works online via Gemini/OpenAI/Ollama and degrades cleanly offline.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* 3-Tier Contextual Hint Buttons */}
      <div className="space-y-2.5">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Progressive Query-Aware Hints
        </div>

        {(
          [
            { tier: 1 as const, label: "Tier 1 · Edge-Case Nudge", desc: "Guiding questions only — zero SQL spoilers" },
            { tier: 2 as const, label: "Tier 2 · Query Strategy", desc: "Diagnose logic flaw + CTE/JOIN/Window approach" },
            { tier: 3 as const, label: "Tier 3 · Debug Fix & Skeleton", desc: "Concrete clause fix + SQL structure" },
          ] as const
        ).map((item) => {
          const reply = hintsByTier[item.tier];
          const busy = loadingTier === item.tier;
          return (
            <div
              key={item.tier}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">{item.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{item.desc}</div>
                </div>
                <button
                  type="button"
                  disabled={loadingTier !== null}
                  onClick={() => void handleAskHint(item.tier)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500/50 disabled:opacity-40"
                >
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3 text-emerald-500" />}
                  <span>{reply ? "Refresh" : "Ask Coach"}</span>
                </button>
              </div>

              {reply && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                  <CoachSourceBadge response={reply} />
                  <div className="mt-2">
                    <MarkdownView content={reply.contentMd} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Post-AC Cross-Dialect Code Review */}
      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.05] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              <span>Post-AC Code Review &amp; Dialect Porting</span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {isSolvedCurrent
                ? "Compare your accepted query with the verified reference & see exact changes to port between MySQL 8 ↔ PostgreSQL 16."
                : "Available anytime — best used right after getting Accepted (AC) on your solution."}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingTier !== null}
            onClick={() => void handleAskReview()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
          >
            {loadingTier === "review" ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
            <span>Review My SQL</span>
          </button>
        </div>

        {review && (
          <div className="mt-3 border-t border-emerald-500/20 pt-3">
            <CoachSourceBadge response={review} />
            <div className="mt-2">
              <MarkdownView content={review.contentMd} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CoachSourceBadge({ response }: { response: CoachResponse }) {
  if (response.mode === "ai") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        <Sparkles className="h-2.5 w-2.5" /> Live AI · {response.provider}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]">
      <WifiOff className="h-2.5 w-2.5" /> Offline Diagnostic Mode
    </span>
  );
}
