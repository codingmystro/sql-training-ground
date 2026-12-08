import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { REPO_ROOT } from "../config.js";

const execFileAsync = promisify(execFile);

export type HostPlatform = "macos" | "windows" | "linux";

export interface LauncherStatus {
  platform: HostPlatform;
  desktopAppInstalled: boolean;
  desktopAppPath: string;
  logFilePath: string;
  runningViaLauncher: boolean;
}

export interface InstallDesktopAppResult {
  ok: boolean;
  platform: HostPlatform;
  desktopAppPath: string;
  iconCreated: boolean;
  message: string;
}

export function detectHostPlatform(nodePlatform: NodeJS.Platform = process.platform): HostPlatform {
  if (nodePlatform === "darwin") return "macos";
  if (nodePlatform === "win32") return "windows";
  return "linux";
}

export function getStateDir(): string {
  return path.join(os.homedir(), ".sql-training-ground");
}

export function getRuntimeFilePath(): string {
  return path.join(getStateDir(), "runtime.json");
}

export function getLogFilePath(): string {
  return path.join(getStateDir(), "app.log");
}

export function getDesktopAppPath(platform: HostPlatform = detectHostPlatform()): string {
  const desktopDir = path.join(os.homedir(), "Desktop");
  if (platform === "macos") return path.join(desktopDir, "SQL Training Ground.app");
  if (platform === "windows") return path.join(desktopDir, "SQL Training Ground.lnk");
  return path.join(desktopDir, "SQL Training Ground.desktop");
}

async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

export async function getLauncherStatus(): Promise<LauncherStatus> {
  const platform = detectHostPlatform();
  const desktopAppPath = getDesktopAppPath(platform);
  const [desktopAppInstalled, runningViaLauncher] = await Promise.all([
    pathExists(desktopAppPath),
    pathExists(getRuntimeFilePath()),
  ]);

  return {
    platform,
    desktopAppInstalled,
    desktopAppPath,
    logFilePath: getLogFilePath(),
    runningViaLauncher,
  };
}

/**
 * Generates the macOS Info.plist content for the native 1-click Desktop App bundle.
 */
