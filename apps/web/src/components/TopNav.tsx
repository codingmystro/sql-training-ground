"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowUpCircle,
  BookOpen,
  Database,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  Monitor,
  Moon,
  Power,
  RefreshCw,
  Sun,
} from "lucide-react";
import { api } from "@/lib/api";
import type { HealthResponse, LauncherStatus, UpdateCheckResult } from "@/lib/types";
import { useTheme } from "./ThemeProvider";
import { QuitAppModal } from "./QuitAppModal";
import { UpdateModal } from "./UpdateModal";

export function TopNav() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [reloading, setReloading] = useState(false);
  const [syncedFlash, setSyncedFlash] = useState(false);

  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateModalOpen, setUpdateModalOpen] = useState(false);

  const [launcherStatus, setLauncherStatus] = useState<LauncherStatus | null>(null);
  const [quitModalOpen, setQuitModalOpen] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      const h = await api.getHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    }
  }, []);

  const loadLauncherStatus = useCallback(async () => {
    try {
      const st = await api.getLauncherStatus();
      setLauncherStatus(st);
    } catch {
      // ignore if older API version
    }
  }, []);

  const runUpdateCheck = useCallback(async () => {
    setCheckingUpdate(true);
    try {
      const res = await api.checkUpdate();
      setUpdateInfo(res);
    } catch {
      // Fail silently when offline or API starting up
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
    void loadLauncherStatus();
    void runUpdateCheck();
    const id = setInterval(() => void loadHealth(), 20000);
    return () => clearInterval(id);
  }, [loadHealth, loadLauncherStatus, runUpdateCheck]);

  const handleSyncReload = async () => {
    setReloading(true);
    try {
      await api.reloadSync();
      await loadHealth();
      setSyncedFlash(true);
      setTimeout(() => setSyncedFlash(false), 1800);
    } catch (err) {
      console.warn("[TopNav] Sync reload failed:", (err as Error).message);
    } finally {
      setReloading(false);
    }
  };

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active
        ? "bg-slate-200/80 text-slate-900 dark:bg-slate-800 dark:text-white"
        : "text-slate-600 hover:bg-slate-200/50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
    }`;

  const currentVersion = updateInfo?.currentVersion ?? health?.appVersion ?? "1.0.0";
  const latestVersion = updateInfo?.latestVersion ?? currentVersion;
  const hasUpdate = updateInfo?.status === "update_available";
  const hasNewVersion = hasUpdate && latestVersion !== currentVersion;
  const commitsBehind = updateInfo?.commitsBehind ?? 0;
  const updateBadgeLabel = hasNewVersion
    ? `Update v${latestVersion}`
    : `${commitsBehind} new commit${commitsBehind === 1 ? "" : "s"}`;
  const updateTooltip = hasUpdate
    ? hasNewVersion
      ? `Update available: v${latestVersion} (${commitsBehind} ${commitsBehind === 1 ? "commit" : "commits"} behind)`
      : `Update available: ${commitsBehind} ${commitsBehind === 1 ? "commit" : "commits"} behind (v${currentVersion})`
    : `Version v${currentVersion} — Click for updates & Desktop App`;

  return (
    <>
      <header className="sticky top-0 z-30 h-13 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4">
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-4">
          {/* Left: Brand & Navigation */}
          <div className="flex items-center gap-6">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-[var(--text-primary)]">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <Database className="h-4 w-4" />
              </span>
              <span className="text-sm sm:text-base">SQL Training Ground</span>
            </Link>

            <nav className="flex items-center gap-1">
              <Link href="/" className={navLinkClass(pathname === "/")}>
                <LayoutDashboard className="h-4 w-4" />
                <span>Dashboard</span>
              </Link>
              <Link href="/roadmap" className={navLinkClass(pathname.startsWith("/roadmap"))}>
                <MapIcon className="h-4 w-4" />
                <span>Roadmap</span>
              </Link>
              <Link href="/problems" className={navLinkClass(pathname.startsWith("/problems"))}>
                <ListChecks className="h-4 w-4" />
                <span>Problems</span>
              </Link>
              <Link href="/dictionary" className={navLinkClass(pathname.startsWith("/dictionary"))}>
                <BookOpen className="h-4 w-4" />
                <span>Dictionary</span>
              </Link>
            </nav>
          </div>

          {/* Right: Live DB Engine Status + Version/Check Update + Sync + Dark/Light Toggle */}
          <div className="flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs md:flex">
              <EngineDot label="MySQL 8" ok={health?.engines.mysql.ok} detail={health?.engines.mysql.version} />
              <span className="h-3 w-px bg-[var(--border-subtle)]" />
              <EngineDot label="PG 16" ok={health?.engines.postgres.ok} detail={health?.engines.postgres.version} />
            </div>

            {/* One-Click Desktop App Prompt (hidden automatically once created) */}
            {launcherStatus && !launcherStatus.desktopAppInstalled && (
              <button
                type="button"
                onClick={() => {
                  setUpdateModalOpen(true);
                  void loadLauncherStatus();
                }}
                title="Create a 1-click Desktop App icon so you never need Terminal again"
                className="hidden h-8 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-500/20 lg:inline-flex dark:text-sky-300"
              >
                <Monitor className="h-3.5 w-3.5" />
                <span>Desktop Icon</span>
              </button>
            )}

            {/* Version & Check Update Button */}
            <button
              type="button"
              onClick={() => {
                setUpdateModalOpen(true);
                void runUpdateCheck();
                void loadLauncherStatus();
              }}
              title={updateTooltip}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 font-mono text-xs font-semibold transition ${
                hasUpdate
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {hasUpdate ? (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                  <span>{updateBadgeLabel}</span>
                </>
              ) : (
                <>
                  <ArrowUpCircle className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-pulse text-sky-500" : ""}`} />
                  <span>v{currentVersion}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSyncReload}
              title={
                health
                  ? `Reload synced DATA_DIR (${health.dataDir}) — Machine: ${health.machineId}`
                  : "Reload DATA_DIR sync"
              }
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
                syncedFlash
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reloading ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">{syncedFlash ? "Synced ✓" : "Sync"}</span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 text-xs font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-indigo-500" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setQuitModalOpen(true)}
              aria-label="Quit SQL Training Ground"
              title="Stop SQL Training Ground cleanly (no Terminal needed)"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
            >
              <Power className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      <UpdateModal
        open={updateModalOpen}
        onClose={() => setUpdateModalOpen(false)}
        checkResult={updateInfo}
        checking={checkingUpdate}
        onCheckAgain={runUpdateCheck}
        onUpdated={async () => {
          await loadHealth();
          await runUpdateCheck();
          await loadLauncherStatus();
        }}
        launcherStatus={launcherStatus}
        onLauncherChanged={loadLauncherStatus}
      />

      <QuitAppModal open={quitModalOpen} onClose={() => setQuitModalOpen(false)} />
    </>
  );
}

function EngineDot({ label, ok, detail }: { label: string; ok?: boolean; detail?: string }) {
  const color =
    ok === undefined
      ? "bg-slate-400"
      : ok
        ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.7)]"
        : "bg-rose-500";
  return (
    <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]" title={detail || label}>
      <span className={`h-2 w-2 rounded-full ${color}`} />
      <span className="font-medium">{label}</span>
    </span>
  );
}
