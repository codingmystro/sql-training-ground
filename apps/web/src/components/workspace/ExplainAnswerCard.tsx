"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, HelpCircle, Loader2, MessageSquareText, Send } from "lucide-react";
import { api } from "@/lib/api";
import type { Dialect, ExplainAnswerResponse } from "@/lib/types";

interface ExplainAnswerCardProps {
  problemId: string;
  dialect: Dialect;
  userSql: string;
}

export function ExplainAnswerCard({ problemId, dialect, userSql }: ExplainAnswerCardProps) {
  const [explanation, setExplanation] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ExplainAnswerResponse | null>(null);

  const sentenceCount = explanation
    .trim()
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean).length;

  const handleSubmit = async () => {
    if (explanation.trim().length < 15 || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.explainAnswer({
        problemId,
        dialect,
        userSql,
        explanation: explanation.trim(),
      });
      setFeedback(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
          <MessageSquareText className="h-4 w-4 text-sky-500" aria-hidden="true" />
          <span>Explain your answer</span>
        </div>
        <span className="text-xs text-[var(--text-muted)]">
          2–5 sentences · interviewer feedback
        </span>
      </div>

      <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
        Imagine an interviewer just asked: <em>&ldquo;Walk me through how your query works and why you structured it this way.&rdquo;</em>
      </p>

      <div className="mt-2.5 space-y-2">
        <label htmlFor={`explain-${problemId}`} className="sr-only">
          Explain your SQL approach in 2 to 5 sentences
        </label>
        <textarea
          id={`explain-${problemId}`}
          value={explanation}
          onChange={(e) => setExplanation(e.target.value)}
          rows={3}
          placeholder="Example: First I aggregated per order in a CTE to prevent duplicate multiplication, then used a LEFT JOIN from countries so markets with zero users stay included, and handled NULL/zero denominators with NULLIF..."
          className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-info)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs text-[var(--text-muted)]">
            {sentenceCount} {sentenceCount === 1 ? "sentence" : "sentences"} · {explanation.trim().length} chars
          </span>
          <button
            type="button"
            disabled={submitting || explanation.trim().length < 15}
            onClick={() => void handleSubmit()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-sky-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{feedback ? "Re-submit explanation" : "Get interviewer feedback"}</span>
          </button>
        </div>

        {error && (
          <div role="alert" className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {feedback && (
          <div className="mt-3 divide-y divide-[var(--border-subtle)] rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
            <div className="flex items-center justify-between px-3.5 py-2 text-xs text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text-primary)]">Interviewer notes</span>
              <span className="font-mono">
                {feedback.mode === "ai" ? feedback.provider : "offline review"}
              </span>
            </div>

            <div className="px-3.5 py-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What was clear</span>
              </div>
              <p className="leading-relaxed text-[var(--text-secondary)]">{feedback.whatWasClear}</p>
            </div>

            <div className="px-3.5 py-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>What was missing</span>
              </div>
              <p className="leading-relaxed text-[var(--text-secondary)]">{feedback.whatWasMissing}</p>
            </div>

            <div className="px-3.5 py-2.5">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-sky-700 dark:text-sky-400">
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Follow-up question</span>
              </div>
              <p className="leading-relaxed text-[var(--text-primary)]">{feedback.followUpQuestion}</p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
