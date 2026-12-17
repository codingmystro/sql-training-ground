"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, Search, Sparkles, X } from "lucide-react";
import { SKILL_MAP, TRAP_MAP } from "@stg/shared";
import { api } from "@/lib/api";
import type { ProblemListItem, SkillId, TrapTag } from "@/lib/types";
import { AiUnreviewedBadge, DialectBadges, DifficultyBadge, TrackBadge } from "@/components/Badges";
import { GenerateProblemModal } from "@/components/GenerateProblemModal";

function ProblemsContent() {
  const searchParams = useSearchParams();
  const [items, setItems] = useState<ProblemListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showGenerator, setShowGenerator] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [q, setQ] = useState("");
  const [track, setTrack] = useState(searchParams.get("track") || "");
  const [difficulty, setDifficulty] = useState(searchParams.get("difficulty") || "");
  const [status, setStatus] = useState(searchParams.get("status") || "");
  const [source, setSource] = useState(searchParams.get("source") || "");
  const [skill, setSkill] = useState(searchParams.get("skill") || "");
  const [trap, setTrap] = useState(searchParams.get("trap") || "");

  useEffect(() => {
    setLoading(true);
    api
      .getProblems({
        q: q || undefined,
        track: track || undefined,
        difficulty: difficulty || undefined,
        status: status || undefined,
        source: source || undefined,
        skill: skill || undefined,
        trap: trap || undefined,
      })
      .then((res) => setItems(res.items))
      .finally(() => setLoading(false));
  }, [q, track, difficulty, status, source, skill, trap, reloadNonce]);

  const hasFilters = Boolean(q || track || difficulty || status || source || skill || trap);

  const clearAll = () => {
    setQ("");
    setTrack("");
    setDifficulty("");
    setStatus("");
    setSource("");
    setSkill("");
    setTrap("");
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Problem bank</h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Every curated and AI-generated problem passes 3-stage real-engine verification on MySQL 8.0 and PostgreSQL 16.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-mono text-xs text-[var(--text-muted)]">
            <strong className="text-[var(--text-primary)]">{items.length}</strong> problem
            {items.length === 1 ? "" : "s"}
          </div>
          <button
            type="button"
            onClick={() => setShowGenerator(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-emerald-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-emerald-600"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Generate AI problem</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5">
        <div className="relative min-w-[210px] flex-1">
          <label htmlFor="pb-search" className="sr-only">
            Search problems by title, skill, or trap
          </label>
          <Search
            className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            id="pb-search"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, skill, or trap…"
            className="h-8 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-info)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/70"
          />
        </div>

        <label htmlFor="pb-track" className="sr-only">
          Filter by track
        </label>
        <select
          id="pb-track"
          value={track}
          onChange={(e) => setTrack(e.target.value)}
          className="h-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All tracks</option>
          <option value="sql50_core">SQL 50 Core</option>
          <option value="advanced">Advanced SQL</option>
        </select>

        <label htmlFor="pb-difficulty" className="sr-only">
          Filter by difficulty
        </label>
        <select
          id="pb-difficulty"
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="h-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <label htmlFor="pb-status" className="sr-only">
          Filter by status
        </label>
        <select
          id="pb-status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All statuses</option>
          <option value="unsolved">Unsolved</option>
          <option value="due">Due for review (SM-2)</option>
          <option value="single_dialect">Dual-dialect challenge (1 of 2)</option>
          <option value="solved">Solved (any dialect)</option>
          <option value="solved_both">Solved (both MySQL &amp; PG)</option>
        </select>

        <label htmlFor="pb-source" className="sr-only">
          Filter by source
        </label>
        <select
          id="pb-source"
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All sources</option>
          <option value="curated">Curated</option>
          <option value="ai_generated">AI generated</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-transparent px-2.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" /> Clear
          </button>
        )}
      </div>

      <GenerateProblemModal
        open={showGenerator}
        onClose={() => setShowGenerator(false)}
        defaultSkillId={(skill as SkillId) || undefined}
        defaultTraps={trap ? [trap as TrapTag] : undefined}
        onCreated={() => setReloadNonce((n) => n + 1)}
      />

      {/* Active Skill / Trap filter chips */}
      {(skill || trap) && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {skill && (
            <span className="inline-flex items-center gap-1.5 rounded border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 font-medium text-sky-700 dark:text-sky-300">
              Skill: {SKILL_MAP[skill as keyof typeof SKILL_MAP]?.name ?? skill}
              <button
                type="button"
                aria-label="Clear skill filter"
                onClick={() => setSkill("")}
                className="cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          )}
          {trap && (
            <span className="inline-flex items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-800 dark:text-amber-300">
              Trap: {TRAP_MAP[trap as keyof typeof TRAP_MAP]?.label ?? trap}
              <button
                type="button"
                aria-label="Clear trap filter"
                onClick={() => setTrap("")}
                className="cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Problem Ledger */}
      <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
        {loading ? (
          <div className="divide-y divide-[var(--border-subtle)]">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="h-4 w-56 rounded bg-[var(--bg-elevated)]" />
                <div className="h-4 w-24 rounded bg-[var(--bg-elevated)]" />
              </div>
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="space-y-2 py-12 text-center text-xs text-[var(--text-muted)]">
            <p>No problems match the selected filters.</p>
            {hasFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="cursor-pointer font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                Reset all filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Stacked Ledger (< 768px) */}
            <div className="divide-y divide-[var(--border-subtle)] md:hidden">
              {items.map((item, idx) => (
                <Link
                  key={item.id}
                  href={`/problems/${item.slug}`}
                  className="block space-y-2 px-4 py-3 transition-colors hover:bg-[var(--bg-elevated)]/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      <span className="mr-1.5 font-mono text-xs text-[var(--text-muted)]">
                        {String(idx + 1).padStart(2, "0")}.
                      </span>
                      {item.title}
                    </span>
                    <DifficultyBadge difficulty={item.difficulty} />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[var(--text-secondary)]">
                      {SKILL_MAP[item.primarySkill]?.name ?? item.primarySkill}
                    </span>
                    <DialectBadges
                      mysqlSolved={item.status.mysqlSolved}
                      postgresSolved={item.status.postgresSolved}
                    />
                  </div>
                </Link>
              ))}
            </div>

            {/* Desktop Ledger Table (>= 768px) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-medium text-[var(--text-muted)]">
                    <th className="px-4 py-2.5">Problem</th>
                    <th className="px-4 py-2.5">Track</th>
                    <th className="px-4 py-2.5">Primary skill</th>
                    <th className="px-4 py-2.5">Difficulty</th>
                    <th className="px-4 py-2.5">Tests</th>
                    <th className="px-4 py-2.5 text-right">Dialect progress</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {items.map((item, idx) => (
                    <tr key={item.id} className="transition-colors hover:bg-[var(--bg-elevated)]/60">
                      <td className="px-4 py-3">
                        <Link
                          href={`/problems/${item.slug}`}
                          className="font-medium text-[var(--text-primary)] transition-colors hover:text-emerald-600 dark:hover:text-emerald-400"
                        >
                          <span className="mr-2 font-mono text-xs text-[var(--text-muted)]">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          {item.title}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <TrackBadge track={item.track} />
                          {item.source === "ai_generated" && <AiUnreviewedBadge />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--text-secondary)]">
                        {SKILL_MAP[item.primarySkill]?.name ?? item.primarySkill}
                      </td>
                      <td className="px-4 py-3">
                        <DifficultyBadge difficulty={item.difficulty} />
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--text-muted)]">
                        {item.publicTestCount}P / {item.hiddenTestCount}H
                      </td>
                      <td className="px-4 py-3 text-right">
                        <DialectBadges
                          mysqlSolved={item.status.mysqlSolved}
                          postgresSolved={item.status.postgresSolved}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function ProblemsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-xs text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> Loading problem bank…
        </div>
      }
    >
      <ProblemsContent />
    </Suspense>
  );
}
