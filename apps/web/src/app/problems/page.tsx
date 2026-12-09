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
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">Problem Bank</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Every curated and AI-generated problem passes 3-stage real-engine verification on MySQL 8.0 &amp; PostgreSQL 16.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs text-[var(--text-muted)]">
            Showing <strong className="text-[var(--text-primary)]">{items.length}</strong> problem
            {items.length === 1 ? "" : "s"}
          </div>
          <button
            type="button"
            onClick={() => setShowGenerator(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-500"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Generate AI Problem</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-[var(--text-muted)]" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by title, skill, or trap..."
            className="h-8 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-sky-500 focus:outline-none"
          />
        </div>

        <select
          value={track}
          onChange={(e) => setTrack(e.target.value)}
          className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All Tracks</option>
          <option value="sql50_core">SQL 50 Core</option>
          <option value="advanced">Advanced SQL</option>
        </select>

        <select
          value={difficulty}
          onChange={(e) => setDifficulty(e.target.value)}
          className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All Difficulties</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All Statuses</option>
          <option value="unsolved">Unsolved</option>
          <option value="due">Due for Review (SM-2)</option>
          <option value="single_dialect">Dual-Dialect Challenge (1 of 2 Solved)</option>
          <option value="solved">Solved (Any Dialect)</option>
          <option value="solved_both">Solved (Both MySQL &amp; PG)</option>
        </select>

        <select
          value={source}
          onChange={(e) => setSource(e.target.value)}
          className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs text-[var(--text-primary)]"
        >
          <option value="">All Sources</option>
          <option value="curated">Curated</option>
          <option value="ai_generated">AI Generated</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" /> Clear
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
            <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/40 bg-sky-500/10 px-2.5 py-0.5 font-medium text-sky-700 dark:text-sky-300">
              Skill: {SKILL_MAP[skill as keyof typeof SKILL_MAP]?.name ?? skill}
              <button type="button" onClick={() => setSkill("")}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
          {trap && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 font-medium text-amber-700 dark:text-amber-300">
              Trap: {TRAP_MAP[trap as keyof typeof TRAP_MAP]?.label ?? trap}
              <button type="button" onClick={() => setTrap("")}>
                <X className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}

      {/* Problem Table */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
        {loading ? (
          <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading problems...
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            No problems match the selected filters.
          </div>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <th className="px-4 py-3">Problem</th>
                <th className="px-4 py-3">Track</th>
                <th className="px-4 py-3">Primary Skill</th>
                <th className="px-4 py-3">Difficulty</th>
                <th className="px-4 py-3">Tests</th>
                <th className="px-4 py-3 text-right">Dialect Progress</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {items.map((item, idx) => (
                <tr key={item.id} className="transition hover:bg-[var(--bg-elevated)]/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/problems/${item.slug}`}
                      className="font-semibold text-[var(--text-primary)] hover:text-emerald-600 dark:hover:text-emerald-400"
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
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading problem bank...
        </div>
      }
    >
      <ProblemsContent />
    </Suspense>
  );
}
