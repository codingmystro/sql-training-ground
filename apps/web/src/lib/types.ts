import type {
  CaseGradeResponse,
  CellValue,
  Dialect,
  Difficulty,
  GradingResponse,
  InterviewAttemptEvent,
  InterviewQuestionResult,
  InterviewSpeedTier,
  PublicBusinessCaseDetail,
  PublicBusinessCaseSummary,
  PublicProblemDetail,
  SkillGroupId,
  SkillId,
  SubmissionEvaluatedEvent,
  Track,
  TrapTag,
  Verdict,
} from "@stg/shared";

export interface HealthResponse {
  ok: boolean;
  appVersion?: string;
  machineId: string;
  dataDir: string;
  problemCount: number;
  eventCount: number;
  lastReloadedAt?: string;
  engines: {
    mysql: { ok: boolean; version?: string; error?: string };
    postgres: { ok: boolean; version?: string; error?: string };
  };
  ai: {
    provider: string;
    model: string;
    apiKeyConfigured: boolean;
  };
}

export interface UpdateCheckResult {
  status: "up_to_date" | "update_available" | "offline" | "error";
  currentVersion: string;
  latestVersion: string;
  currentCommit: string;
  latestCommit: string;
  branch: string;
  commitsBehind: number;
  commitsAhead: number;
  dirtyWorktree: boolean;
  changes: Array<{ hash: string; date: string; subject: string }>;
  needsInstall: boolean;
  needsRestartHint: boolean;
  needsDbResetHint: boolean;
  checkedAt: string;
  message?: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  previousVersion: string;
  newVersion: string;
  previousCommit: string;
  newCommit: string;
  steps: Array<{ name: string; ok: boolean; output: string }>;
  needsRestart: boolean;
  needsDbResetHint: boolean;
  message: string;
}

export interface ProblemListItem {
  id: string;
  displayNumber?: number;
  slug: string;
  source: "curated" | "ai_generated";
  title: string;
  difficulty: Difficulty;
  estimatedMinutes: number;
  track: Track;
  primarySkill: SkillId;
  secondarySkills: SkillId[];
  traps: TrapTag[];
  publicTestCount: number;
  hiddenTestCount: number;
  hasSpeedCheck?: boolean;
  speedLesson?: { order: number; title: string };
  interviewSchema?: { order: number; schemaName: string };
  isTidyLesson?: boolean;
  status: {
    mysqlSolved: boolean;
    postgresSolved: boolean;
    mysqlFast?: boolean;
    postgresFast?: boolean;
    mysqlNeat?: boolean;
    postgresNeat?: boolean;
    attempts: number;
    lastAttemptAt?: string;
    viewedSolution?: boolean;
    needsIndependentRetry?: boolean;
  };
  srs?: {
    isDue: boolean;
    overdueDays: number;
    nextReviewAt?: string;
    suggestedDialect: Dialect;
  };
}

export interface SkillMasteryItem {
  skillId: SkillId;
  name: string;
  group: SkillGroupId;
  groupLabel: string;
  track: Track;
  order: number;
  summary: string;
  prerequisites: SkillId[];
  masteryScore: number;
  solvedProblems: number;
  totalProblems: number;
  attempts: number;
  lastPracticedAt?: string;
}

export interface RoadmapSkillNode extends SkillMasteryItem {
  status: "locked" | "available" | "in_progress" | "mastered";
}

export interface DueReviewItem {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  primarySkill: SkillId;
  overdueDays: number;
  easeFactor: number;
  intervalDays: number;
  suggestedDialect: Dialect;
  lastReviewedAt?: string;
}

export interface TrapStatItem {
  trapId: TrapTag;
  label: string;
  defenseTip: string;
  exposures: number;
  hits: number;
  failRate: number;
  lastHitAt?: string;
}

