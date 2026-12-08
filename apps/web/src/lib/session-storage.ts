import type { AdaptiveSession } from "./types";

const ACTIVE_SESSION_KEY = "stg-active-adaptive-session";

export function saveActiveSession(session: AdaptiveSession): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
}

export function loadActiveSession(expectedId?: string | null): AdaptiveSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdaptiveSession;
    if (expectedId && parsed.sessionId !== expectedId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveSession(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ACTIVE_SESSION_KEY);
}
