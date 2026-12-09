import { z } from "zod";
import { DialectSchema, TrapTagSchema } from "./problem.js";

export const VerdictSchema = z.enum(["AC", "WA", "TLE", "RE", "SE"]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const SubmissionEvaluatedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("submission_evaluated"),
  ts: z.string(),
  machineId: z.string().min(1),
  sessionId: z.string().optional(),
  problemId: z.string().min(1),
  dialect: DialectSchema,
  sql: z.string(),
  verdict: VerdictSchema,
  passedTests: z.number().int().nonnegative(),
  totalTests: z.number().int().positive(),
  failedTestIds: z.array(z.string()),
  triggeredTraps: z.array(TrapTagSchema),
  execTimeMs: z.number().nonnegative(),
  hintsUsedMaxTier: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]).default(0),
  durationSec: z.number().nonnegative().default(0),
});

export const HintUsedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("hint_used"),
  ts: z.string(),
  machineId: z.string().min(1),
  problemId: z.string().min(1),
  dialect: DialectSchema,
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

export const ProblemSkippedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("problem_skipped"),
  ts: z.string(),
  machineId: z.string().min(1),
  sessionId: z.string().optional(),
  problemId: z.string().min(1),
  reason: z.string().optional(),
});

export const ProblemBookmarkedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("problem_bookmarked"),
  ts: z.string(),
  machineId: z.string().min(1),
  problemId: z.string().min(1),
  bookmarked: z.boolean(),
});

export const SolutionViewedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("solution_viewed"),
  ts: z.string(),
  machineId: z.string().min(1),
  problemId: z.string().min(1),
  dialect: DialectSchema,
});

export const HistoryEventSchema = z.discriminatedUnion("type", [
  SubmissionEvaluatedEventSchema,
  HintUsedEventSchema,
  ProblemSkippedEventSchema,
  ProblemBookmarkedEventSchema,
  SolutionViewedEventSchema,
]);

export type SubmissionEvaluatedEvent = z.infer<typeof SubmissionEvaluatedEventSchema>;
export type HintUsedEvent = z.infer<typeof HintUsedEventSchema>;
export type SolutionViewedEvent = z.infer<typeof SolutionViewedEventSchema>;
export type HistoryEvent = z.infer<typeof HistoryEventSchema>;

/**
 * Practice rounds. Kept OUT of HistoryEventSchema on purpose: a round marker has no
 * problemId, and every HistoryEvent consumer (SRS, recompute, weakness report) assumes
 * one. It lives in the same history/*.jsonl files so it syncs across machines; an older
 * app version simply fails to parse it and skips the line.
 *
 * A submission's round is derived from its timestamp (the latest round started at or
 * before it), so existing history needs no migration.
 */
export const RoundStartedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("round_started"),
  ts: z.string(),
  machineId: z.string().min(1),
  round: z.number().int().min(2),
});

export type RoundStartedEvent = z.infer<typeof RoundStartedEventSchema>;
