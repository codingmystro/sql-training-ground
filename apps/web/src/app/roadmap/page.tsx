"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Loader2,
  Lock,
  Play,
  Sparkles,
  Unlock,
} from "lucide-react";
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
      <div className="flex min-h-[60vh] items-center justify-center text-sm text-[var(--text-muted)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading 34-skill roadmap...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center text-sm text-rose-500">
        Failed to load roadmap.
      </div>
    );
  }

  const coreGroups = groupSkills(data.roadmap.filter((s) => s.track === "sql50_core"));
  const advGroups = groupSkills(data.roadmap.filter((s) => s.track === "advanced"));

  const masteredCount = data.roadmap.filter((s) => s.status === "mastered").length;
  const availableCount = data.roadmap.filter((s) => s.status === "available" || s.status === "in_progress").length;

  return (
    <div className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 dark:text-sky-400">
            <Sparkles className="h-3.5 w-3.5" />
            SQL 50 Foundation → Advanced Production SQL
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            34-Skill Interactive Roadmap
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Complete prerequisite skills (Mastery ≥ 60% or ≥ 1 solved) to unlock deeper Advanced SQL patterns. You can still jump into any skill directly at any time.
          </p>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
            Mastered: {masteredCount} / 34
          </div>
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 font-semibold text-sky-700 dark:text-sky-300">
            Active / Ready: {availableCount}
          </div>
        </div>
      </div>

      {/* Track 1 */}
      <TrackSection
        title="Track 1 · Core & LeetCode SQL 50 Foundation"
        subtitle="20 core relational skills covering NULL 3-valued logic, anti-joins, fan-out prevention, strict grouping, and ranking."
        accent="sky"
        groups={coreGroups}
        launchingSkill={launchingSkill}
        onDrillSkill={(id) => void handleDrillSkill(id)}
      />

      {/* Track 2 */}
      <TrackSection
        title="Track 2 · Advanced & Production SQL"
        subtitle="14 advanced skills covering RANGE window frames, sessionization, Gaps & Islands, overlapping intervals, recursive graphs, JSON, and EXPLAIN sargability."
        accent="purple"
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
  title,
  subtitle,
  accent,
  groups,
  launchingSkill,
  onDrillSkill,
}: {
  title: string;
  subtitle: string;
  accent: "sky" | "purple";
  groups: Array<{ groupLabel: string; nodes: RoadmapSkillNode[] }>;
  launchingSkill: string | null;
  onDrillSkill: (skillId: SkillId) => void;
}) {
  return (
    <section className="space-y-4">
      <div className="border-l-4 pl-3.5" style={{ borderColor: accent === "sky" ? "#0ea5e9" : "#a855f7" }}>
        <h2 className="text-lg font-bold text-[var(--text-primary)]">{title}</h2>
        <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
      </div>

      <div className="space-y-4">
        {groups.map((grp) => (
          <div
            key={grp.groupLabel}
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4"
          >
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              {grp.groupLabel}
            </h3>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              {grp.nodes.map((node) => {
                const statusBadge =
                  node.status === "mastered"
                    ? {
                        label: "Mastered",
                        icon: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />,
                        cls: "border-emerald-500/40 bg-emerald-500/[0.08]",
                      }
                    : node.status === "in_progress"
                      ? {
                          label: "In Progress",
                          icon: <CircleDot className="h-3.5 w-3.5 text-amber-500" />,
                          cls: "border-amber-500/40 bg-amber-500/[0.06]",
                        }
                      : node.status === "available"
                        ? {
                            label: "Ready",
                            icon: <Unlock className="h-3.5 w-3.5 text-sky-500" />,
                            cls: "border-sky-500/35 bg-[var(--bg-elevated)]",
                          }
                        : {
                            label: "Prereq Pending",
                            icon: <Lock className="h-3.5 w-3.5 text-[var(--text-muted)]" />,
                            cls: "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 opacity-80",
                          };

                return (
                  <div
                    key={node.skillId}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${statusBadge.cls}`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {statusBadge.icon}
                          <span className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
                            #{String(node.order).padStart(2, "0")}
                          </span>
                        </div>
                        <span className="font-mono text-xs font-bold text-[var(--text-primary)]">
                          {node.masteryScore}%
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-semibold text-[var(--text-primary)]">{node.name}</h4>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {node.summary}
                        </p>
                      </div>

                      {node.prerequisites.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5 text-[10px] text-[var(--text-muted)]">
                          <span>Prereq:</span>
                          {node.prerequisites.map((pid) => (
                            <span
                              key={pid}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.5"
                            >
                              {SKILL_MAP[pid]?.name ?? pid}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-xs">
                      <Link
                        href={`/problems?skill=${node.skillId}`}
                        className="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                      >
                        {node.solvedProblems}/{node.totalProblems} solved
                      </Link>
                      <button
                        type="button"
                        disabled={launchingSkill === node.skillId || node.totalProblems === 0}
                        onClick={() => onDrillSkill(node.skillId)}
                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600/90 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                      >
                        {launchingSkill === node.skillId ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Play className="h-3 w-3 fill-current" />
                        )}
                        Drill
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
