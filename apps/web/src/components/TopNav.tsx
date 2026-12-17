"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpCircle,
  BookOpen,
  ChevronDown,
  Database,
  LayoutDashboard,
  ListChecks,
  Map as MapIcon,
  Monitor,
  Moon,
  Power,
  RefreshCw,
  Sun,
  UserRound,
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

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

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
    `inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
      active
        ? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
        : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/60 hover:text-[var(--text-primary)]"
    }`;

  const currentVersion = updateInfo?.currentVersion ?? health?.appVersion ?? "1.4.0";
  const latestVersion = updateInfo?.latestVersion ?? currentVersion;
  const hasUpdate = updateInfo?.status === "update_available";
  // Unknown (still loading) counts as fine so the dot doesn't flash red on startup.
  const enginesOk = !health || (health.engines.mysql.ok && health.engines.postgres.ok);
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
      <header
        id="stg-top-nav"
        className="sticky top-0 z-30 h-12 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 sm:px-4"
      >
        <div className="mx-auto flex h-full max-w-[1600px] items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand & Navigation */}
          <div className="flex min-w-0 items-center gap-3 sm:gap-6">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-[var(--text-primary)]"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400">
                <Database className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="hidden text-sm font-semibold sm:inline">SQL Training Ground</span>
            </Link>

            <nav aria-label="Primary navigation" className="flex min-w-0 items-center gap-0.5 overflow-x-auto sm:gap-1">
              <Link href="/" className={navLinkClass(pathname === "/")}>
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dashboard</span>
              </Link>
              <Link href="/problems" className={navLinkClass(pathname.startsWith("/problems"))}>
                <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Problems</span>
              </Link>
              <Link href="/dictionary" className={navLinkClass(pathname.startsWith("/dictionary"))}>
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Dictionary</span>
              </Link>
              <Link href="/roadmap" className={navLinkClass(pathname.startsWith("/roadmap"))}>
                <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Roadmap</span>
              </Link>
            </nav>
          </div>

          {/* Right: Profile menu (engines, version/update, sync, theme) + Quit */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* One-Click Desktop App Prompt (hidden automatically once created) */}
            {launcherStatus && !launcherStatus.desktopAppInstalled && (
              <button
                type="button"
                onClick={() => {
                  setUpdateModalOpen(true);
                  void loadLauncherStatus();
                }}
                title="Create a 1-click Desktop App icon so you never need Terminal again"
                className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 text-xs font-medium text-sky-700 transition-colors hover:bg-sky-500/20 lg:inline-flex dark:text-sky-300"
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Desktop Icon</span>
              </button>
            )}

            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Profile, database engines, updates, sync and theme"
                title={hasUpdate ? updateTooltip : "Profile, engines, updates, sync and theme"}
                className={`relative inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors ${
                  pathname.startsWith("/profile") || menuOpen
                    ? "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Profile</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    !enginesOk ? "bg-rose-500" : hasUpdate ? "bg-emerald-400" : "bg-emerald-500/80"
                  }`}
                  title={!enginesOk ? "A database engine is down" : hasUpdate ? updateBadgeLabel : "Engines healthy"}
                />
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${menuOpen ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-10 z-40 w-72 space-y-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2 text-sm shadow-xl"
                >
                  <Link
                    href="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 rounded-md px-2.5 py-2 font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
                  >
                    <UserRound className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                    <span>My profile &amp; rounds</span>
                  </Link>

                  <div className="mx-1 border-t border-[var(--border-subtle)]" />

                  <div className="space-y-1.5 px-2.5 py-2 text-xs">
                    <div className="font-medium text-[var(--text-muted)]">Database engines</div>
                    <EngineRow label="MySQL 8" ok={health?.engines.mysql.ok} detail={health?.engines.mysql.version} />
                    <EngineRow label="PostgreSQL 16" ok={health?.engines.postgres.ok} detail={health?.engines.postgres.version} />
                  </div>

                  <div className="mx-1 border-t border-[var(--border-subtle)]" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      setUpdateModalOpen(true);
                      void runUpdateCheck();
                      void loadLauncherStatus();
                    }}
                    title={updateTooltip}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <ArrowUpCircle className={`h-4 w-4 ${checkingUpdate ? "text-sky-500" : ""}`} aria-hidden="true" />
                      Updates
                    </span>
                    {hasUpdate ? (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                        {updateBadgeLabel}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-[var(--text-muted)]">v{currentVersion}</span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => void handleSyncReload()}
                    title={
                      health
                        ? `Reload synced DATA_DIR (${health.dataDir}) — Machine: ${health.machineId}`
                        : "Reload DATA_DIR sync"
                    }
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      <RefreshCw className={`h-4 w-4 ${reloading ? "animate-spin" : ""}`} aria-hidden="true" />
                      Sync progress
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      {syncedFlash ? "Synced" : health?.machineId ?? ""}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={toggleTheme}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  >
                    <span className="inline-flex items-center gap-2">
                      {theme === "dark" ? (
                        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
                      ) : (
                        <Moon className="h-4 w-4 text-sky-600" aria-hidden="true" />
                      )}
                      {theme === "dark" ? "Light mode" : "Dark mode"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setQuitModalOpen(true)}
              aria-label="Quit SQL Training Ground"
              title="Stop SQL Training Ground cleanly (no Terminal needed)"
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border-subtle)] bg-transparent text-[var(--text-muted)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
            >
              <Power className="h-3.5 w-3.5" aria-hidden="true" />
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

function EngineRow({ label, ok, detail }: { label: string; ok?: boolean; detail?: string }) {
  const color = ok === undefined ? "bg-slate-400" : ok ? "bg-emerald-500" : "bg-rose-500";
  return (
    <div className="flex items-center justify-between text-[var(--text-secondary)]">
      <span className="inline-flex items-center gap-2">
        <span className={`h-2 w-2 rounded-full ${color}`} />
        <span className="font-medium">{label}</span>
      </span>
      <span className="font-mono text-xs text-[var(--text-muted)]">
        {ok === undefined ? "checking…" : ok ? detail || "running" : "not running"}
      </span>
    </div>
  );
}
