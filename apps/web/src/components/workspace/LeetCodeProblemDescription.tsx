"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  KeyRound,
  Lightbulb,
} from "lucide-react";
import { SKILL_MAP, TRAP_MAP } from "@stg/shared";
import type { Dialect, ProblemExamplePreview, PublicProblemDetail } from "@/lib/types";
import { DifficultyBadge } from "../Badges";
import { MarkdownView } from "../MarkdownView";

interface LeetCodeProblemDescriptionProps {
  problem: PublicProblemDetail;
  dialect: Dialect;
  examples: ProblemExamplePreview[];
  revealedHintTier: 0 | 1 | 2 | 3;
  onUnlockHint: (tier: 1 | 2 | 3) => void;
  blindMode?: boolean;
  blindQuestionIndex?: number;
}

function formatCell(val: string | number | boolean | null | undefined) {
  if (val === null || val === undefined) {
    return <span className="italic text-[var(--text-muted)]">NULL</span>;
  }
  if (typeof val === "boolean") {
    return val ? "true" : "false";
  }
  return String(val);
}

function stripInlineTextExample(md: string): string {
  return md.replace(/\n+(?:#{1,4}\s*Example\b|\*\*Example\b)[\s\S]*$/i, "").trim();
}

export function LeetCodeProblemDescription({
  problem,
  dialect,
  examples,
  revealedHintTier,
  onUnlockHint,
  blindMode = false,
  blindQuestionIndex,
}: LeetCodeProblemDescriptionProps) {
  const [showDdl, setShowDdl] = useState(false);
  const [copiedDdl, setCopiedDdl] = useState(false);
  const [showDialectNotes, setShowDialectNotes] = useState(false);
  const [showHints, setShowHints] = useState(false);
  const [showTraps, setShowTraps] = useState(false);

  const primarySkillInfo = SKILL_MAP[problem.primarySkill];
  const currentDdl = dialect === "mysql" ? problem.ddl.mysql : problem.ddl.postgres;
  const visibleExamples = examples.slice(0, 1);
  const cleanStatementMd =
    visibleExamples.length > 0 ? stripInlineTextExample(problem.statementMd) : problem.statementMd;

  const headingPrefix = blindMode
    ? blindQuestionIndex !== undefined
      ? `Q${blindQuestionIndex + 1}. `
      : ""
    : problem.displayNumber
      ? `${problem.displayNumber}. `
      : "";

  const handleCopyDdl = () => {
    void navigator.clipboard?.writeText(currentDdl);
    setCopiedDdl(true);
    setTimeout(() => setCopiedDdl(false), 1500);
  };

  return (
    <div className="space-y-5 text-sm">
      {/* LeetCode-style Numbered Title inside Description */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            {headingPrefix}
            {problem.title}
          </h1>
          {!blindMode && <DifficultyBadge difficulty={problem.difficulty} />}
          {!blindMode && problem.status.needsIndependentRetry && (
            <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
              Viewed Solution · Needs Retry
            </span>
          )}
        </div>

        {/* Compact Metadata + LeetCode-style "SQL Schema" Toggle */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!blindMode && (
            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-medium text-[var(--text-secondary)]">
              {primarySkillInfo?.name ?? problem.primarySkill}
            </span>
          )}

          <button
            type="button"
            onClick={() => setShowDdl((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium transition ${
              showDdl
                ? "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Code2 className="h-3.5 w-3.5" />
            <span>SQL Schema</span>
          </button>

          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[var(--text-muted)]">
            Order: {problem.gradingRules.orderSensitive ? "Strict" : "Any order"}
          </span>
        </div>
      </div>

      {/* Collapsible Raw DDL (CREATE TABLE) */}
      {showDdl && (
        <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-2 text-xs">
            <span className="font-semibold text-[var(--text-secondary)]">
              SQL Schema ({dialect === "mysql" ? "MySQL 8.0" : "PostgreSQL 16"})
            </span>
            <button
              type="button"
              onClick={handleCopyDdl}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copiedDdl ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              <span>{copiedDdl ? "Copied" : "Copy DDL"}</span>
            </button>
          </div>
          <pre className="max-h-60 overflow-auto p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
            {currentDdl}
          </pre>
        </div>
      )}

      {/* LeetCode-Style Schema Tables (Column Name | Type + PK/Table Description) */}
      <div className="space-y-4">
        {problem.schemaMetadata.tables.map((table) => {
          const pks = table.columns.filter((c) => c.isPrimaryKey).map((c) => c.name);
          return (
            <div key={table.name} className="space-y-1.5">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Table:{" "}
                <code className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[13px] font-bold">
                  {table.name}
                </code>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
                <table className="w-full border-collapse text-left font-mono text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                      <th className="w-1/2 border-r border-[var(--border-subtle)] px-3 py-1.5 font-semibold">
                        Column Name
                      </th>
                      <th className="w-1/2 px-3 py-1.5 font-semibold">Type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-panel)]">
                    {table.columns.map((col) => (
                      <tr key={col.name}>
                        <td className="border-r border-[var(--border-subtle)] px-3 py-1.5 text-[var(--text-primary)]">
                          <span className="inline-flex items-center gap-1.5">
                            <span>{col.name}</span>
                            {col.isPrimaryKey && (
                              <span
                                title="Primary Key"
                                className="inline-flex items-center gap-0.5 rounded bg-amber-500/15 px-1 py-0.2 text-[10px] font-sans font-semibold text-amber-700 dark:text-amber-300"
                              >
                                <KeyRound className="h-2.5 w-2.5" />
                                PK
                              </span>
                            )}
                          </span>
                        </td>
                        <td className="px-3 py-1.5 text-[var(--text-secondary)]">
                          <span>{col.type}</span>
                          {col.nullable && (
                            <span className="ml-1.5 font-sans text-[10px] text-[var(--text-muted)]">
                              (nullable)
                            </span>
                          )}
                          {col.description && (
                            <span className="ml-2 font-sans text-[11px] text-[var(--text-muted)]">
                              — {col.description}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {(pks.length > 0 || table.description) && (
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {pks.length > 0 && (
                    <span>
                      <code className="font-mono text-[var(--text-secondary)]">({pks.join(", ")})</code> is the primary key for this table.{" "}
                    </span>
                  )}
                  {table.description && <span>{table.description}</span>}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Problem Statement */}
      <div className="border-t border-[var(--border-subtle)] pt-4">
        <MarkdownView content={cleanStatementMd} />
      </div>

      {problem.constraintsMd && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
          <div className="mb-1.5 font-semibold text-[var(--text-secondary)]">Notes &amp; Constraints</div>
          <MarkdownView content={problem.constraintsMd} />
        </div>
      )}

      {/* Single Clean LeetCode-Style Example (Input Tables -> Expected Output) */}
      {visibleExamples.length > 0 && (
        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
          {visibleExamples.map((ex, idx) => (
            <div key={ex.testId} className="space-y-3">
              <div className="flex items-baseline gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">Example {idx + 1}:</h3>
                {ex.name && (
                  <span className="text-xs text-[var(--text-muted)]">{ex.name}</span>
                )}
              </div>

              {/* Input Tables */}
              <div className="space-y-2.5 pl-1">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">Input:</div>
                {ex.inputTables.map((tbl) => (
                  <div key={tbl.name} className="space-y-1">
                    <div className="font-mono text-xs text-[var(--text-secondary)]">
                      <span className="font-semibold text-[var(--text-primary)]">{tbl.name}</span> table:
                    </div>
                    <DataGridTable columns={tbl.columns} rows={tbl.rows} />
                  </div>
                ))}
              </div>

              {/* Expected Output Table */}
              <div className="space-y-1.5 pl-1">
                <div className="text-xs font-semibold text-[var(--text-secondary)]">Output:</div>
                <DataGridTable columns={ex.output.columns} rows={ex.output.rows} highlightHeader />
              </div>

              {ex.description && (
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                  <strong className="text-[var(--text-primary)]">Explanation:</strong> {ex.description}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Compact Collapsible Extras (hidden in Blind Mock Test mode) */}
      {!blindMode && (
      <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4 text-xs">
        {/* Dialect Notes */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setShowDialectNotes((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {showDialectNotes ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <Lightbulb className="h-3.5 w-3.5 text-sky-500" />
              <span>MySQL 8 vs PostgreSQL 16 Notes</span>
            </span>
          </button>
          {showDialectNotes && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] px-3 py-2.5 text-[var(--text-secondary)]">
              <div>
                <span className="font-semibold text-amber-700 dark:text-amber-300">MySQL 8: </span>
                <span>{problem.dialectNotes.mysql}</span>
              </div>
              <div>
                <span className="font-semibold text-sky-700 dark:text-sky-300">PostgreSQL 16: </span>
                <span>{problem.dialectNotes.postgres}</span>
              </div>
            </div>
          )}
        </div>

        {/* Progressive Hints */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setShowHints((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {showHints ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <span>Hints ({revealedHintTier}/3 unlocked)</span>
            </span>
          </button>
          {showHints && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] px-3 py-2.5">
              {([1, 2, 3] as const).map((tier) => {
                const unlocked = revealedHintTier >= tier;
                return (
                  <div key={tier} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2.5">
                    {unlocked ? (
                      <div className="text-[var(--text-primary)]">
                        <span className="mr-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                          Hint {tier}:
                        </span>
                        {problem.hints[tier - 1] ?? ""}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--text-muted)]">Hint {tier}</span>
                        <button
                          type="button"
                          onClick={() => onUnlockHint(tier)}
                          className="font-semibold text-sky-600 hover:underline dark:text-sky-400"
                        >
                          Unlock
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Edge-Case Traps (Spoiler) */}
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
          <button
            type="button"
            onClick={() => setShowTraps((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-2 font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              {showTraps ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
              <span>Edge-Case Traps Tested ({problem.traps.length} · spoiler)</span>
            </span>
          </button>
          {showTraps && (
            <div className="flex flex-wrap gap-1.5 border-t border-[var(--border-subtle)] px-3 py-2.5">
              {problem.traps.map((tag) => (
                <span
                  key={tag}
                  title={TRAP_MAP[tag]?.description}
                  className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300"
                >
                  {TRAP_MAP[tag]?.label ?? tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

function DataGridTable({
  columns,
  rows,
  highlightHeader = false,
}: {
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
  highlightHeader?: boolean;
}) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
      <table className="w-full border-collapse text-left font-mono text-xs">
        <thead>
          <tr
            className={`border-b border-[var(--border-subtle)] ${
              highlightHeader
                ? "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
            }`}
          >
            {columns.map((col, i) => (
              <th
                key={`${col}-${i}`}
                className="border-r border-[var(--border-subtle)] px-2.5 py-1.5 font-semibold last:border-r-0"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)] bg-[var(--bg-panel)]">
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(columns.length, 1)}
                className="px-3 py-2 text-center font-sans italic text-[var(--text-muted)]"
              >
                (0 rows — empty result)
              </td>
            </tr>
          ) : (
            rows.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[var(--bg-elevated)]/50">
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className="whitespace-nowrap border-r border-[var(--border-subtle)] px-2.5 py-1.5 text-[var(--text-primary)] last:border-r-0"
                  >
                    {formatCell(cell)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
