import type {
  AdaptiveSession,
  CaseGradeResponse,
  CaseQueryRunResult,
  CellValue,
  CoachResponse,
  DashboardResponse,
  DictionaryEntry,
  DictionaryEntrySummary,
  Dialect,
  Difficulty,
  ExplainAnswerResponse,
  ExplainResponse,
  FailureExplanationResponse,
  GenerationStreamEvent,
  GradingResponse,
  HealthResponse,
  InstallDesktopAppResult,
  InterviewAttemptEvent,
  InterviewQuestionResult,
  LauncherStatus,
  ProblemDetailResponse,
  ProblemListItem,
  ProfileResponse,
  PublicBusinessCaseDetail,
  PublicBusinessCaseSummary,
  RoadmapResponse,
  SessionMode,
  ShutdownResult,
  SkillGroupId,
  SkillId,
  SolutionResponse,
  Track,
  TrapTag,
  UpdateApplyResult,
  UpdateCheckResult,
  Verdict,
} from "./types";
import type { ResultComparison, TestCaseGradingResult } from "@stg/shared";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (init?.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
    cache: "no-store",
  });
  if (!res.ok) {
    let msg = `API error (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body.error) msg = body.error;
    } catch {
      // keep default
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  getHealth: () => apiFetch<HealthResponse>("/api/health"),

  getDashboard: () => apiFetch<DashboardResponse>("/api/dashboard"),

  getWeaknessReportMd: async (): Promise<{ markdown: string; filename: string }> => {
    const res = await fetch(`${API_BASE}/api/reports/weakness?format=md`, {
      cache: "no-store",
    });
    if (!res.ok) {
      let msg = `API error (${res.status})`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body.error) msg = body.error;
      } catch {
        // keep default
      }
      throw new Error(msg);
    }
    const markdown = await res.text();
    const disposition = res.headers.get("content-disposition") ?? "";
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const filename = match?.[1] ?? `weakness-report-${today}.md`;
    return { markdown, filename };
  },

  getRoadmap: () => apiFetch<RoadmapResponse>("/api/roadmap"),

  getProfile: () => apiFetch<ProfileResponse>("/api/profile"),

  setTrainingMode: (enabled: boolean) =>
    apiFetch<{ ok: boolean; mode: "normal" | "training"; currentRound: number }>("/api/training/mode", {
      method: "POST",
      body: JSON.stringify({ enabled }),
    }),

  startRound: (round: number) =>
    apiFetch<{ ok: boolean; currentRound: number; alreadyStarted: boolean }>("/api/rounds/start", {
      method: "POST",
      body: JSON.stringify({ round }),
    }),

  getDictionary: () => apiFetch<{ entries: DictionaryEntrySummary[] }>("/api/dictionary"),

  getDictionaryEntry: (slug: string) =>
    apiFetch<DictionaryEntry>(`/api/dictionary/${encodeURIComponent(slug)}`),

  getProblems: (params?: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v) qs.set(k, v);
      }
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return apiFetch<{ items: ProblemListItem[]; total: number }>(`/api/problems${suffix}`);
  },

  getProblem: (slug: string) => apiFetch<ProblemDetailResponse>(`/api/problems/${encodeURIComponent(slug)}`),

  getSolution: (slug: string) =>
    apiFetch<SolutionResponse>(`/api/problems/${encodeURIComponent(slug)}/solution`),

  runSql: (payload: { problemId: string; dialect: Dialect; sql: string; customSeed?: string }) =>
    apiFetch<GradingResponse>("/api/grade/run", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  explainSql: (payload: {
    problemId: string;
    dialect: Dialect;
    sql: string;
    analyze?: boolean;
    customSeed?: string;
  }) =>
    apiFetch<ExplainResponse>("/api/grade/explain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  submitSql: (payload: {
    problemId: string;
    dialect: Dialect;
    sql: string;
    hintsUsedMaxTier?: 0 | 1 | 2 | 3;
    durationSec?: number;
    sessionId?: string;
  }) =>
    apiFetch<GradingResponse>("/api/grade/submit", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  recordHint: (payload: { problemId: string; dialect: Dialect; tier: 1 | 2 | 3 }) =>
    apiFetch<{ ok: boolean }>("/api/events/hint", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  recordSkip: (payload: { problemId: string; sessionId?: string; reason?: string }) =>
    apiFetch<{ ok: boolean }>("/api/events/skip", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  recordSolutionViewed: (payload: { problemId: string; dialect: Dialect }) =>
    apiFetch<{ ok: boolean }>("/api/events/solution-viewed", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createAdaptiveSession: (payload: {
    mode: SessionMode;
    count?: number;
    track?: Track;
    skillGroup?: SkillGroupId;
    skillId?: SkillId;
    trapId?: TrapTag;
  }) =>
    apiFetch<AdaptiveSession>("/api/sessions/adaptive", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  createMockTest: (payload?: { mix?: "full" | "foundation" | "advanced"; count?: number }) =>
    apiFetch<AdaptiveSession>("/api/sessions/mock-test", {
      method: "POST",
      body: JSON.stringify(payload ?? { mix: "full", count: 5 }),
    }),

  createTimedInterview: (payload?: { count?: number; timeLimitSec?: number; dialect?: Dialect }) =>
    apiFetch<AdaptiveSession>("/api/sessions/interview", {
      method: "POST",
      body: JSON.stringify(payload ?? { count: 3, timeLimitSec: 1800 }),
    }),

  saveInterviewAttempt: (payload: {
    sessionId: string;
    timeLimitSec: number;
    totalTimeSec: number;
    timedOut: boolean;
    results: InterviewQuestionResult[];
  }) =>
    apiFetch<{ ok: boolean; attempt: InterviewAttemptEvent }>("/api/interview/attempts", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  explainAnswer: (payload: {
    problemId: string;
    dialect: Dialect;
    userSql: string;
    explanation: string;
  }) =>
    apiFetch<ExplainAnswerResponse>("/api/interview/explain-answer", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getBusinessCases: () =>
    apiFetch<{ items: PublicBusinessCaseSummary[]; total: number }>("/api/cases"),

  getBusinessCase: (slug: string) =>
    apiFetch<{ businessCase: PublicBusinessCaseDetail }>(`/api/cases/${encodeURIComponent(slug)}`),

  runBusinessCaseQuery: (slug: string, payload: { dialect: Dialect; sql: string }) =>
    apiFetch<CaseQueryRunResult>(`/api/cases/${encodeURIComponent(slug)}/query`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  gradeBusinessCase: (
    slug: string,
    payload: {
      conclusion: string;
      queries: Array<{
        sql: string;
        columns?: string[];
        rowCount?: number;
        sampleRows?: CellValue[][];
      }>;
    },
  ) =>
    apiFetch<CaseGradeResponse>(`/api/cases/${encodeURIComponent(slug)}/grade`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getDraft: (problemId: string, dialect: Dialect) =>
    apiFetch<{ sql: string | null }>(`/api/drafts/${encodeURIComponent(problemId)}/${dialect}`),

  saveDraft: (problemId: string, dialect: Dialect, sql: string) =>
    apiFetch<{ ok: boolean }>(`/api/drafts/${encodeURIComponent(problemId)}/${dialect}`, {
      method: "PUT",
      body: JSON.stringify({ sql }),
    }),

  reloadSync: () =>
    apiFetch<{ ok: boolean; problemCount: number; eventCount: number }>("/api/sync/reload", {
      method: "POST",
    }),

  checkUpdate: () => apiFetch<UpdateCheckResult>("/api/system/update-check"),

  applyUpdate: () =>
    apiFetch<UpdateApplyResult>("/api/system/update-apply", {
      method: "POST",
    }),

  getLauncherStatus: () => apiFetch<LauncherStatus>("/api/system/launcher"),

  installDesktopApp: () =>
    apiFetch<InstallDesktopAppResult>("/api/system/install-desktop-app", {
      method: "POST",
    }),

  shutdownApp: (stopContainers = false) =>
    apiFetch<ShutdownResult>("/api/system/shutdown", {
      method: "POST",
      body: JSON.stringify({ stopContainers }),
    }),

  askCoachHint: (payload: {
    problemId: string;
    dialect: Dialect;
    userSql: string;
    tier: 1 | 2 | 3;
    lastVerdict?: Verdict;
    lastError?: string;
    triggeredTraps?: TrapTag[];
  }) =>
    apiFetch<CoachResponse>("/api/coach/hint", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  explainFailure: (payload: {
    problemId: string;
    dialect: Dialect;
    userSql: string;
    testCaseId: string;
    verdict: Verdict;
    errorMessage?: string;
    expectedColumns?: string[];
    actualColumns?: string[];
    comparison?: ResultComparison;
    inputPreview?: TestCaseGradingResult["inputPreview"];
  }) =>
    apiFetch<FailureExplanationResponse>("/api/coach/explain", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  askCoachReview: (payload: { problemId: string; dialect: Dialect; userSql: string }) =>
    apiFetch<CoachResponse>("/api/coach/review", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  streamGenerateProblem: async (
    payload: {
      skillId: SkillId;
      traps: TrapTag[];
      difficulty: Difficulty;
      domainHint?: string;
    },
    onEvent: (ev: GenerationStreamEvent) => void
  ): Promise<void> => {
    const res = await fetch(`${API_BASE}/api/problems/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.body) {
      throw new Error(`Generator request failed (${res.status})`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split("\n\n");
      buffer = parts.pop() ?? "";
      for (const chunk of parts) {
        const dataLine = chunk
          .split("\n")
          .find((l) => l.startsWith("data: "));
        if (!dataLine) continue;
        try {
          onEvent(JSON.parse(dataLine.slice(6)) as GenerationStreamEvent);
        } catch {
          // Ignore malformed chunk
        }
      }
    }
  },
};
