import { z } from "zod";
import { DifficultySchema, TableMetadataSchema } from "./problem.js";

export const BusinessCaseCheckpointSchema = z.object({
  id: z.string().min(1),
  /** Shown ONLY once the learner hits this checkpoint (never shown before). */
  label: z.string().min(1),
  /** Grading rubric for the AI interviewer (hidden from the learner). */
  criteria: z.string().min(1),
  /** Guiding question shown when the learner misses this checkpoint (never spoils the answer). */
  hintQuestion: z.string().min(1),
  /** Offline fallback matching signals: every group needs at least one keyword hit in conclusion + queries. */
  keywordGroups: z.array(z.array(z.string().min(1)).min(1)).min(1),
});

export type BusinessCaseCheckpoint = z.infer<typeof BusinessCaseCheckpointSchema>;

export const BusinessCaseSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  order: z.number().int().positive(),
  title: z.string().min(1),
  difficulty: DifficultySchema.default("medium"),
  estimatedMinutes: z.number().int().positive().default(20),
  /** Vague real-world stakeholder prompt. */
  promptMd: z.string().min(1),
  /** Neutral background context (role, metric definition) without giving away the root cause. */
  contextMd: z.string().min(1),
  schemaMetadata: z.object({
    tables: z.array(TableMetadataSchema).min(1),
  }),
  ddl: z.object({
    mysql: z.string().min(1),
    postgres: z.string().min(1),
  }),
  seed: z.object({
    mysql: z.string().min(1),
    postgres: z.string().min(1),
  }),
  /** Hidden grading checkpoints (never sent directly to the frontend). */
  checkpoints: z.array(BusinessCaseCheckpointSchema).min(2),
  /** Sanity query verified on both MySQL and PG to ensure seed parity. */
  verificationQuery: z.object({
    mysql: z.string().min(1),
    postgres: z.string().min(1),
  }),
});

export type BusinessCase = z.infer<typeof BusinessCaseSchema>;

/** Sanitized business case sent to the frontend (hides checkpoints). */
export interface PublicBusinessCaseSummary {
  id: string;
  slug: string;
  order: number;
  title: string;
  difficulty: z.infer<typeof DifficultySchema>;
  estimatedMinutes: number;
  promptMd: string;
  tableCount: number;
  totalCheckpoints: number;
  bestHitCount: number;
  attempts: number;
  completed: boolean;
}

export interface PublicBusinessCaseDetail extends PublicBusinessCaseSummary {
  contextMd: string;
  schemaMetadata: BusinessCase["schemaMetadata"];
  ddl: BusinessCase["ddl"];
}

export interface CaseCheckpointHit {
  id: string;
  label: string;
  evidence: string;
}

export interface CaseGradeResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  caseId: string;
  hitCheckpoints: CaseCheckpointHit[];
  totalCheckpoints: number;
  missingCount: number;
  /** Guiding questions only — never names or reveals missing checkpoints directly. */
  hintQuestions: string[];
  interviewerSummary: string;
  completed: boolean;
  aiError?: string;
}
