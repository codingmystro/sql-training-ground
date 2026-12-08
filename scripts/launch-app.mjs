#!/usr/bin/env node
/**
 * Cross-platform 1-click launcher for SQL Training Ground (macOS, Windows, Linux).
 * - Opens browser immediately if app is already running
 * - Starts Docker Desktop automatically if not running
 * - Brings up MySQL 8 & PostgreSQL 16 sandbox containers (`pnpm db:up`)
 * - Launches `pnpm dev` cleanly in background (detached process group)
 * - Waits until Web + API are healthy, then opens http://localhost:3000
 */
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const IS_MAC = process.platform === "darwin";
const IS_WIN = process.platform === "win32";
const WANT_NOTIFY = process.argv.includes("--notify");

const STATE_DIR = path.join(os.homedir(), ".sql-training-ground");
const RUNTIME_FILE = path.join(STATE_DIR, "runtime.json");
const LOG_FILE = path.join(STATE_DIR, "app.log");

const WEB_URL = "http://localhost:3000";
const WEB_CHECK_URL = "http://127.0.0.1:3000";
const API_HEALTH_URL = "http://127.0.0.1:4000/api/health";

fs.mkdirSync(STATE_DIR, { recursive: true });

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  try {
    fs.appendFileSync(LOG_FILE, line + "\n");
  } catch {
    // ignore log write errors
  }
}

function notify(message, title = "SQL Training Ground") {
  if (!WANT_NOTIFY || !IS_MAC) return;
  try {
    const safeMsg = message.replace(/["\\]/g, " ");
    const safeTitle = title.replace(/["\\]/g, " ");
    spawnSync("osascript", ["-e", `display notification "${safeMsg}" with title "${safeTitle}"`], {
      stdio: "ignore",
      timeout: 3000,
    });
  } catch {
    // non-fatal
  }
}

async function isHttpUp(url, timeoutMs = 1500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res.ok || res.status < 500;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function openBrowser(url) {
  try {
    if (IS_MAC) {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else if (IS_WIN) {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch (err) {
    log(`Could not auto-open browser: ${err.message}`);
  }
}

function isDockerReady() {
  const res = spawnSync("docker", ["info"], {
    stdio: "ignore",
    timeout: 5000,
    shell: IS_WIN,
  });
  return res.status === 0;
}

async function ensureDockerRunning() {
  if (isDockerReady()) {
    log("Docker Desktop is already running.");
    return;
  }

  log("Docker is not running yet. Attempting to start Docker Desktop...");
  notify("Starting Docker Desktop... please wait a moment.");

  if (IS_MAC) {
    spawn("open", ["-a", "Docker"], { detached: true, stdio: "ignore" }).unref();
  } else if (IS_WIN) {
    const candidates = [
      path.join(process.env.ProgramFiles || "C:\\Program Files", "Docker", "Docker", "Docker Desktop.exe"),
      path.join(os.homedir(), "AppData", "Local", "Docker", "Docker Desktop.exe"),
    ];
    const exe = candidates.find((p) => fs.existsSync(p));
    if (exe) {
      spawn(exe, [], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    }
  }

  // Wait up to 90 seconds for Docker daemon
  for (let i = 0; i < 45; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    if (isDockerReady()) {
      log("Docker Desktop is ready.");
      return;
    }
  }

  throw new Error(
    "Docker Desktop did not start within 90 seconds. Please open Docker Desktop manually and try again."
  );
}

function runPnpmSync(args, label) {
  log(`Running: pnpm ${args.join(" ")}`);
  execFileSync("pnpm", args, {
    cwd: REPO_ROOT,
    stdio: "pipe",
    shell: IS_WIN,
    timeout: 120000,
  });
  log(`Completed: ${label}`);
}

async function main() {
  log("=== Launching SQL Training Ground ===");

  // Fast path: if already running, just open the browser immediately
  const [webUp, apiUp] = await Promise.all([isHttpUp(WEB_CHECK_URL), isHttpUp(API_HEALTH_URL)]);
  if (webUp && apiUp) {
    log("App is already running. Opening browser...");
    openBrowser(WEB_URL);
    return;
  }

  notify("Starting SQL Training Ground...");

  // 1. Ensure Docker Desktop is running
  await ensureDockerRunning();

  // 2. Ensure MySQL 8 & PostgreSQL 16 containers are up
  runPnpmSync(["db:up"], "Docker sandbox containers");

  // 3. Start `pnpm dev` cleanly in background (detached process group for clean stop)
  const logFd = fs.openSync(LOG_FILE, "a");
  const child = spawn("pnpm", ["dev"], {
    cwd: REPO_ROOT,
    detached: true,
    shell: IS_WIN,
    windowsHide: true,
    stdio: ["ignore", logFd, logFd],
    env: {
      ...process.env,
      FORCE_COLOR: "0",
    },
  });
  child.unref();
  fs.closeSync(logFd);

  if (!child.pid) {
    throw new Error("Failed to start pnpm dev process.");
  }

  fs.writeFileSync(
    RUNTIME_FILE,
    JSON.stringify(
      {
        pid: child.pid,
        startedAt: new Date().toISOString(),
        repoRoot: REPO_ROOT,
        logFile: LOG_FILE,
      },
      null,
      2
    )
  );
  log(`Started pnpm dev in background (PID ${child.pid}). Waiting for servers...`);

  // 4. Wait until API and Web are both responding (up to 60s)
  let ready = false;
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const [okWeb, okApi] = await Promise.all([isHttpUp(WEB_CHECK_URL, 1000), isHttpUp(API_HEALTH_URL, 1000)]);
    if (okWeb && okApi) {
      ready = true;
      break;
    }
  }

  if (!ready) {
    throw new Error(
      `Servers took too long to respond. Check the log file at ${LOG_FILE} for details.`
    );
  }

  log(`SQL Training Ground is ready at ${WEB_URL}`);
  notify("Ready! Opening SQL Training Ground in your browser.");
  openBrowser(WEB_URL);
}

main().catch((err) => {
  log(`ERROR: ${err.message}`);
  console.error(err.message);
  process.exit(1);
});
