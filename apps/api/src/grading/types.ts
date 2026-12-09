import type { CellValue, QueryTableResult, Verdict } from "@stg/shared";

export interface SandboxQuerySpec {
  id: string;
  sql: string;
  timeoutMs?: number;
  /** Run only when the query with this id succeeded (saves a second slow run of a timed-out query). */
  onlyIfOk?: string;
}

export interface SandboxQueryOutcome {
  id: string;
  ok: boolean;
  verdict?: Extract<Verdict, "TLE" | "RE" | "SE">;
  errorMessage?: string;
  table?: QueryTableResult;
  execTimeMs: number;
}

export interface SandboxRunParams {
  ddl: string;
  seed: string;
  queries: SandboxQuerySpec[];
  previewTables?: string[];
  maxRows?: number;
  defaultTimeoutMs?: number;
}

export interface SandboxRunResult {
  setupOk: boolean;
  setupError?: string;
  outcomes: Record<string, SandboxQueryOutcome>;
  inputPreview?: Record<string, { columns: string[]; rows: CellValue[][] }>;
}

export interface EngineHealth {
  ok: boolean;
  version?: string;
  error?: string;
}

export interface SandboxRunner {
  checkHealth(): Promise<EngineHealth>;
  sweepOrphans(): Promise<number>;
  runInSandbox(params: SandboxRunParams): Promise<SandboxRunResult>;
  close(): Promise<void>;
}
