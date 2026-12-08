#!/usr/bin/env node
/**
 * Cleanly stops SQL Training Ground background processes (Web + API)
 * and optionally stops Docker DB containers (--stop-db).
 */
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const IS_WIN = process.platform === "win32";
const STOP_DB = process.argv.includes("--stop-db");

const STATE_DIR = path.join(os.homedir(), ".sql-training-ground");
const RUNTIME_FILE = path.join(STATE_DIR, "runtime.json");

function killProcessTree(pid) {
  if (!pid || !Number.isInteger(pid) || pid <= 1) return;
  try {
    if (IS_WIN) {
      spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
    } else {
      // Negative PID kills the entire detached process group cleanly
      try {
        process.kill(-pid, "SIGTERM");
      } catch {
        process.kill(pid, "SIGTERM");
      }
    }
  } catch {
    // Already exited
  }
}

function killPortPosix(port) {
  if (IS_WIN) return;
  try {
    const out = execFileSync("lsof", ["-ti", `tcp:${port}`], { encoding: "utf8" }).trim();
    for (const line of out.split(/\r?\n/)) {
      const pid = Number.parseInt(line.trim(), 10);
      if (pid && pid !== process.pid) {
        try {
          process.kill(pid, "SIGTERM");
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // Nothing listening on port
  }
}

function main() {
  if (fs.existsSync(RUNTIME_FILE)) {
    try {
      const info = JSON.parse(fs.readFileSync(RUNTIME_FILE, "utf8"));
      if (info?.pid) {
        console.log(`Stopping SQL Training Ground process group (PID ${info.pid})...`);
        killProcessTree(info.pid);
      }
    } catch {
      // ignore corrupt file
    }
    try {
      fs.unlinkSync(RUNTIME_FILE);
    } catch {
      // ignore
    }
  }

  // Ensure ports 3000 & 4000 are freed even if started manually via `pnpm dev`
  killPortPosix(3000);
  killPortPosix(4000);

  if (STOP_DB) {
    console.log("Stopping Docker database containers...");
    try {
      execFileSync("docker", ["compose", "-f", "docker/docker-compose.yml", "stop"], {
        cwd: REPO_ROOT,
        stdio: "inherit",
        shell: IS_WIN,
      });
    } catch {
      console.warn("Could not stop Docker containers (Docker may already be stopped).");
    }
  }

  console.log("SQL Training Ground stopped cleanly.");
}

main();
