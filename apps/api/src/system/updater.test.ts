import { describe, expect, it } from "vitest";
import { analyzeChangedFiles, parseCommitLogLines } from "./updater.js";

describe("system updater helpers", () => {
  it("parses git log lines into structured commit summaries", () => {
    const parsed = parseCommitLogLines(
      "96d81a2|2026-12-08|fix: avoid sending Content-Type on empty POST\ne187585|2026-12-08|feat: Phase 4 | EXPLAIN visualizer"
    );
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toEqual({
      hash: "96d81a2",
      date: "2026-12-08",
      subject: "fix: avoid sending Content-Type on empty POST",
    });
    expect(parsed[1]?.subject).toBe("feat: Phase 4 | EXPLAIN visualizer");
  });

  it("detects when pnpm install, shared rebuild, or dev restart is needed", () => {
    const webOnly = analyzeChangedFiles(["apps/web/src/components/TopNav.tsx"]);
    expect(webOnly.needsInstall).toBe(false);
    expect(webOnly.needsSharedBuild).toBe(false);
    expect(webOnly.needsRestartHint).toBe(false);

    const depsAndShared = analyzeChangedFiles([
      "pnpm-lock.yaml",
      "packages/shared/src/schemas/problem.ts",
      "docker/docker-compose.yml",
    ]);
    expect(depsAndShared.needsInstall).toBe(true);
    expect(depsAndShared.needsSharedBuild).toBe(true);
    expect(depsAndShared.needsDbResetHint).toBe(true);
    expect(depsAndShared.needsRestartHint).toBe(true);
  });
});
