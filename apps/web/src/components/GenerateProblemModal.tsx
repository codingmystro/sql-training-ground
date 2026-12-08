"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck, Sparkles, X, XCircle } from "lucide-react";
import { SKILLS, TRAPS } from "@stg/shared";
import { api } from "@/lib/api";
import type { Difficulty, GenerationStreamEvent, SkillId, TrapTag } from "@/lib/types";

interface GenerateProblemModalProps {
  open: boolean;
  onClose: () => void;
  defaultSkillId?: SkillId;
  defaultTraps?: TrapTag[];
  onCreated?: () => void;
}

export function GenerateProblemModal({
  open,
  onClose,
  defaultSkillId = "anti_join_missing_records",
  defaultTraps = ["null_not_in", "empty_table"],
  onCreated,
}: GenerateProblemModalProps) {
  const [skillId, setSkillId] = useState<SkillId>(defaultSkillId);
  const [selectedTraps, setSelectedTraps] = useState<TrapTag[]>(defaultTraps);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [domainHint, setDomainHint] = useState("");

  const [running, setRunning] = useState(false);
  const [events, setEvents] = useState<GenerationStreamEvent[]>([]);

  if (!open) return null;

  const toggleTrap = (t: TrapTag) => {
    setSelectedTraps((prev) =>
      prev.includes(t) ? prev.filter((x) => x !== t) : prev.length < 4 ? [...prev, t] : prev
    );
  };

  const handleGenerate = async () => {
    setRunning(true);
    setEvents([]);
    try {
      await api.streamGenerateProblem(
        {
          skillId,
          traps: selectedTraps.length > 0 ? selectedTraps : ["empty_table"],
          difficulty,
          domainHint: domainHint.trim() || undefined,
        },
        (ev) => {
          setEvents((prev) => [...prev, ev]);
          if (ev.type === "completed") {
            onCreated?.();
          }
        }
      );
    } catch (err) {
      setEvents((prev) => [...prev, { type: "failed", error: (err as Error).message }]);
    } finally {
      setRunning(false);
    }
  };

  const completedEvent = events.find((e) => e.type === "completed");
  const failedEvent = [...events].reverse().find((e) => e.type === "failed");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              Generate Targeted SQL Problem (Auto-Verified on MySQL 8 &amp; PG 16)
            </h2>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                Target Micro-Skill (34 Skills)
              </label>
              <select
                value={skillId}
                disabled={running}
                onChange={(e) => setSkillId(e.target.value as SkillId)}
                className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
              >
                {SKILLS.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{String(s.order).padStart(2, "0")} {s.name} ({s.track === "advanced" ? "Adv" : "Core"})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
                Difficulty
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(["easy", "medium", "hard"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    disabled={running}
                    onClick={() => setDifficulty(d)}
                    className={`h-9 rounded-lg border font-semibold capitalize transition ${
                      difficulty === d
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
              Edge-Case Traps to Inject (select up to 4)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TRAPS.map((t) => {
                const active = selectedTraps.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    disabled={running}
                    onClick={() => toggleTrap(t.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? "border-amber-500/60 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-[var(--text-secondary)]">
              Optional Business Domain
            </label>
            <input
              type="text"
              disabled={running}
              value={domainHint}
              onChange={(e) => setDomainHint(e.target.value)}
              placeholder="e.g., E-commerce subscriptions, Ride-hailing telemetry, Banking ledger..."
              className="h-9 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-sky-500/25 bg-sky-500/[0.06] p-3 text-[11px] text-[var(--text-secondary)]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
            <span>
              <strong>3-Stage Auto-Verification Gate:</strong> Generated problems are tested on your live Docker{" "}
              <strong>MySQL 8.0</strong> &amp; <strong>PostgreSQL 16</strong> (DDL/seed → 100% cross-dialect parity → buggy-query mutation check, up to 3 self-healing retries) and saved to{" "}
              <code className="font-mono">$DATA_DIR/problems/generated/</code> only if all 3 stages pass.
            </span>
          </div>

          {/* Live SSE Progress Timeline */}
          {events.length > 0 && (
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Verification Pipeline Log
              </div>
              {events.map((ev, idx) => {
                if (ev.type === "status") {
                  return (
                    <div key={idx} className="flex items-center gap-2 text-[var(--text-secondary)]">
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        [{ev.attempt}/{ev.maxAttempts}]
                      </span>
                      <span>{ev.message}</span>
                    </div>
                  );
                }
                if (ev.type === "verification") {
                  return (
                    <div key={idx} className="space-y-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5">
                      <div className="font-semibold text-[var(--text-primary)]">
                        Attempt {ev.attempt} Real-Engine Verification ({ev.report.durationMs}ms)
                      </div>
                      {ev.report.stages.map((st) => (
                        <div key={st.stage} className="flex items-start gap-1.5 text-[11px]">
                          {st.passed ? (
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                          ) : (
                            <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                          )}
                          <div>
                            <span className="font-mono font-semibold">{st.stage}</span>
                            {st.errors.length > 0 && (
                              <div className="text-rose-600 dark:text-rose-400">{st.errors[0]}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                }
                if (ev.type === "completed") {
                  return (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/12 p-3"
                    >
                      <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="h-4 w-4" />
                        <span className="font-semibold">
                          Verified &amp; Saved: {ev.problem.title}
                        </span>
                      </div>
                      <Link
                        href={`/problems/${ev.problem.slug}`}
                        onClick={onClose}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        Open in Workspace →
                      </Link>
                    </div>
                  );
                }
                if (ev.type === "failed") {
                  return (
                    <div
                      key={idx}
                      className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300"
                    >
                      {ev.error}
                    </div>
                  );
                }
                return null;
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            {completedEvent ? "Done" : "Cancel"}
          </button>
          {!completedEvent && (
            <button
              type="button"
              disabled={running}
              onClick={() => void handleGenerate()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {running ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating &amp; Verifying...</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{failedEvent ? "Retry Generation" : "Generate & Verify"}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
