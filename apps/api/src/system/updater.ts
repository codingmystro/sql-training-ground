import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { REPO_ROOT } from "../config.js";

const execFileAsync = promisify(execFile);
const IS_WIN = process.platform === "win32";

export interface CommitSummary {
  hash: string;
  date: string;
  subject: string;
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
  changes: CommitSummary[];
  needsInstall: boolean;
  needsRestartHint: boolean;
  needsDbResetHint: boolean;
  checkedAt: string;
  message?: string;
}

export interface UpdateApplyStep {
  name: string;
  ok: boolean;
  output: string;
}

export interface UpdateApplyResult {
  ok: boolean;
  previousVersion: string;
  newVersion: string;
  previousCommit: string;
  newCommit: string;
  steps: UpdateApplyStep[];
  needsRestart: boolean;
  needsDbResetHint: boolean;
  message: string;
}

async function runCmd(
  cmd: string,
  args: string[],
  options: { timeoutMs?: number; shell?: boolean } = {}
): Promise<{ stdout: string; stderr: string }> {
  const res = await execFileAsync(cmd, args, {
    cwd: REPO_ROOT,
    timeout: options.timeoutMs ?? 15000,
    shell: options.shell ?? false,
    maxBuffer: 4 * 1024 * 1024,
  });
  return {
    stdout: String(res.stdout ?? "").trim(),
    stderr: String(res.stderr ?? "").trim(),
  };
}

export async function getLocalAppVersion(): Promise<string> {
  try {
    const raw = await fs.readFile(path.join(REPO_ROOT, "package.json"), "utf8");
    const parsed = JSON.parse(raw) as { version?: string };
    return parsed.version ?? "1.0.0";
  } catch {
    return "1.0.0";
  }
}

export function parseCommitLogLines(raw: string): CommitSummary[] {
  if (!raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [hash = "", date = "", ...rest] = line.split("|");
      return {
        hash,
        date,
        subject: rest.join("|"),
      };
    });
}

export function analyzeChangedFiles(files: string[]): {
  needsInstall: boolean;
  needsSharedBuild: boolean;
  needsRestartHint: boolean;
  needsDbResetHint: boolean;
} {
  const needsInstall = files.some(
    (f) => f === "pnpm-lock.yaml" || f.endsWith("package.json")
  );
  const needsSharedBuild = files.some((f) => f.startsWith("packages/shared/"));
  const needsDbResetHint = files.some((f) => f.startsWith("docker/"));
  const needsRestartHint =
    needsInstall ||
    needsSharedBuild ||
    needsDbResetHint ||
    files.some((f) => f === "apps/web/next.config.ts" || f.startsWith("apps/api/src/"));

  return { needsInstall, needsSharedBuild, needsRestartHint, needsDbResetHint };
}

export function formatUpdatedRange(
  previousVersion: string,
  newVersion: string,
  previousCommit: string,
  newCommit: string
): string {
  if (previousVersion !== newVersion) {
    return `v${previousVersion} → v${newVersion} (${newCommit})`;
  }
  return `${previousCommit} → ${newCommit} (v${newVersion})`;
}

/**
 * Checks origin/main for newer commits/versions without modifying any local files.
 * Degrades cleanly to status: "offline" when there is no network connectivity.
 */
