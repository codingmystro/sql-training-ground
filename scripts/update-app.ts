import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const IS_WIN = process.platform === "win32";

function run(cmd: string, args: string[], shell = false) {
  console.log(`\n> ${cmd} ${args.join(" ")}`);
  execFileSync(cmd, args, { cwd: ROOT, stdio: "inherit", shell });
}

function readVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")) as { version?: string };
  return pkg.version ?? "0.0.0";
}

function main() {
  const before = readVersion();
  console.log(`Current SQL Training Ground version: v${before}`);

  const status = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" }).trim();
  if (status) {
    console.error("\nLocal working tree has uncommitted changes:\n" + status);
    console.error("Commit or stash your changes before running pnpm update:app.");
    process.exit(1);
  }

  run("git", ["fetch", "origin", "main"]);
  run("git", ["pull", "--ff-only", "origin", "main"]);
  run("pnpm", ["install"], IS_WIN);
  run("pnpm", ["--filter", "@stg/shared", "build"], IS_WIN);

  const after = readVersion();
  console.log(`\nDone! Updated: v${before} -> v${after}`);
  console.log("Restart `pnpm dev` if it is currently running.");
}

main();
