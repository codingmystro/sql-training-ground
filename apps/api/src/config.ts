import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(__dirname, "../../..");

// Load root .env if present
dotenv.config({ path: path.join(REPO_ROOT, ".env") });

function envInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function resolveDataDir(raw: string | undefined): string {
  const target = raw && raw.trim().length > 0 ? raw.trim() : "./.local-data";
  if (path.isAbsolute(target)) return target;
  return path.resolve(REPO_ROOT, target);
}

function sanitizeMachineId(raw: string | undefined): string {
  const candidate = (raw && raw.trim().length > 0 ? raw.trim() : os.hostname())
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return candidate || "local-machine";
}

export interface AppConfig {
  port: number;
  host: string;
  machineId: string;
  dataDir: string;
  curriculumDir: string;
  dictionaryDir: string;
  casesDir: string;
  queryTimeoutMs: number;
  maxResultRows: number;
  mysql: {
    host: string;
    port: number;
    adminUser: string;
    adminPassword: string;
    studentUser: string;
    studentPassword: string;
  };
  pg: {
    host: string;
    port: number;
    database: string;
    adminUser: string;
    adminPassword: string;
    studentUser: string;
    studentPassword: string;
  };
  ai: {
    provider: "gemini" | "ollama" | "openai";
    model: string;
    apiKey: string;
    baseUrl?: string;
    apiKeyConfigured: boolean;
  };
}

export function loadConfig(): AppConfig {
  const rawProvider = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  const provider: "gemini" | "ollama" | "openai" =
    rawProvider === "ollama" || rawProvider === "openai" ? rawProvider : "gemini";
  const apiKey =
    (provider === "gemini"
      ? process.env.GEMINI_API_KEY || process.env.AI_API_KEY
      : process.env.AI_API_KEY || process.env.OPENAI_API_KEY) || "";
  const defaultModel =
    provider === "gemini"
      ? "gemini-3.5-flash"
      : provider === "ollama"
        ? "qwen2.5-coder:7b"
        : "gpt-4o-mini";

  return {
    port: envInt("API_PORT", 4000),
    host: process.env.API_HOST || "127.0.0.1",
    machineId: sanitizeMachineId(process.env.MACHINE_ID),
    dataDir: resolveDataDir(process.env.DATA_DIR),
    curriculumDir: path.join(REPO_ROOT, "packages/curriculum/problems"),
    dictionaryDir: path.join(REPO_ROOT, "packages/curriculum/dictionary"),
    casesDir: path.join(REPO_ROOT, "packages/curriculum/cases"),
    queryTimeoutMs: envInt("QUERY_TIMEOUT_MS", 3000),
    maxResultRows: envInt("MAX_RESULT_ROWS", 5000),
    mysql: {
      host: process.env.MYSQL_HOST || "127.0.0.1",
      port: envInt("MYSQL_PORT", 13306),
      adminUser: process.env.MYSQL_ADMIN_USER || "runner_admin",
      adminPassword: process.env.MYSQL_ADMIN_PASSWORD || "stg_admin_pass",
      studentUser: process.env.MYSQL_STUDENT_USER || "runner_student",
      studentPassword: process.env.MYSQL_STUDENT_PASSWORD || "stg_student_pass",
    },
    pg: {
      host: process.env.PG_HOST || "127.0.0.1",
      port: envInt("PG_PORT", 15432),
      database: process.env.PG_DATABASE || "stg_sandbox",
      adminUser: process.env.PG_ADMIN_USER || "runner_admin",
      adminPassword: process.env.PG_ADMIN_PASSWORD || "stg_admin_pass",
      studentUser: process.env.PG_STUDENT_USER || "runner_student",
      studentPassword: process.env.PG_STUDENT_PASSWORD || "stg_student_pass",
    },
    ai: {
      provider,
      model: process.env.AI_MODEL || defaultModel,
      apiKey: apiKey.trim(),
      baseUrl: process.env.AI_BASE_URL || process.env.OLLAMA_BASE_URL || undefined,
      apiKeyConfigured: provider === "ollama" ? true : apiKey.trim().length > 0,
    },
  };
}
