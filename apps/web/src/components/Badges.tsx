import type { Difficulty, Track, Verdict } from "@/lib/types";

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const styles: Record<Difficulty, string> = {
    easy: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/25",
    medium: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25",
    hard: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/25",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold capitalize ${styles[difficulty]}`}>
      {difficulty}
    </span>
  );
}

export function TrackBadge({ track }: { track: Track }) {
  const isAdv = track === "advanced";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${
        isAdv
          ? "border-purple-500/30 bg-purple-500/10 text-purple-700 dark:text-purple-300"
          : "border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
      }`}
    >
      {isAdv ? "Advanced SQL" : "SQL 50 Core"}
    </span>
  );
}

export function VerdictBadge({ verdict }: { verdict: Verdict }) {
  const map: Record<Verdict, { label: string; cls: string }> = {
    AC: {
      label: "Accepted",
      cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
    },
    WA: {
      label: "Wrong Answer",
      cls: "bg-rose-500/15 text-rose-700 dark:text-rose-400 border-rose-500/30",
    },
    TLE: {
      label: "Time Limit Exceeded",
      cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30",
    },
    RE: {
      label: "Runtime Error",
      cls: "bg-orange-500/15 text-orange-700 dark:text-orange-400 border-orange-500/30",
    },
    SE: {
      label: "Syntax Error",
      cls: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30",
    },
  };
  const info = map[verdict];
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${info.cls}`}>
      {info.label}
    </span>
  );
}

export function DialectBadges({
  mysqlSolved,
  postgresSolved,
}: {
  mysqlSolved: boolean;
  postgresSolved: boolean;
}) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span
        title={mysqlSolved ? "Solved in MySQL 8" : "Not solved in MySQL 8"}
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
          mysqlSolved
            ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300"
            : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] opacity-60"
        }`}
      >
        MySQL {mysqlSolved ? "✓" : "·"}
      </span>
      <span
        title={postgresSolved ? "Solved in PostgreSQL 16" : "Not solved in PostgreSQL 16"}
        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${
          postgresSolved
            ? "border-sky-500/40 bg-sky-500/15 text-sky-700 dark:text-sky-300"
            : "border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] opacity-60"
        }`}
      >
        PG {postgresSolved ? "✓" : "·"}
      </span>
    </div>
  );
}
