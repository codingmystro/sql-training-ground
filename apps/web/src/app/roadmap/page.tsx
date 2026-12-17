"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CheckCircle2, CircleDot, Loader2, Lock, Play, Unlock } from "lucide-react";
import { SKILL_MAP } from "@stg/shared";
import { api } from "@/lib/api";
import { saveActiveSession } from "@/lib/session-storage";
import type { RoadmapResponse, RoadmapSkillNode, SkillId } from "@/lib/types";

export default function RoadmapPage() {
  const router = useRouter();
  const [data, setData] = useState<RoadmapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [launchingSkill, setLaunchingSkill] = useState<string | null>(null);

  useEffect(() => {
    api
      .getRoadmap()
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, []);

  const handleDrillSkill = async (skillId: SkillId) => {
    setLaunchingSkill(skillId);
    try {
      const session = await api.createAdaptiveSession({
        mode: "topic_focus",
        skillId,
        count: 4,
      });
      if (session.items.length > 0) {
        saveActiveSession(session);
        const first = session.items[0]!;
        router.push(`/problems/${first.slug}?session=${session.sessionId}&dialect=${first.suggestedDialect}`);
      } else {
        router.push(`/problems?skill=${skillId}`);
      }
    } finally {
      setLaunchingSkill(null);
    }
  };

  if (loading) {
    return (
      <div
        className="mx-auto max-w-[1280px] space-y-6 px-4 py-6 sm:px-6"
        aria-busy="true"
        aria-label="Loading roadmap"
      >
        <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
          <div className="h-7 w-64 animate-pulse rounded bg-[var(--bg-elevated)]" />
          <div className="h-4 w-96 max-w-full animate-pulse rounded bg-[var(--bg-elevated)]" />
        </div>
        <div className="h-72 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]" />
        <div className="h-72 animate-pulse rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 text-sm">
        <div role="alert" className="rounded-md border border-rose-500/35 bg-rose-500/10 p-4 text-rose-700 dark:text-rose-300">
          Failed to load roadmap.
        </div>
      </div>
    );
  }

  const coreGroups = groupSkills(data.roadmap.filter((s) => s.track === "sql50_core"));
  const advGroups = groupSkills(data.roadmap.filter((s) => s.track === "advanced"));

  const masteredCount = data.roadmap.filter((s) => s.status === "mastered").length;
  const availableCount = data.roadmap.filter((s) => s.status === "available" || s.status === "in_progress").length;

  return (
    <div className="mx-auto max-w-[1280px] space-y-8 px-4 py-6 sm:px-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
            34-skill SQL roadmap
          </h1>
          <p className="max-w-[70ch] text-xs leading-relaxed text-[var(--text-secondary)]">
            Complete prerequisite skills (mastery ≥ 60% or ≥ 1 solved) to unlock deeper production SQL patterns. You can
            still drill any skill directly at any time.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
          <div className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 font-medium text-emerald-700 dark:text-emerald-300">
            Mastered <strong className="font-mono">{masteredCount}/34</strong>
          </div>
          <div className="rounded border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 font-medium text-sky-700 dark:text-sky-300">
            Active / ready <strong className="font-mono">{availableCount}</strong>
          </div>
        </div>
      </header>

      {/* Track 1 */}
      <TrackSection
        trackIndex="Track 01"
        title="Core & SQL 50 foundation"
        subtitle="20 core relational skills covering NULL 3-valued logic, anti-joins, fan-out prevention, strict grouping, and ranking."
        accent="sky"
        groups={coreGroups}
        launchingSkill={launchingSkill}
        onDrillSkill={(id) => void handleDrillSkill(id)}
      />

      {/* Track 2 */}
      <TrackSection
        trackIndex="Track 02"
        title="Advanced & production SQL"
        subtitle="14 advanced skills covering RANGE window frames, sessionization, Gaps & Islands, overlapping intervals, recursive graphs, JSON, and EXPLAIN sargability."
        accent="amber"
        groups={advGroups}
        launchingSkill={launchingSkill}
        onDrillSkill={(id) => void handleDrillSkill(id)}
      />
    </div>
  );
}

function groupSkills(nodes: RoadmapSkillNode[]): Array<{ groupLabel: string; nodes: RoadmapSkillNode[] }> {
  const map = new Map<string, RoadmapSkillNode[]>();
  for (const n of nodes) {
    const arr = map.get(n.groupLabel) ?? [];
    arr.push(n);
    map.set(n.groupLabel, arr);
  }
  return Array.from(map.entries()).map(([groupLabel, list]) => ({ groupLabel, nodes: list }));
}

function TrackSection({
  trackIndex,
  title,
  subtitle,
  accent,
  groups,
  launchingSkill,
  onDrillSkill,
}: {
  trackIndex: string;
  title: string;
  subtitle: string;
  accent: "sky" | "amber";
  groups: Array<{ groupLabel: string; nodes: RoadmapSkillNode[] }>;
  launchingSkill: string | null;
  onDrillSkill: (skillId: SkillId) => void;
}) {
  const accentText =
    accent === "sky" ? "text-sky-700 dark:text-sky-400" : "text-amber-700 dark:text-amber-400";

  return (
    <section className="space-y-4">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <span className={`font-mono text-xs font-semibold ${accentText}`}>{trackIndex}</span>
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{title}</h2>
        </div>
        <p className="max-w-[72ch] text-xs leading-relaxed text-[var(--text-muted)]">{subtitle}</p>
      </div>

      <div className="space-y-4">
        {groups.map((grp) => (
          <div
            key={grp.groupLabel}
            className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]"
          >
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-4 py-2.5">
              <h3 className="text-xs font-semibold text-[var(--text-primary)]">{grp.groupLabel}</h3>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {grp.nodes.map((node) => {
                const statusMeta =
                  node.status === "mastered"
                    ? {
                        label: "Mastered",
                        icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />,
                        bar: "bg-emerald-500",
                      }
                    : node.status === "in_progress"
                      ? {
                          label: "In progress",
                          icon: <CircleDot className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />,
                          bar: "bg-amber-500",
                        }
                      : node.status === "available"
                        ? {
                            label: "Ready",
                            icon: <Unlock className="h-4 w-4 shrink-0 text-sky-500" aria-hidden="true" />,
                            bar: "bg-sky-500",
                          }
                        : {
                            label: "Prereq pending",
                            icon: <Lock className="h-4 w-4 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />,
                            bar: "bg-[var(--border-strong)]",
                          };

                return (
                  <div
                    key={node.skillId}
                    className={`flex flex-col justify-between gap-3 px-4 py-3 text-xs transition hover:bg-[var(--bg-elevated)]/50 md:flex-row md:items-center ${
                      node.status === "locked" ? "opacity-80" : ""
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <div className="mt-0.5 flex shrink-0 items-center gap-2">
                        {statusMeta.icon}
                        <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                          #{String(node.order).padStart(2, "0")}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-semibold text-[var(--text-primary)]">{node.name}</h4>
                          <span className="text-[11px] text-[var(--text-muted)]">· {statusMeta.label}</span>
                        </div>
                        <p className="max-w-[68ch] leading-relaxed text-[var(--text-secondary)]">{node.summary}</p>
                        {node.prerequisites.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[11px] text-[var(--text-muted)]">
                            <span>Prereq:</span>
                            {node.prerequisites.map((pid) => (
                              <span
                                key={pid}
                                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10.5px]"
                              >
                                {SKILL_MAP[pid]?.name ?? pid}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pl-10 md:justify-end md:pl-0">
                      <div className="flex items-center gap-2">
                        <div
                          className="h-1.5 w-16 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                          aria-hidden="true"
                        >
                          <div
                            className={`h-full rounded-full ${statusMeta.bar}`}
                            style={{ width: `${Math.min(100, Math.max(0, node.masteryScore))}%` }}
                          />
                        </div>
                        <span className="w-9 text-right font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                          {node.masteryScore}%
                        </span>
                      </div>

                      <Link
                        href={`/problems?skill=${node.skillId}`}
                        className="w-20 text-right font-mono text-[11px] tabular-nums text-[var(--text-secondary)] hover:text-sky-600 hover:underline dark:hover:text-sky-400"
                      >
                        {node.solvedProblems}/{node.totalProblems} solved
                      </Link>

                      <button
                        type="button"
                        disabled={launchingSkill === node.skillId || node.totalProblems === 0}
                        onClick={() => onDrillSkill(node.skillId)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {launchingSkill === node.skillId ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                        )}
                        <span>Drill</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