export interface DashboardResponse {
  kpis: {
    totalProblems: number;
    solvedAnyCount: number;
    solvedMysqlCount: number;
    solvedPostgresCount: number;
    solvedBothCount: number;
    totalSubmissions: number;
    acceptedSubmissions: number;
    streakDays: number;
    overallMastery: number;
    dueReviewsCount: number;
  };
  skillMastery: SkillMasteryItem[];
  trapStats: TrapStatItem[];
  /** "training" = Dragon Warrior Training. Round 1 of training is the unmeasured mistake round. */
  practiceMode?: PracticeMode;
  /** 0 until training is entered for the first time. */
  currentRound?: number;
  firstMeasuredRound?: number;
  dueReviews: DueReviewItem[];
  recentSubmissions: Array<
    SubmissionEvaluatedEvent & {
      problemTitle: string;
      problemSlug: string;
    }
  >;
  lastReloadedAt?: string;
  recommendedProblem: {
    id: string;
    slug: string;
    title: string;
    difficulty: Difficulty;
    primarySkill: SkillId;
    track: Track;
  } | null;
}

export interface RoadmapResponse {
  roadmap: RoadmapSkillNode[];
  kpis: DashboardResponse["kpis"];
  practiceMode?: PracticeMode;
  currentRound?: number;
}

// Practice rounds (Profile page) — mirrors apps/api/src/adaptive/rounds.ts
export type RoundResultStatus = "clean" | "solved" | "unsolved";
export type GrowthStatus = "mastered" | "improving" | "struggling" | "not_retried" | "not_started";
export type CleanRule = "strict" | "allow_hint_1";
export type PracticeMode = "normal" | "training";

export interface ProblemRoundResult {
  round: number;
  status: RoundResultStatus;
  submissions: number;
  wrongBeforeAc: number | null;
  maxHintTier: 0 | 1 | 2 | 3;
  viewedSolution: boolean;
  trapsHit: TrapTag[];
  slow?: boolean;
}

export interface ProblemGrowth {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  primarySkill: SkillId;
  results: ProblemRoundResult[];
  status: GrowthStatus;
}

export interface RoundSummary {
  round: number;
  startedAt: string;
  measured: boolean;
  attempted: number;
  clean: number;
  solved: number;
  unsolved: number;
  wrongSubmissions: number;
  trapHits: number;
}

export interface InterviewHistorySummary {
  totalAttempts: number;
  totalSolved: number;
  totalQuestions: number;
  averageScorePct: number;
  bestTimeSec: number | null;
  attempts: InterviewAttemptEvent[];
}

export interface ProfileResponse {
  mode: PracticeMode;
  currentRound: number;
  firstMeasuredRound: number;
  cleanRule: CleanRule;
  rounds: RoundSummary[];
  problems: ProblemGrowth[];
  totals: Record<GrowthStatus, number>;
  interviewHistory?: InterviewHistorySummary;
}

export type SessionMode = "balanced" | "weakness_drill" | "spaced_review" | "topic_focus";

export interface AdaptiveSessionItem {
  problemId: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  track: Track;
  primarySkill: SkillId;
  primarySkillName: string;
  reason: "weakness_drill" | "spaced_review" | "roadmap_frontier" | "topic_focus";
  reasonDetail: string;
  suggestedDialect: Dialect;
}

export interface AdaptiveSession {
  sessionId: string;
  mode: SessionMode;
  isMockTest?: boolean;
  mockMix?: "full" | "foundation" | "advanced";
  mockFinished?: boolean;
  mockVerdicts?: Record<string, Verdict>;
  isTimedInterview?: boolean;
  timeLimitSec?: number;
  poolSource?: "practiced" | "mixed_fallback";
  practicedPoolSize?: number;
  interviewStartedAt?: string;
  interviewFinished?: boolean;
  interviewTimedOut?: boolean;
  interviewSaved?: boolean;
  interviewQuestionTimes?: Record<string, number>;
  interviewSpeedTiers?: Record<string, InterviewSpeedTier>;
  createdAt: string;
  items: AdaptiveSessionItem[];
  recommendedAiGap?: {
    skillId: SkillId;
    skillName: string;
    traps: TrapTag[];
  };
}

export interface ExplainAnswerResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  whatWasClear: string;
  whatWasMissing: string;
  followUpQuestion: string;
  leakBlocked?: boolean;
  aiError?: string;
}

export interface CaseQueryRunResult {
  ok: boolean;
  columns: string[];
  rows: CellValue[][];
  rowCount: number;
  truncated: boolean;
  execTimeMs: number;
  errorMessage?: string;
}