export function buildMacInfoPlist(version: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>SQL Training Ground</string>
  <key>CFBundleExecutable</key>
  <string>launcher</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.codingmystro.sql-training-ground</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>SQL Training Ground</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${version}</string>
  <key>CFBundleVersion</key>
  <string>${version}</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
  <key>LSUIElement</key>
  <true/>
</dict>
</plist>
`;
}

function shellSingleQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/**
 * Generates the executable bash launcher inside `SQL Training Ground.app/Contents/MacOS/launcher`.
 * Bakes in the working PATH and Node binary path so double-clicking from Desktop never fails
 * with "command not found" on Apple Silicon / nvm / volta / pnpm setups.
 */
export function buildMacLauncherScript(opts: {
  repoRoot: string;
  nodeExecPath: string;
  bakedPath: string;
  logFile: string;
}): string {
  const home = os.homedir();
  const extraPaths = [
    path.dirname(opts.nodeExecPath),
    opts.bakedPath,
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/Applications/Docker.app/Contents/Resources/bin",
    path.join(home, ".docker", "bin"),
    path.join(home, "Library", "pnpm"),
    path.join(home, ".local", "share", "pnpm"),
    path.join(home, ".volta", "bin"),
    path.join(home, ".fnm", "current", "bin"),
  ]
    .filter(Boolean)
    .join(":");

  return `#!/bin/bash
export PATH=${shellSingleQuote(extraPaths)}:"$PATH"

NODE_BIN=${shellSingleQuote(opts.nodeExecPath)}
REPO_ROOT=${shellSingleQuote(opts.repoRoot)}
LOG_FILE=${shellSingleQuote(opts.logFile)}

if [ ! -x "$NODE_BIN" ]; then
  NODE_BIN="$(command -v node || true)"
fi

if [ -z "$NODE_BIN" ]; then
  osascript -e 'display dialog "Node.js was not found on this Mac. Please reinstall Node.js 22+." with title "SQL Training Ground" buttons {"OK"} default button "OK" with icon stop'
  exit 1
fi

ERR_MSG=$("$NODE_BIN" "$REPO_ROOT/scripts/launch-app.mjs" --notify 2>&1 >/dev/null)
STATUS=$?

if [ $STATUS -ne 0 ]; then
  SAFE_ERR=$(printf '%s' "$ERR_MSG" | tr '"' "'" | head -c 350)
  CHOICE=$(osascript -e "button returned of (display dialog \\"Could not start SQL Training Ground:\\n\\n$SAFE_ERR\\" with title \\"SQL Training Ground\\" buttons {\\"Open Log\\", \\"OK\\"} default button \\"OK\\" with icon caution)" 2>/dev/null || true)
  if [ "$CHOICE" = "Open Log" ]; then
    open -a Console "$LOG_FILE" 2>/dev/null || open "$LOG_FILE"
  fi
  exit $STATUS
fi
`;
}

async function tryBuildMacIcns(pngPath: string, outputIcnsPath: string): Promise<boolean> {
  if (!(await pathExists(pngPath))) return false;
  const tmpIconset = path.join(os.tmpdir(), `stg-${Date.now()}.iconset`);
  try {
    await fs.mkdir(tmpIconset, { recursive: true });
    const sizes: Array<[number, string]> = [
      [16, "icon_16x16.png"],
      [32, "icon_16x16@2x.png"],
      [32, "icon_32x32.png"],
      [64, "icon_32x32@2x.png"],
      [128, "icon_128x128.png"],
      [256, "icon_128x128@2x.png"],
      [256, "icon_256x256.png"],
      [512, "icon_256x256@2x.png"],
      [512, "icon_512x512.png"],
    ];

    for (const [size, filename] of sizes) {
      await execFileAsync("sips", ["-z", String(size), String(size), pngPath, "--out", path.join(tmpIconset, filename)], {
        timeout: 10000,
      });
    }

    await execFileAsync("iconutil", ["-c", "icns", tmpIconset, "-o", outputIcnsPath], {
      timeout: 15000,
    });
    return true;
  } catch {
    return false;
  } finally {
    await fs.rm(tmpIconset, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function installDesktopApp(appVersion: string): Promise<InstallDesktopAppResult> {
  const platform = detectHostPlatform();
  const desktopAppPath = getDesktopAppPath(platform);
  const desktopDir = path.dirname(desktopAppPath);
  const iconPngPath = path.join(REPO_ROOT, "assets", "app-icon.png");

  await fs.mkdir(desktopDir, { recursive: true });

  if (platform === "macos") {
    const contentsDir = path.join(desktopAppPath, "Contents");
    const macosDir = path.join(contentsDir, "MacOS");
    const resourcesDir = path.join(contentsDir, "Resources");

    await fs.rm(desktopAppPath, { recursive: true, force: true });
    await fs.mkdir(macosDir, { recursive: true });
    await fs.mkdir(resourcesDir, { recursive: true });

    await fs.writeFile(path.join(contentsDir, "Info.plist"), buildMacInfoPlist(appVersion), "utf8");

    const launcherScript = buildMacLauncherScript({
      repoRoot: REPO_ROOT,
      nodeExecPath: process.execPath,
      bakedPath: process.env.PATH ?? "",
      logFile: getLogFilePath(),
    });
    const launcherBin = path.join(macosDir, "launcher");
    await fs.writeFile(launcherBin, launcherScript, { mode: 0o755 });
    await fs.chmod(launcherBin, 0o755);

    const iconCreated = await tryBuildMacIcns(iconPngPath, path.join(resourcesDir, "AppIcon.icns"));

    // Touch the .app folder so macOS Finder immediately refreshes the icon
    const now = new Date();
    await fs.utimes(desktopAppPath, now, now).catch(() => undefined);

    return {
      ok: true,
      platform,
      desktopAppPath,
      iconCreated,
      message: `Created "${path.basename(desktopAppPath)}" on your Desktop! Next time, just double-click it (or drag it to your Dock) — no Terminal needed.`,
    };
  }

  if (platform === "windows") {
    const batPath = path.join(REPO_ROOT, "Start-Windows.bat");
    const psScript = `
$WshShell = New-Object -comObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut('${desktopAppPath.replace(/'/g, "''")}')
$Shortcut.TargetPath = '${batPath.replace(/'/g, "''")}'
$Shortcut.WorkingDirectory = '${REPO_ROOT.replace(/'/g, "''")}'
$Shortcut.WindowStyle = 7
$Shortcut.Description = 'Launch SQL Training Ground'
$Shortcut.Save()
`;
    await execFileAsync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", psScript], {
      timeout: 15000,
    });

    return {
      ok: true,
      platform,
      desktopAppPath,
      iconCreated: false,
      message: `Created "SQL Training Ground" shortcut on your Desktop! Double-click it anytime to start.`,
    };
  }

  // Linux .desktop launcher
  const desktopEntry = `[Desktop Entry]
