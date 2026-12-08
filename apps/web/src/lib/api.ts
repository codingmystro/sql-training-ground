import type {
  AdaptiveSession,
  DashboardResponse,
  Dialect,
  GradingResponse,
  HealthResponse,
  ProblemDetailResponse,
  ProblemListItem,
  RoadmapResponse,
  SessionMode,
  SkillGroupId,
  SkillId,
  SolutionResponse,
  Track,
  TrapTag,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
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

  getRoadmap: () => apiFetch<RoadmapResponse>("/api/roadmap"),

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

  runSql: (payload: { problemId: string; dialect: Dialect; sql: string }) =>
    apiFetch<GradingResponse>("/api/grade/run", {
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
};