export async function checkForUpdates(): Promise<UpdateCheckResult> {
  const checkedAt = new Date().toISOString();
  const currentVersion = await getLocalAppVersion();

  let currentCommit = "unknown";
  let branch = "main";
  let dirtyWorktree = false;

  try {
    const [shaRes, branchRes, statusRes] = await Promise.all([
      runCmd("git", ["rev-parse", "--short", "HEAD"]),
      runCmd("git", ["rev-parse", "--abbrev-ref", "HEAD"]),
      runCmd("git", ["status", "--porcelain"]),
    ]);
    currentCommit = shaRes.stdout || "unknown";
    branch = branchRes.stdout || "main";
    dirtyWorktree = statusRes.stdout.length > 0;
  } catch (err) {
    return {
      status: "error",
      currentVersion,
      latestVersion: currentVersion,
      currentCommit,
      latestCommit: currentCommit,
      branch,
      commitsBehind: 0,
      commitsAhead: 0,
      dirtyWorktree,
      changes: [],
      needsInstall: false,
      needsRestartHint: false,
      needsDbResetHint: false,
      checkedAt,
      message: `Git repository not available: ${(err as Error).message}`,
    };
  }

  // Fetch remote metadata
  try {
    await runCmd("git", ["fetch", "origin", "main", "--quiet"], { timeoutMs: 12000 });
  } catch (err) {
    const msg = (err as Error).message || "Could not reach origin/main";
    return {
      status: "offline",
      currentVersion,
      latestVersion: currentVersion,
      currentCommit,
      latestCommit: currentCommit,
      branch,
      commitsBehind: 0,
      commitsAhead: 0,
      dirtyWorktree,
      changes: [],
      needsInstall: false,
      needsRestartHint: false,
      needsDbResetHint: false,
      checkedAt,
      message: `Offline or GitHub unreachable (${msg.slice(0, 120)}). App works 100% offline.`,
    };
  }

  try {
    const [latestShaRes, behindRes, aheadRes, remotePkgRes, logRes, diffFilesRes] = await Promise.all([
      runCmd("git", ["rev-parse", "--short", "origin/main"]),
      runCmd("git", ["rev-list", "--count", "HEAD..origin/main"]),
      runCmd("git", ["rev-list", "--count", "origin/main..HEAD"]),
      runCmd("git", ["show", "origin/main:package.json"]).catch(() => ({ stdout: "", stderr: "" })),
      runCmd("git", ["log", "HEAD..origin/main", "--pretty=format:%h|%cs|%s", "-n", "20"]),
      runCmd("git", ["diff", "--name-only", "HEAD...origin/main"]),
    ]);

    const latestCommit = latestShaRes.stdout || currentCommit;
    const commitsBehind = Number.parseInt(behindRes.stdout, 10) || 0;
    const commitsAhead = Number.parseInt(aheadRes.stdout, 10) || 0;

    let latestVersion = currentVersion;
    if (remotePkgRes.stdout) {
      try {
        const parsed = JSON.parse(remotePkgRes.stdout) as { version?: string };
        if (parsed.version) latestVersion = parsed.version;
      } catch {
        // fallback to currentVersion
      }
    }

    const changes = parseCommitLogLines(logRes.stdout);
    const changedFiles = diffFilesRes.stdout ? diffFilesRes.stdout.split(/\r?\n/).filter(Boolean) : [];
    const flags =
      commitsBehind > 0
        ? analyzeChangedFiles(changedFiles)
        : { needsInstall: false, needsSharedBuild: false, needsRestartHint: false, needsDbResetHint: false };

    return {
      status: commitsBehind > 0 ? "update_available" : "up_to_date",
      currentVersion,
      latestVersion,
      currentCommit,
      latestCommit,
      branch,
      commitsBehind,
      commitsAhead,
      dirtyWorktree,
      changes,
      needsInstall: flags.needsInstall,
      needsRestartHint: flags.needsRestartHint,
      needsDbResetHint: flags.needsDbResetHint,
      checkedAt,
      message:
        commitsBehind > 0
          ? `${commitsBehind} new update commit(s) available on origin/main.`
          : `You are running the latest version (v${currentVersion}).`,
    };
  } catch (err) {
    return {
      status: "error",
      currentVersion,
      latestVersion: currentVersion,
      currentCommit,
      latestCommit: currentCommit,
      branch,
      commitsBehind: 0,
      commitsAhead: 0,
      dirtyWorktree,
      changes: [],
      needsInstall: false,
      needsRestartHint: false,
      needsDbResetHint: false,
      checkedAt,
      message: (err as Error).message,
    };
  }
}

/**
 * Safely fast-forwards local repository from origin/main, runs pnpm install & @stg/shared build
 * only when needed, and returns step-by-step logs.
 */
