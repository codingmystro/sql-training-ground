"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Loader2,
  Monitor,
  RefreshCw,
  Terminal,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api";
import type {
  InstallDesktopAppResult,
  LauncherStatus,
  UpdateApplyResult,
  UpdateCheckResult,
} from "@/lib/types";

interface UpdateModalProps {
  open: boolean;
  onClose: () => void;
  checkResult: UpdateCheckResult | null;
  checking: boolean;
  onCheckAgain: () => Promise<void>;
  onUpdated: () => Promise<void>;
  launcherStatus: LauncherStatus | null;
  onLauncherChanged: () => Promise<void>;
}

export function UpdateModal({
  open,
  onClose,
  checkResult,
  checking,
  onCheckAgain,
  onUpdated,
  launcherStatus,
  onLauncherChanged,
}: UpdateModalProps) {
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<UpdateApplyResult | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [copiedDbReset, setCopiedDbReset] = useState(false);
  const [installingIcon, setInstallingIcon] = useState(false);
  const [installIconResult, setInstallIconResult] = useState<InstallDesktopAppResult | null>(null);
  const [installIconError, setInstallIconError] = useState<string | null>(null);

  if (!open) return null;

  const handleInstallDesktopApp = async () => {
    setInstallingIcon(true);
    setInstallIconResult(null);
    setInstallIconError(null);
    try {
      const res = await api.installDesktopApp();
      setInstallIconResult(res);
      await onLauncherChanged();
    } catch (err) {
      setInstallIconError((err as Error).message);
    } finally {
      setInstallingIcon(false);
    }
  };

  const handleApply = async () => {
    setApplying(true);
    setApplyResult(null);
    const prevVersion = checkResult?.currentVersion ?? "1.0.0";
    const prevCommit = checkResult?.currentCommit ?? "";
    const prevNeedsDbResetHint = checkResult?.needsDbResetHint ?? false;
    try {
      const res = await api.applyUpdate();
      setApplyResult(res);
      if (res.ok) {
        await onUpdated();
      }
    } catch (err) {
      // In `pnpm dev`, updating backend files causes `tsx watch` to auto-restart the API mid-response.
      // Wait briefly and verify if the pull actually completed on the restarted server.
      await new Promise((r) => setTimeout(r, 2500));
      try {
        const refreshed = await api.checkUpdate();
        if (refreshed.status === "up_to_date" && refreshed.currentCommit !== prevCommit) {
          const updatedRange =
            prevVersion !== refreshed.currentVersion
              ? `v${prevVersion} → v${refreshed.currentVersion} (${refreshed.currentCommit})`
              : `${prevCommit} → ${refreshed.currentCommit} (v${refreshed.currentVersion})`;
          setApplyResult({
            ok: true,
            previousVersion: prevVersion,
            newVersion: refreshed.currentVersion,
            previousCommit: prevCommit,
            newCommit: refreshed.currentCommit,
            steps: [
              {
                name: "git pull & API auto-reload",
                ok: true,
                output: `API restarted automatically on v${refreshed.currentVersion} (${refreshed.currentCommit}).`,
              },
            ],
            needsRestart: false,
            needsDbResetHint: prevNeedsDbResetHint,
            message: `Updated ${updatedRange}! API auto-restarted — click Reload Page.`,
          });
          await onUpdated();
          return;
        }
      } catch {
        // Fall through to showing original error
      }

      setApplyResult({
        ok: false,
        previousVersion: prevVersion,
        newVersion: prevVersion,
        previousCommit: prevCommit,
        newCommit: prevCommit,
        steps: [],
        needsRestart: false,
        needsDbResetHint: false,
        message: (err as Error).message,
      });
    } finally {
      setApplying(false);
    }
  };

  const copyCli = () => {
    void navigator.clipboard?.writeText("pnpm update:app");
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1500);
  };

  const copyDbReset = () => {
    void navigator.clipboard?.writeText("pnpm db:reset");
    setCopiedDbReset(true);
    setTimeout(() => setCopiedDbReset(false), 1500);
  };

  const hasUpdate = checkResult?.status === "update_available";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ArrowUpCircle className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">
              App Version &amp; Updates
            </h2>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 overflow-y-auto p-5 text-xs">
          {/* Version Summary Cards */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Installed on this machine</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                  v{checkResult?.currentVersion ?? "1.0.0"}
                </span>
                {checkResult?.currentCommit && (
                  <span className="font-mono text-[11px] text-[var(--text-muted)]">
                    ({checkResult.currentCommit})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Latest on GitHub (main)</div>
              <div className="mt-1 flex items-baseline gap-2">
                {checking ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Checking...
                  </span>
                ) : (
                  <>
                    <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                      v{checkResult?.latestVersion ?? checkResult?.currentVersion ?? "1.0.0"}
                    </span>
                    {checkResult?.latestCommit && (
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        ({checkResult.latestCommit})
                      </span>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Status Banner */}
          {checkResult && !checking && (
            <>
              {checkResult.status === "up_to_date" && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-3 text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    <strong>Up to date!</strong> You are running the latest version (v{checkResult.currentVersion}).
                  </span>
                </div>
              )}

              {checkResult.status === "offline" && (
                <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-[var(--text-secondary)]">
                  <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <span>{checkResult.message}</span>
                </div>
              )}

              {checkResult.status === "error" && (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-3 text-rose-700 dark:text-rose-300">
                  <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{checkResult.message}</span>
                </div>
              )}

              {checkResult.status === "update_available" && (
                <div className="space-y-3">
                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-800 dark:text-emerald-300">
                    <Download className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <div className="font-semibold">
                        {checkResult.latestVersion !== checkResult.currentVersion
                          ? `New update available: v${checkResult.latestVersion} (${checkResult.commitsBehind} new commit${checkResult.commitsBehind === 1 ? "" : "s"})`
                          : `${checkResult.commitsBehind} new commit${checkResult.commitsBehind === 1 ? "" : "s"} on origin/main (v${checkResult.currentVersion})`}
                      </div>
                      {checkResult.needsRestartHint && (
                        <div className="mt-0.5 text-[11px] opacity-90">
                          Includes backend or dependency changes — restarting <code className="font-mono">pnpm dev</code> after update is recommended.
                        </div>
                      )}
                    </div>
                  </div>

                  {checkResult.needsDbResetHint && !applyResult?.ok && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/45 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <div className="flex-1 space-y-1.5">
                        <div className="font-semibold">
                          Docker config changed — run <code className="font-mono">pnpm db:reset</code> after updating
                        </div>
                        <p className="text-[11px] leading-relaxed opacity-95">
                          This update changes files in <code className="font-mono">docker/</code>. A running container keeps the settings it started with, so after updating run{" "}
                          <code className="rounded bg-amber-500/15 px-1 py-0.5 font-mono">pnpm db:reset</code> — otherwise MySQL keeps running the old configuration.
                        </p>
                        <button
                          type="button"
                          onClick={copyDbReset}
                          className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-500/25 dark:text-amber-200"
                        >
                          {copiedDbReset ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedDbReset ? "Copied" : "Copy pnpm db:reset"}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {checkResult.dirtyWorktree && (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>
                        Local repository has uncommitted changes. Commit or stash them before clicking <strong>Update Now</strong>.
                      </span>
                    </div>
                  )}

                  {checkResult.changes.length > 0 && (
                    <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        What&apos;s New
                      </div>
                      <ul className="max-h-44 space-y-1.5 overflow-y-auto">
                        {checkResult.changes.map((c) => (
                          <li key={c.hash} className="flex items-start gap-2 text-[var(--text-secondary)]">
                            <span className="shrink-0 rounded bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                              {c.hash}
                            </span>
                            <span className="flex-1 text-[var(--text-primary)]">{c.subject}</span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                              {c.date}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Apply Update Execution Log */}
          {applyResult && (
            <div
              className={`space-y-2 rounded-xl border p-3 ${
                applyResult.ok
                  ? "border-emerald-500/40 bg-emerald-500/10"
                  : "border-rose-500/35 bg-rose-500/10"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-semibold ${
                    applyResult.ok
                      ? "text-emerald-800 dark:text-emerald-300"
                      : "text-rose-700 dark:text-rose-300"
                  }`}
                >
                  {applyResult.message}
                </span>
                {applyResult.ok && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                  >
                    Reload Page
                  </button>
                )}
              </div>

              {applyResult.ok && applyResult.needsDbResetHint && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/50 bg-amber-500/15 p-3 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="font-semibold">
                      Do this now: run <code className="font-mono">pnpm db:reset</code>
                    </div>
                    <p className="text-[11px] leading-relaxed opacity-95">
                      Docker config changed in this update. Run{" "}
                      <code className="rounded bg-amber-500/20 px-1 py-0.5 font-mono">pnpm db:reset</code> so the database picks up the new configuration — otherwise MySQL keeps running the old one.
                    </p>
                    <button
                      type="button"
                      onClick={copyDbReset}
                      className="inline-flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-950 hover:bg-amber-500/30 dark:text-amber-100"
                    >
                      {copiedDbReset ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                      <span>{copiedDbReset ? "Copied" : "Copy pnpm db:reset"}</span>
                    </button>
                  </div>
                </div>
              )}

              {applyResult.steps.length > 0 && (
                <div className="space-y-1">
                  {applyResult.steps.map((st, idx) => (
                    <div
                      key={idx}
                      className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-2 font-mono text-[11px]"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                        {st.ok ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-500" />
                        )}
                        <span>{st.name}</span>
                      </div>
                      {st.output && (
                        <pre className="mt-1 max-h-24 overflow-auto whitespace-pre-wrap text-[10px] text-[var(--text-muted)]">
                          {st.output}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 1-Click Desktop App Icon Installer */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  <Monitor className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    1-Click Desktop App (No Terminal Needed)
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                    Creates a{" "}
                    <code className="rounded bg-[var(--bg-panel)] px-1 py-0.5 font-mono text-[var(--text-primary)]">
                      {launcherStatus?.platform === "windows"
                        ? "SQL Training Ground.lnk"
                        : launcherStatus?.platform === "linux"
                          ? "SQL Training Ground.desktop"
                          : "SQL Training Ground.app"}
                    </code>{" "}
                    icon on your Desktop. Double-click it next time to auto-start Docker, boot the app, and open your browser.
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={installingIcon}
                onClick={() => void handleInstallDesktopApp()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {installingIcon ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Creating...</span>
                  </>
                ) : (
                  <>
                    <Monitor className="h-3.5 w-3.5" />
                    <span>
                      {launcherStatus?.desktopAppInstalled ? "Refresh Icon" : "Create Desktop Icon"}
                    </span>
                  </>
                )}
              </button>
            </div>

            {launcherStatus?.desktopAppInstalled && !installIconResult && (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Installed at <code className="font-mono">{launcherStatus.desktopAppPath}</code>
                </span>
              </div>
            )}

            {installIconResult && (
              <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-800 dark:text-emerald-300">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{installIconResult.message}</span>
              </div>
            )}

            {installIconError && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
                <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{installIconError}</span>
              </div>
            )}
          </div>

          {/* CLI Fallback Box */}
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <Terminal className="h-3.5 w-3.5" />
              <span>Terminal alternative:</span>
              <code className="rounded bg-[var(--bg-panel)] px-1.5 py-0.5 font-mono text-[var(--text-primary)]">
                pnpm update:app
              </code>
            </div>
            <button
              type="button"
              onClick={copyCli}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {copiedCmd ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
              <span>{copiedCmd ? "Copied" : "Copy"}</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
          <button
            type="button"
            disabled={checking || applying}
            onClick={() => void onCheckAgain()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? "animate-spin" : ""}`} />
            <span>Check Again</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              Close
            </button>
            {hasUpdate && !applyResult?.ok && (
              <button
                type="button"
                disabled={applying || checking || checkResult?.dirtyWorktree}
                onClick={() => void handleApply()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {applying ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Updating...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    <span>Update Now</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