Type=Application
Name=SQL Training Ground
Comment=Offline-first adaptive SQL training platform
Exec=${process.execPath} ${path.join(REPO_ROOT, "scripts", "launch-app.mjs")}
Path=${REPO_ROOT}
Icon=${iconPngPath}
Terminal=false
Categories=Development;Education;
`;
  await fs.writeFile(desktopAppPath, desktopEntry, { mode: 0o755 });
  await fs.chmod(desktopAppPath, 0o755);

  return {
    ok: true,
    platform,
    desktopAppPath,
    iconCreated: await pathExists(iconPngPath),
    message: `Created "${path.basename(desktopAppPath)}" on your Desktop.`,
  };
}

/**
 * Cleanly terminates SQL Training Ground (Web + API) shortly after returning HTTP response.
 * Optionally stops the Docker DB containers as well to free RAM.
 */
export function scheduleAppShutdown(options: { stopContainers?: boolean; onBeforeExit?: () => Promise<void> } = {}) {
  setTimeout(async () => {
    try {
      if (options.stopContainers) {
        spawnSync("docker", ["compose", "-f", "docker/docker-compose.yml", "stop"], {
          cwd: REPO_ROOT,
          stdio: "ignore",
          shell: process.platform === "win32",
          timeout: 20000,
        });
      }

      if (options.onBeforeExit) {
        await options.onBeforeExit().catch(() => undefined);
      }

      const runtimePath = getRuntimeFilePath();
      let launcherPid: number | null = null;
      try {
        const raw = await fs.readFile(runtimePath, "utf8");
        const parsed = JSON.parse(raw) as { pid?: number };
        if (parsed.pid && Number.isInteger(parsed.pid)) {
          launcherPid = parsed.pid;
        }
      } catch {
        // Started manually via `pnpm dev`
      }
      await fs.unlink(runtimePath).catch(() => undefined);

      // Stop web server on port 3000 (POSIX)
      if (process.platform !== "win32") {
        try {
          const out = spawnSync("lsof", ["-ti", "tcp:3000"], { encoding: "utf8", timeout: 3000 });
          const pids = (out.stdout || "")
            .split(/\r?\n/)
            .map((s) => Number.parseInt(s.trim(), 10))
            .filter((n) => Number.isInteger(n) && n > 1 && n !== process.pid);
          for (const pid of pids) {
            try {
              process.kill(pid, "SIGTERM");
            } catch {
              // ignore
            }
          }
        } catch {
          // ignore
        }
      }

      // Kill detached launcher process group if started via Desktop App / Start-Mac.command
      if (launcherPid && launcherPid !== process.pid) {
        if (process.platform === "win32") {
          spawnSync("taskkill", ["/PID", String(launcherPid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
        } else {
          try {
            process.kill(-launcherPid, "SIGTERM");
          } catch {
            try {
              process.kill(launcherPid, "SIGTERM");
            } catch {
              // ignore
            }
          }
        }
      }
    } finally {
      process.exit(0);
    }
  }, 300);
}
