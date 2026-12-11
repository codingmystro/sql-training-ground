import { z } from "zod";
import { SKILL_IDS } from "../taxonomy/skills.js";
import { TRAP_TAGS } from "../taxonomy/traps.js";

export const DialectSchema = z.enum(["mysql", "postgres"]);
export type Dialect = z.infer<typeof DialectSchema>;

export const DifficultySchema = z.enum(["easy", "medium", "hard"]);
export type Difficulty = z.infer<typeof DifficultySchema>;

export const TrackSchema = z.enum(["sql50_core", "advanced"]);
export type Track = z.infer<typeof TrackSchema>;

export const SkillIdSchema = z.enum(SKILL_IDS);
export const TrapTagSchema = z.enum(TRAP_TAGS);

export const ColumnMetadataSchema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
  nullable: z.boolean().default(true),
  isPrimaryKey: z.boolean().optional(),
  foreignKey: z
    .object({
      table: z.string().min(1),
      column: z.string().min(1),
    })
    .optional(),
  description: z.string().optional(),
});

export const TableMetadataSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  columns: z.array(ColumnMetadataSchema).min(1),
});

export const TestCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  visibility: z.enum(["public", "hidden"]),
  trapsTested: z.array(TrapTagSchema).default([]),
  description: z.string().optional(),
  seedMysql: z.string(),
  seedPostgres: z.string(),
});
export type TestCase = z.infer<typeof TestCaseSchema>;

export const BuggyQuerySchema = z.object({
  label: z.string().min(1),
  dialect: z.enum(["mysql", "postgres", "both"]),
  sql: z.string().min(1),
  trapTag: TrapTagSchema,
  mustFailTestIds: z.array(z.string().min(1)).min(1),
});
export type BuggyQuery = z.infer<typeof BuggyQuerySchema>;

/**
 * Optional speed check: one hidden big dataset, judged by rows read compared with the
 * reference (see grading/performance.ts). `slowQueries` are correct-but-slow answers the
 * verifier proves are flagged, the same way buggyQueries prove the hidden tests work.
 */
export const SlowQuerySchema = z.object({
  label: z.string().min(1),
  dialect: z.enum(["mysql", "postgres", "both"]),
  sql: z.string().min(1),
});
export type SlowQuery = z.infer<typeof SlowQuerySchema>;

export const PerformanceSpecSchema = z.object({
  /** Place in the "Faster and Cleaner SQL" course (Course Path). */
  lesson: z.object({ order: z.number().int().positive(), title: z.string().min(1) }).optional(),
  description: z.string().min(1),
  seedMysql: z.string().min(1),
  seedPostgres: z.string().min(1),
  /** Rows in the biggest table, shown in messages. */
  datasetRows: z.number().int().positive(),
  /** Above this many times the reference's rows read, the answer is slow. */
  maxRowsReadRatio: z.number().positive().default(8),
  /** Up to this many times it is quick; in between it is average (counts fully). */
  quickRowsReadRatio: z.number().positive().default(3),
  slowQueries: z.array(SlowQuerySchema).min(1),
  /** Other correct, reasonable answers that must NOT be flagged (guards against a budget that is too tight). */
  fastQueries: z.array(SlowQuerySchema).default([]),
});
export type PerformanceSpec = z.infer<typeof PerformanceSpecSchema>;

/**
 * "Tidy this query" lesson: the editor starts with a working but clumsy query (same SQL
 * on both engines). The lesson counts once an accepted answer has no neatness notes.
 * The verifier proves the starter is correct and triggers every rule in targetRules.
 */
export const TidySpecSchema = z.object({
  lesson: z.object({ order: z.number().int().positive(), title: z.string().min(1) }),
  starterSql: z.string().min(1),
  targetRules: z.array(z.string().min(1)).min(1),
});
export type TidySpec = z.infer<typeof TidySpecSchema>;