export interface ExampleTablePreview {
  name: string;
  columns: string[];
  rows: Array<Array<string | number | boolean | null>>;
}

export interface ProblemExamplePreview {
  testId: string;
  name: string;
  description?: string;
  inputTables: ExampleTablePreview[];
  output: {
    columns: string[];
    rows: Array<Array<string | number | boolean | null>>;
  };
}

export interface ProblemDetailResponse {
  problem: PublicProblemDetail;
  submissions: SubmissionEvaluatedEvent[];
  srs?: {
    isDue: boolean;
    overdueDays: number;
    intervalDays: number;
    easeFactor: number;
    suggestedDialect: Dialect;
    nextReviewAt?: string;
  } | null;
  examples?: ProblemExamplePreview[];
}

export interface SolutionResponse {
  mysqlSql: string;
  postgresSql: string;
  explanationMd: string;
}

export interface FailureExplanationResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  contentMd: string;
  leakBlocked?: boolean;
  aiError?: string;
}

export interface CoachResponse {
  mode: "ai" | "offline_fallback";
  provider: string;
  contentMd: string;
}

export interface VerificationStageReport {
  stage: "schema_and_seed" | "cross_dialect_parity" | "mutation_check";
  passed: boolean;
  errors: string[];
  details: string[];
}

export interface VerificationReport {
  problemId: string;
  slug: string;
  passed: boolean;
  stages: VerificationStageReport[];
  durationMs: number;
}

export type GenerationStreamEvent =
  | { type: "status"; attempt: number; maxAttempts: number; message: string }
  | { type: "verification"; attempt: number; report: VerificationReport }
  | {
      type: "completed";
      problem: {
        id: string;
        slug: string;
        title: string;
        difficulty: Difficulty;
        primarySkill: SkillId;
      };
      verification: VerificationReport;
    }
  | { type: "failed"; error: string; lastVerification?: VerificationReport };

export interface ExplainPlanNode {
  id: string;
  depth: number;
  operation: string;
  relation?: string;
  indexName?: string;
  accessType?: string;
  estimatedRows?: number;
  actualRows?: number;
  totalCost?: number;
  actualTimeMs?: number;
  filter?: string;
  warnings: string[];
}

export interface ExplainInsight {
  severity: "good" | "info" | "warn";
  title: string;
  detail: string;
}

export interface ExplainResponse {
  ok: boolean;
  dialect: Dialect;
  analyze: boolean;
  execTimeMs: number;
  verdict?: "good" | "watch" | "slow";
  summary?: string;
  nodes: ExplainPlanNode[];
  insights: ExplainInsight[];
  rawJson?: unknown;
  rawText?: string;
  errorMessage?: string;
}

export interface LauncherStatus {
  platform: "macos" | "windows" | "linux";
  desktopAppInstalled: boolean;
  desktopAppPath: string;
  logFilePath: string;
  runningViaLauncher: boolean;
}

export interface InstallDesktopAppResult {
  ok: boolean;
  platform: "macos" | "windows" | "linux";
  desktopAppPath: string;
  iconCreated: boolean;
  message: string;
}

export interface ShutdownResult {
  ok: boolean;
  stopContainers: boolean;
  message: string;
}

export type {
  CaseGradeResponse,
  CellValue,
  Dialect,
  Difficulty,
  GradingResponse,
  InterviewAttemptEvent,
  InterviewQuestionResult,
  InterviewSpeedTier,
  PublicBusinessCaseDetail,
  PublicBusinessCaseSummary,
  PublicProblemDetail,
  SkillGroupId,
  SkillId,
  SubmissionEvaluatedEvent,
  Track,
  TrapTag,
  Verdict,
};

// SQL function dictionary (packages/curriculum/dictionary/*.md)
export interface DictionaryEntrySummary {
  slug: string;
  name: string;
  group: string;
  worksIn: string;
  from: string | null;
  summary: string;
  aliases: string[];
}

export interface DictionarySampleTable {
  name: string;
  columns: string[];
  rows: string[][];
  note: string | null;
}

export interface DictionaryEntry extends DictionaryEntrySummary {
  bodyMd: string;
  sampleTables: DictionarySampleTable[];
}
