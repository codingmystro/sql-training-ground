"use client";

import { useEffect, useState } from "react";
import { Bot, CheckCircle2, Loader2, Lock, Sparkles, WifiOff } from "lucide-react";
import { formatHintPenaltyLabel, type HintTier } from "@stg/shared";
import { api } from "@/lib/api";
import type { CoachResponse, Dialect, GradingResponse, PublicProblemDetail } from "@/lib/types";
import { MarkdownView } from "../MarkdownView";

interface AiCoachPanelProps {
  problem: PublicProblemDetail;
  dialect: Dialect;
  currentSql: string;
  lastResult: GradingResponse | null;
  unlockedHintTier: HintTier;
  onHintTierUsed?: (tier: 1 | 2 | 3) => void;
}

const HINT_LEVELS: ReadonlyArray<{
  tier: 1 | 2 | 3;
  label: string;
  summary: string;
}> = [
  {
    tier: 1,
    label: "Hint 1 · Nudge",
    summary: "A guiding question to get you unstuck. No SQL.",
  },
  {
    tier: 2,
    label: "Hint 2 · Approach",
    summary: "What's wrong with your query and which technique to use.",
  },
  {
    tier: 3,
    label: "Hint 3 · Near-Answer",
    summary: "The exact clause to fix plus an SQL outline.",
  },
];

const OFFLINE_BADGE_TEXT = "Offline — showing pre-written hints (no AI key)";
const OFFLINE_TIP_TITLE = "Add GEMINI_API_KEY to .env to enable AI coaching.";

export function AiCoachPanel({
  problem,
  dialect,
  currentSql,
  lastResult,
  unlockedHintTier,
  onHintTierUsed,
}: AiCoachPanelProps) {
  const [loadingTier, setLoadingTier] = useState<1 | 2 | 3 | "review" | null>(null);
  const [hintsByTier, setHintsByTier] = useState<Partial<Record<1 | 2 | 3, CoachResponse>>>({});
  const [review, setReview] = useState<CoachResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getHealth()
      .then((h) => {
        if (active) setAiConfigured(h.ai.apiKeyConfigured);
      })
      .catch(() => {
        // Keep unknown if health endpoint is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setHintsByTier({});
    setReview(null);
    setError(null);
  }, [problem.id]);

  const handleAskHint = async (tier: 1 | 2 | 3) => {
    if (tier > unlockedHintTier + 1) {
      return;
    }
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

  const reviewUnlocked =
    (dialect === "mysql" ? problem.status.mysqlSolved : problem.status.postgresSolved) ||
    (lastResult?.mode === "submit" && lastResult.dialect === dialect && lastResult.verdict === "AC");

  const handleAskReview = async () => {
    if (!reviewUnlocked) return;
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
            <Bot className="h-4 w-4 text-emerald-500" />
            <span>SQL Coach ({dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"})</span>
          </div>
          {aiConfigured === false && (
            <span
              title={OFFLINE_TIP_TITLE}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]"
            >
              <WifiOff className="h-2.5 w-2.5" /> {OFFLINE_BADGE_TEXT}
            </span>
          )}
        </div>
        <p className="mt-1 text-[var(--text-secondary)]">
          Stuck? Open hints one level at a time. Each level reveals more and lowers this problem&apos;s mastery score.
        </p>
        {aiConfigured === false && (
          <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
            Add <code className="rounded bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[10px]">GEMINI_API_KEY</code>{" "}
            to <code className="rounded bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[10px]">.env</code> to enable
            AI coaching.
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* 3-Level Progressive Hints */}
      <div className="space-y-2.5">
        <div className="text-xs font-semibold text-[var(--text-muted)]">
          Progressive hints
        </div>

        {HINT_LEVELS.map((item) => {
          const reply = hintsByTier[item.tier];
          const busy = loadingTier === item.tier;
          const isLocked = item.tier > unlockedHintTier + 1;
          const lockReason = `Open Hint ${item.tier - 1} first`;
          const desc = `${item.summary} (${formatHintPenaltyLabel(item.tier)})`;

          return (
            <div
              key={item.tier}
              className={`rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 ${
                isLocked ? "opacity-75" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-semibold text-[var(--text-primary)]">{item.label}</div>
                  <div className="text-[11px] text-[var(--text-muted)]">{desc}</div>
                </div>
                <button
                  type="button"
                  data-testid={`coach-hint-${item.tier}`}
                  disabled={loadingTier !== null || isLocked}
                  title={isLocked ? lockReason : undefined}
                  onClick={() => void handleAskHint(item.tier)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] hover:border-emerald-500/50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? (
                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  ) : isLocked ? (
                    <Lock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                  )}
                  <span>{isLocked ? lockReason : reply ? "Refresh" : `Open Hint ${item.tier}`}</span>
                </button>
              </div>

              {reply && (
                <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                  <CoachSourceBadge response={reply} showInlineTip={aiConfigured !== false} />
                  <div className="mt-2">
                    <MarkdownView content={reply.contentMd} />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Review My Solution */}
      <div className="rounded-md border border-emerald-500/30 bg-emerald-500/[0.05] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <span>Review my solution</span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {reviewUnlocked
                ? "Style feedback and the MySQL ↔ PostgreSQL version. No penalty."
                : "Unlocks after you pass in this engine, because it shows the reference answer."}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingTier !== null || !reviewUnlocked}
            onClick={() => void handleAskReview()}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingTier === "review" ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> : <Sparkles className="h-3 w-3" aria-hidden="true" />}
            <span>Review my solution</span>
          </button>
        </div>

        {review && (
          <div className="mt-3 border-t border-emerald-500/20 pt-3">
            <CoachSourceBadge response={review} showInlineTip={aiConfigured !== false} />
            <div className="mt-2">
              <MarkdownView content={review.contentMd} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function CoachSourceBadge({
  response,
  showInlineTip,
}: {
  response: CoachResponse;
  showInlineTip: boolean;
}) {
  if (response.mode === "ai") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
        <Sparkles className="h-2.5 w-2.5" /> Live AI · {response.provider}
      </span>
    );
  }
  return (
    <div className="space-y-1">
      <span
        title={OFFLINE_TIP_TITLE}
        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2 py-0.5 font-mono text-[10px] font-medium text-[var(--text-muted)]"
      >
        <WifiOff className="h-2.5 w-2.5" /> {OFFLINE_BADGE_TEXT}
      </span>
      {showInlineTip && (
        <p className="text-[11px] text-[var(--text-muted)]">
          Add <code className="rounded bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[10px]">GEMINI_API_KEY</code> to{" "}
          <code className="rounded bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[10px]">.env</code> to enable AI
          coaching.
        </p>
      )}
    </div>
  );
}
