import path from "node:path";
import chokidar, { type FSWatcher } from "chokidar";

export interface SyncWatcherHandle {
  close: () => Promise<void>;
  markLocalWrite: () => void;
}

/**
 * Watches $DATA_DIR/history and $DATA_DIR/problems/generated for external changes
 * (e.g., Synology Drive or Google Drive Desktop syncing files from another computer)
 * and invokes `onExternalChange` with debounce.
 */
export function startDataDirWatcher(
  dataDir: string,
  onExternalChange: () => Promise<void> | void
): SyncWatcherHandle {
  const targets = [
    path.join(dataDir, "history"),
    path.join(dataDir, "problems", "generated"),
  ];

  let lastLocalWriteMs = 0;
  let debounceTimer: NodeJS.Timeout | undefined;

  const watcher: FSWatcher = chokidar.watch(targets, {
    ignoreInitial: true,
    awaitWriteFinish: {
      stabilityThreshold: 300,
      pollInterval: 100,
    },
  });

  const scheduleReload = () => {
    // Ignore events immediately triggered by our own appendEvent/saveProblem writes
    if (Date.now() - lastLocalWriteMs < 800) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      void Promise.resolve(onExternalChange()).catch((err) => {
        console.warn("[DataDirWatcher] Reload failed:", (err as Error).message);
      });
    }, 350);
  };

  watcher.on("add", scheduleReload);
  watcher.on("change", scheduleReload);
  watcher.on("unlink", scheduleReload);

  return {
    markLocalWrite: () => {
      lastLocalWriteMs = Date.now();
    },
    close: async () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      await watcher.close();
    },
  };
}
