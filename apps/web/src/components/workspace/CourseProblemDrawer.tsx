"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Circle,
  CircleDot,
  Loader2,
  X,
} from "lucide-react";
import { SKILL_MAP } from "@stg/shared";
import type { Dialect, Difficulty, ProblemListItem } from "@/lib/types";
import { DialectBadges } from "../Badges";

const COURSE_TABS: Array<{
  level: Difficulty;
  step: string;
  name: string;
  tagline: string;
  accentText: string;
  barColor: string;
}> = [
  {
    level: "easy",
    step: "Course 1",
    name: "Beginner",
    tagline: "Warm-up SELECT/WHERE, NULL logic, GROUP BY & Basic LEFT JOIN.",
    accentText: "text-emerald-600 dark:text-emerald-400",
    barColor: "bg-emerald-500",
  },
  {
    level: "medium",
    step: "Course 2",
    name: "Intermediate",
    tagline: "SQL 50 traps: Anti-Join, ON vs WHERE, Subqueries, Windows & Dates.",
    accentText: "text-amber-600 dark:text-amber-400",
    barColor: "bg-amber-500",
  },
  {
    level: "hard",
    step: "Course 3",
    name: "Advanced",
    tagline: "Rolling frames, Median, Gaps & Islands, Cohorts, Funnels & Recursive CTE.",
    accentText: "text-rose-600 dark:text-rose-400",
    barColor: "bg-rose-500",
  },
];

export const COURSE_SHORT_LABEL: Record<Difficulty, string> = {
  easy: "Course 1 · Beginner",
  medium: "Course 2 · Intermediate",
  hard: "Course 3 · Advanced",
};

interface CourseProblemDrawerProps {
  open: boolean;
  onClose: () => void;
  currentSlug: string;
  currentDifficulty: Difficulty;
  dialect: Dialect;
  problems: ProblemListItem[];
  loading: boolean;
}

interface SkillGroupBucket {
  groupKey: string;
  groupLabel: string;
  minOrder: number;
  items: ProblemListItem[];
}

