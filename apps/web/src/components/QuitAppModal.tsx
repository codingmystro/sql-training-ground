"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Power, X } from "lucide-react";
import { api } from "@/lib/api";

interface QuitAppModalProps {
  open: boolean;
  onClose: () => void;
}

export function QuitAppModal({ open, onClose }: QuitAppModalProps) {
  const [stopContainers, setStopContainers] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleStop = async () => {
    setStopping(true);
    setError(null);
    try {
      await api.shutdownApp(stopContainers);
      setStopped(true);
    } catch (err) {
      // If connection closed immediately as process exited, treat as stopped cleanly
      const msg = (err as Error).message || "";
      if (msg.toLowerCase().includes("fetch") || msg.toLowerCase().includes("network")) {
        setStopped(true);
      } else {
        setError(msg);
      }
    } finally {
      setStopping(false);
    }
  };

  if (stopped) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-page)]/95 p-4 backdrop-blur-sm">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6 text-center shadow-2xl">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              SQL Training Ground Stopped
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
              All progress is safely saved. You can close this browser tab now. Next time, just double-click{" "}
              <strong className="text-[var(--text-primary)]">SQL Training Ground</strong> on your Desktop to resume!
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Reload Tab
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Power className="h-4 w-4 text-rose-500" />
            <h2 className="text-sm font-bold text-[var(--text-primary)]">Quit SQL Training Ground</h2>
          </div>
          <button
            type="button"
            disabled={stopping}
            onClick={onClose}
            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <p className="leading-relaxed text-[var(--text-secondary)]">
            This cleanly shuts down the local Web &amp; API servers without needing Terminal or{" "}
            <code className="rounded bg-[var(--bg-elevated)] px-1 py-0.5 font-mono">Control + C</code>.
          </p>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
            <input
              type="checkbox"
              checked={stopContainers}
              onChange={(e) => setStopContainers(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 rounded accent-emerald-600"
            />
            <div>
              <div className="font-semibold text-[var(--text-primary)]">
                Also stop Docker DB containers (MySQL 8 &amp; PG 16)
              </div>
              <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                Frees extra RAM when done studying. Next launch will automatically start them back up.
              </div>
            </div>
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-3">
          <button
            type="button"
            disabled={stopping}
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={stopping}
            onClick={() => void handleStop()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-50"
          >
            {stopping ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Stopping...</span>
              </>
            ) : (
              <>
                <Power className="h-3.5 w-3.5" />
                <span>Stop App</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
