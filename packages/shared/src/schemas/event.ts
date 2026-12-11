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
  /** v1.3.0+: result of the big-data speed check (only on AC submits of problems that have one). */
  performanceStatus: z.enum(["fast", "average", "slow", "not_measured"]).optional(),
  /** v1.3.0+: number of neatness notes on an AC submit (0 = neat). */
  styleNotes: z.number().int().nonnegative().optional(),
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
 * Dragon Warrior Training (practice rounds). Kept OUT of HistoryEventSchema on purpose:
 * these markers have no problemId, and every HistoryEvent consumer (SRS, recompute,
 * weakness report) assumes one. They live in the same history/*.jsonl files so they sync
 * across machines; an older app version simply fails to parse them and skips the line.
 *
 * Which mode/round a submission belongs to is derived from its timestamp, so existing
 * history needs no migration (it is all Normal Practice).
 */
export const TrainingModeEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("training_mode"),
  ts: z.string(),
  machineId: z.string().min(1),
  /** true = enter Dragon Warrior Training, false = back to Normal Practice. */
  enabled: z.boolean(),
});

export const RoundStartedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("round_started"),
  ts: z.string(),
  machineId: z.string().min(1),
  round: z.number().int().min(2),
});

export const TrainingEventSchema = z.discriminatedUnion("type", [
  TrainingModeEventSchema,
  RoundStartedEventSchema,
]);

export type TrainingModeEvent = z.infer<typeof TrainingModeEventSchema>;
export type RoundStartedEvent = z.infer<typeof RoundStartedEventSchema>;
export type TrainingEvent = z.infer<typeof TrainingEventSchema>;

export const InterviewSpeedTierSchema = z.enum(["quick", "average", "slow", "not_measured"]);
export type InterviewSpeedTier = z.infer<typeof InterviewSpeedTierSchema>;

export const InterviewQuestionResultSchema = z.object({
  problemId: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  difficulty: z.enum(["easy", "medium", "hard"]),
  solved: z.boolean(),
  verdict: VerdictSchema.optional(),
  timeSpentSec: z.number().int().nonnegative(),
  speedTier: InterviewSpeedTierSchema.default("not_measured"),
});
export type InterviewQuestionResult = z.infer<typeof InterviewQuestionResultSchema>;

/**
 * Timed Interview Mode attempt saved to monthly JSONL history so progress shows on Profile
 * and syncs conflict-free across machines. Kept outside HistoryEventSchema so SRS and
 * mastery stats stay unaffected.
 */
export const InterviewAttemptEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("interview_attempt"),
  ts: z.string(),
  machineId: z.string().min(1),
  sessionId: z.string().min(1),
  timeLimitSec: z.number().int().positive(),
  totalTimeSec: z.number().int().nonnegative(),
  timedOut: z.boolean().default(false),
  solvedCount: z.number().int().nonnegative(),
  totalQuestions: z.number().int().positive(),
  results: z.array(InterviewQuestionResultSchema).min(1),
});
export type InterviewAttemptEvent = z.infer<typeof InterviewAttemptEventSchema>;

/**
 * Open-Ended Business Case grading record saved to monthly JSONL history.
 */
export const CaseEvaluatedEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal("case_evaluated"),
  ts: z.string(),
  machineId: z.string().min(1),
  caseId: z.string().min(1),
  slug: z.string().min(1),
  hitCheckpointIds: z.array(z.string()),
  totalCheckpoints: z.number().int().positive(),
  queryCount: z.number().int().nonnegative(),
});
export type CaseEvaluatedEvent = z.infer<typeof CaseEvaluatedEventSchema>;

export const InterviewEventSchema = z.discriminatedUnion("type", [
  InterviewAttemptEventSchema,
  CaseEvaluatedEventSchema,
]);
export type InterviewEvent = z.infer<typeof InterviewEventSchema>;