export function CourseProblemDrawer({
  open,
  onClose,
  currentSlug,
  currentDifficulty,
  dialect,
  problems,
  loading,
}: CourseProblemDrawerProps) {
  const [selectedLevel, setSelectedLevel] = useState<Difficulty>(currentDifficulty);
  const [showTags, setShowTags] = useState(false);
  const [unsolvedOnly, setUnsolvedOnly] = useState(false);
  const activeItemRef = useRef<HTMLAnchorElement | null>(null);

  // Sync drawer course tab to current problem's course whenever opened or problem changes
  useEffect(() => {
    if (open) {
      setSelectedLevel(currentDifficulty);
    }
  }, [open, currentDifficulty]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  // Auto-scroll active problem into view when drawer opens
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      activeItemRef.current?.scrollIntoView({ block: "nearest" });
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, selectedLevel, currentSlug, problems.length]);

  const courseProblems = useMemo(
    () => problems.filter((p) => p.difficulty === selectedLevel),
    [problems, selectedLevel]
  );

  const solvedCount = useMemo(
    () => courseProblems.filter((p) => p.status.mysqlSolved || p.status.postgresSolved).length,
    [courseProblems]
  );

  const dualSolvedCount = useMemo(
    () => courseProblems.filter((p) => p.status.mysqlSolved && p.status.postgresSolved).length,
    [courseProblems]
  );

  const visibleProblems = useMemo(() => {
    if (!unsolvedOnly) return courseProblems;
    return courseProblems.filter((p) => !p.status.mysqlSolved && !p.status.postgresSolved);
  }, [courseProblems, unsolvedOnly]);

  const groups = useMemo<SkillGroupBucket[]>(() => {
    const byGroup = new Map<string, SkillGroupBucket>();
    for (const item of visibleProblems) {
      const skill = SKILL_MAP[item.primarySkill];
      const groupKey = skill?.group ?? "other";
      const groupLabel = skill?.groupLabel ?? "Other";
      const skillOrder = skill?.order ?? 999;
      const existing = byGroup.get(groupKey);
      if (existing) {
        existing.items.push(item);
        if (skillOrder < existing.minOrder) existing.minOrder = skillOrder;
      } else {
        byGroup.set(groupKey, {
          groupKey,
          groupLabel,
          minOrder: skillOrder,
          items: [item],
        });
      }
    }
    return [...byGroup.values()].sort((a, b) => a.minOrder - b.minOrder);
  }, [visibleProblems]);

  if (!open) return null;

  const activeMeta = COURSE_TABS.find((c) => c.level === selectedLevel) ?? COURSE_TABS[0]!;
  const progressPct = courseProblems.length > 0 ? Math.round((solvedCount / courseProblems.length) * 100) : 0;
  const dialectQuery = dialect === "postgres" ? "?dialect=postgres" : "";

  const diffTextClass: Record<Difficulty, string> = {
    easy: "text-emerald-600 dark:text-emerald-400",
    medium: "text-amber-600 dark:text-amber-400",
    hard: "text-rose-600 dark:text-rose-400",
  };

  return (
    <div
      className="fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Course problem list"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close problem list"
        onClick={onClose}
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
      />

      {/* Slide-over Panel */}
      <aside className="relative z-10 flex h-full w-full max-w-[400px] flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        {/* Top Bar */}
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-[var(--border-subtle)] px-4">
          <Link
            href={`/problems?difficulty=${selectedLevel}`}
            onClick={onClose}
            className="inline-flex items-center gap-1 text-sm font-bold text-[var(--text-primary)] hover:text-sky-500"
            title="Open full Problem Bank filtered to this course"
          >
            <span>
              {activeMeta.step} · {activeMeta.name}
            </span>
            <ChevronRight className="h-4 w-4 text-[var(--text-muted)]" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-slate-200/60 hover:text-[var(--text-primary)] dark:hover:bg-slate-700/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Course Switcher + Progress Summary */}
        <div className="shrink-0 space-y-3 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-3">
          {/* Course Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-0.5 text-xs">
            {COURSE_TABS.map((course) => {
              const active = course.level === selectedLevel;
              return (
                <button
                  key={course.level}
                  type="button"
                  onClick={() => setSelectedLevel(course.level)}
                  className={`rounded-md px-2 py-1 font-semibold transition ${
                    active
                      ? "bg-sky-500/15 text-sky-700 dark:text-sky-300"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {course.name}
                </button>
              );
            })}
          </div>

          {/* Progress Bar + Stats */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">
                  {solvedCount}/{courseProblems.length}
                </strong>{" "}
                solved
                {dualSolvedCount > 0 && (
                  <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                    ({dualSolvedCount} both dialects)
                  </span>
                )}
              </span>
              <span className={`font-semibold ${activeMeta.accentText}`}>{progressPct}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${activeMeta.barColor}`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <label className="inline-flex cursor-pointer select-none items-center gap-1.5">
              <input
                type="checkbox"
                checked={unsolvedOnly}
                onChange={(e) => setUnsolvedOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[var(--border-subtle)] accent-sky-500"
              />
              <span>Unsolved only</span>
            </label>
            <label className="inline-flex cursor-pointer select-none items-center gap-1.5">
              <input
                type="checkbox"
                checked={showTags}
                onChange={(e) => setShowTags(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[var(--border-subtle)] accent-sky-500"
              />
              <span>Show tags</span>
            </label>
          </div>
        </div>

        {/* Grouped Problem List */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading course problems...
            </div>
          ) : groups.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
              {unsolvedOnly
                ? "All problems in this course are solved!"
                : "No problems found in this course."}
            </div>
          ) : (
            groups.map((group) => {
              const groupSolved = group.items.filter(
                (item) => item.status.mysqlSolved || item.status.postgresSolved
              ).length;
              return (
                <section
                  key={group.groupKey}
                  className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[11px] font-semibold text-[var(--text-secondary)]">
                    <span>{group.groupLabel}</span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      {groupSolved}/{group.items.length}
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]/70">
                    {group.items.map((item) => {
                      const isCurrent = item.slug === currentSlug;
                      const bothSolved = item.status.mysqlSolved && item.status.postgresSolved;
                      const anySolved = item.status.mysqlSolved || item.status.postgresSolved;
                      const attempted = item.status.attempts > 0;
                      const skillDef = SKILL_MAP[item.primarySkill];

                      const statusTitle = bothSolved
                        ? "Solved on MySQL 8 & PostgreSQL 16"
                        : item.status.mysqlSolved
                          ? "Solved on MySQL 8"
                          : item.status.postgresSolved
                            ? "Solved on PostgreSQL 16"
                            : attempted
                              ? `Attempted (${item.status.attempts}x), not yet solved`
                              : "Not attempted";

                      return (
                        <Link
                          key={item.id}
                          ref={isCurrent ? activeItemRef : undefined}
                          href={`/problems/${item.slug}${dialectQuery}`}
                          onClick={onClose}
                          className={`flex items-start gap-2.5 px-3 py-2.5 text-xs transition ${
                            isCurrent
                              ? "bg-sky-500/12"
                              : "hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
                          }`}
                        >
                          <span className="mt-0.5 shrink-0" title={statusTitle}>
                            {bothSolved ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                            ) : anySolved ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-400/80" />
                            ) : attempted ? (
                              <CircleDot className="h-4 w-4 text-amber-500" />
                            ) : (
                              <Circle className="h-4 w-4 text-[var(--text-muted)]/50" />
                            )}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span
                                className={`truncate ${
                                  isCurrent
                                    ? "font-semibold text-sky-600 dark:text-sky-400"
                                    : "font-medium text-[var(--text-primary)]"
                                }`}
                                title={`${item.displayNumber ? `${item.displayNumber}. ` : ""}${item.title}`}
                              >
                                {item.displayNumber ? `${item.displayNumber}. ` : ""}
                                {item.title}
                              </span>
                              <span
                                className={`shrink-0 text-[11px] font-medium capitalize ${diffTextClass[item.difficulty]}`}
                              >
                                {item.difficulty}
                              </span>
                            </div>

                            {showTags && (
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                {skillDef && (
                                  <span className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                                    {skillDef.name}
                                  </span>
                                )}
                                <DialectBadges
                                  mysqlSolved={item.status.mysqlSolved}
                                  postgresSolved={item.status.postgresSolved}
                                />
                              </div>
                            )}
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