export async function applyUpdate(): Promise<UpdateApplyResult> {
  const previousVersion = await getLocalAppVersion();
  const steps: UpdateApplyStep[] = [];
  let previousCommit = "unknown";

  try {
    const [shaRes, branchRes, statusRes] = await Promise.all([
      runCmd("git", ["rev-parse", "--short", "HEAD"]),
      runCmd("git", ["rev-parse", "--abbrev-ref", "HEAD"]),
      runCmd("git", ["status", "--porcelain"]),
    ]);
    previousCommit = shaRes.stdout || "unknown";
    const branch = branchRes.stdout;
    const dirty = statusRes.stdout;

    if (branch !== "main") {
      return {
        ok: false,
        previousVersion,
        newVersion: previousVersion,
        previousCommit,
        newCommit: previousCommit,
        steps,
        needsRestart: false,
        needsDbResetHint: false,
        message: `Auto-update only runs on branch "main" (currently on "${branch}").`,
      };
    }

    if (dirty.length > 0) {
      return {
        ok: false,
        previousVersion,
        newVersion: previousVersion,
        previousCommit,
        newCommit: previousCommit,
        steps,
        needsRestart: false,
        needsDbResetHint: false,
        message: "Local files have uncommitted changes. Please commit/stash them or update manually via `git pull`.",
      };
    }

    // Step 1: git fetch + diff file inspection
    await runCmd("git", ["fetch", "origin", "main", "--quiet"], { timeoutMs: 15000 });
    const diffRes = await runCmd("git", ["diff", "--name-only", "HEAD..origin/main"]);
    const changedFiles = diffRes.stdout ? diffRes.stdout.split(/\r?\n/).filter(Boolean) : [];
    const flags = analyzeChangedFiles(changedFiles);

    if (changedFiles.length === 0) {
      return {
        ok: true,
        previousVersion,
        newVersion: previousVersion,
        previousCommit,
        newCommit: previousCommit,
        steps: [{ name: "git pull", ok: true, output: "Already up to date." }],
        needsRestart: false,
        needsDbResetHint: false,
        message: `Already on the latest version (v${previousVersion}).`,
      };
    }

    // Step 2: git pull --ff-only
    const pullRes = await runCmd("git", ["pull", "--ff-only", "origin", "main"], { timeoutMs: 30000 });
    steps.push({
      name: "git pull --ff-only origin main",
      ok: true,
      output: pullRes.stdout || "Fast-forwarded cleanly.",
    });

    // Step 3: conditional pnpm install
    if (flags.needsInstall) {
      const installRes = await runCmd("pnpm", ["install"], { timeoutMs: 120000, shell: IS_WIN });
      steps.push({
        name: "pnpm install",
        ok: true,
        output: installRes.stdout.slice(-400) || "Dependencies installed.",
      });
    }

    // Step 4: conditional @stg/shared build
    if (flags.needsSharedBuild) {
      const buildRes = await runCmd("pnpm", ["--filter", "@stg/shared", "build"], {
        timeoutMs: 60000,
        shell: IS_WIN,
      });
      steps.push({
        name: "pnpm --filter @stg/shared build",
        ok: true,
        output: buildRes.stdout || "Shared package rebuilt.",
      });
    }

    const newVersion = await getLocalAppVersion();
    const newCommit = (await runCmd("git", ["rev-parse", "--short", "HEAD"])).stdout || previousCommit;
    const updatedRange = formatUpdatedRange(previousVersion, newVersion, previousCommit, newCommit);

    return {
      ok: true,
      previousVersion,
      newVersion,
      previousCommit,
      newCommit,
      steps,
      needsRestart: flags.needsRestartHint,
      needsDbResetHint: flags.needsDbResetHint,
      message: flags.needsRestartHint
        ? `Updated ${updatedRange}. Restart \`pnpm dev\` if needed to load backend/package changes.`
        : `Updated ${updatedRange}! Refresh your browser if it does not auto-reload.`,
    };
  } catch (err) {
    const msg = (err as Error).message || "Update failed.";
    steps.push({ name: "update", ok: false, output: msg });
    return {
      ok: false,
      previousVersion,
      newVersion: previousVersion,
      previousCommit,
      newCommit: previousCommit,
      steps,
      needsRestart: false,
      needsDbResetHint: false,
      message: `Update failed: ${msg}`,
    };
  }
}
