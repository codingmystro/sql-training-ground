import type {
  Dialect,
  Difficulty,
  GradingResponse,
  PublicProblemDetail,
  SkillId,
  SubmissionEvaluatedEvent,
  Track,
  TrapTag,
  Verdict,
} from "@stg/shared";

export interface HealthResponse {
  ok: boolean;
  machineId: string;
  dataDir: string;
  problemCount: number;
  eventCount: number;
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

export interface ProblemListItem {
  id: string;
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
  status: {
    mysqlSolved: boolean;
    postgresSolved: boolean;
    attempts: number;
    lastAttemptAt?: string;
  };
}

export interface SkillMasteryItem {
  skillId: SkillId;
  name: string;
  group: string;
  groupLabel: string;
  track: Track;
  masteryScore: number;
  solvedProblems: number;
  totalProblems: number;
  attempts: number;
  lastPracticedAt?: string;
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
  };
  skillMastery: SkillMasteryItem[];
  trapStats: TrapStatItem[];
  recentSubmissions: Array<
    SubmissionEvaluatedEvent & {
      problemTitle: string;
      problemSlug: string;
    }
  >;
  recommendedProblem: {
    id: string;
    slug: string;
    title: string;
    difficulty: Difficulty;
    primarySkill: SkillId;
    track: Track;
  } | null;
}

export interface ProblemDetailResponse {
  problem: PublicProblemDetail;
  submissions: SubmissionEvaluatedEvent[];
}

export interface SolutionResponse {
  mysqlSql: string;
  postgresSql: string;
  explanationMd: string;
}

export type { Dialect, Difficulty, GradingResponse, PublicProblemDetail, SkillId, SubmissionEvaluatedEvent, Track, TrapTag, Verdict };
