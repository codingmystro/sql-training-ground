import { describe, expect, it } from "vitest";
import { buildMacInfoPlist, buildMacLauncherScript, detectHostPlatform } from "./launcher.js";

describe("desktop launcher helpers", () => {
  it("maps Node platforms to user-friendly host platform names", () => {
    expect(detectHostPlatform("darwin")).toBe("macos");
    expect(detectHostPlatform("win32")).toBe("windows");
    expect(detectHostPlatform("linux")).toBe("linux");
  });

  it("generates valid macOS Info.plist with version and icon", () => {
    const plist = buildMacInfoPlist("1.0.1");
    expect(plist).toContain("<string>SQL Training Ground</string>");
    expect(plist).toContain("<string>AppIcon</string>");
    expect(plist).toContain("<string>1.0.1</string>");
    expect(plist).toContain("<key>LSUIElement</key>");
  });

  it("generates a safely quoted macOS launcher script with baked PATH and node binary", () => {
    const script = buildMacLauncherScript({
      repoRoot: "/Users/test user/sql-training-ground",
      nodeExecPath: "/opt/homebrew/bin/node",
      bakedPath: "/opt/homebrew/bin:/usr/bin",
      logFile: "/Users/test user/.sql-training-ground/app.log",
    });
    expect(script).toContain("#!/bin/bash");
    expect(script).toContain("'/Users/test user/sql-training-ground'");
    expect(script).toContain("'/opt/homebrew/bin/node'");
    expect(script).toContain("scripts/launch-app.mjs");
    expect(script).toContain("--notify");
  });
});