export const GradingRulesSchema = z.object({
  orderSensitive: z.boolean().default(false),
  columnNameSensitive: z.boolean().default(true),
  floatTolerance: z.number().nonnegative().default(1e-5),
  allowDml: z.boolean().default(false),
});
export type GradingRules = z.infer<typeof GradingRulesSchema>;

export const ProblemDefinitionSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  version: z.number().int().positive().default(1),
  source: z.enum(["curated", "ai_generated"]).default("curated"),
  title: z.string().min(1),
  difficulty: DifficultySchema,
  estimatedMinutes: z.number().int().positive().default(15),

  primarySkill: SkillIdSchema,
  secondarySkills: z.array(SkillIdSchema).default([]),
  traps: z.array(TrapTagSchema).default([]),
  track: TrackSchema,

  statementMd: z.string().min(1),
  constraintsMd: z.string().optional(),
  dialectNotes: z.object({
    mysql: z.string(),
    postgres: z.string(),
    keyDifferences: z.array(z.string()).default([]),
  }),
  hints: z.tuple([z.string(), z.string(), z.string()]),

  schemaMetadata: z.object({
    tables: z.array(TableMetadataSchema).min(1),
  }),

  ddl: z.object({
    mysql: z.string().min(1),
    postgres: z.string().min(1),
  }),

  testCases: z.array(TestCaseSchema).min(2),
  gradingRules: GradingRulesSchema,

  reference: z.object({
    mysqlSql: z.string().min(1),
    postgresSql: z.string().min(1),
    explanationMd: z.string().min(1),
    buggyQueries: z.array(BuggyQuerySchema).default([]),
  }),

  performance: PerformanceSpecSchema.optional(),
  tidy: TidySpecSchema.optional(),
  /** Optional metadata tagging problems that belong to a Course 5 Big Unfamiliar Database schema. */
  interviewSchema: z
    .object({
      order: z.number().int().positive(),
      schemaName: z.string().min(1),
    })
    .optional(),

  verificationMeta: z
    .object({
      verifiedAt: z.string(),
      mysqlVersion: z.string(),
      postgresVersion: z.string(),
      checksum: z.string(),
    })
    .optional(),
});

export type ProblemDefinition = z.infer<typeof ProblemDefinitionSchema>;

/** Sanitized problem payload sent to Workspace UI (hides raw reference SQL until requested) */
export interface PublicProblemDetail {
  id: string;
  slug: string;
  source: "curated" | "ai_generated";
  title: string;
  difficulty: Difficulty;
  estimatedMinutes: number;
  primarySkill: (typeof SKILL_IDS)[number];
  secondarySkills: (typeof SKILL_IDS)[number][];
  traps: (typeof TRAP_TAGS)[number][];
  track: Track;
  statementMd: string;
  constraintsMd?: string;
  dialectNotes: {
    mysql: string;
    postgres: string;
    keyDifferences: string[];
  };
  hints: [string, string, string];
  schemaMetadata: ProblemDefinition["schemaMetadata"];
  ddl: ProblemDefinition["ddl"];
  gradingRules: GradingRules;
  publicTestCases: Array<{
    id: string;
    name: string;
    description?: string;
    trapsTested: (typeof TRAP_TAGS)[number][];
    seedMysql: string;
    seedPostgres: string;
  }>;
  displayNumber?: number;
  hiddenTestCount: number;
  /** True when submits also run the big-data speed check. */
  hasSpeedCheck?: boolean;
  speedLesson?: { order: number; title: string };
  /** Set for Course 5 Big Unfamiliar Database problems. */
  interviewSchema?: { order: number; schemaName: string };
  /** Set for "tidy this query" lessons: the editor starts with this query. */
  starterSql?: string;
  status: {
    mysqlSolved: boolean;
    postgresSolved: boolean;
    attempts: number;
    lastAttemptAt?: string;
    viewedSolution?: boolean;
    needsIndependentRetry?: boolean;
    mysqlFast?: boolean;
    postgresFast?: boolean;
    mysqlNeat?: boolean;
    postgresNeat?: boolean;
  };
}
