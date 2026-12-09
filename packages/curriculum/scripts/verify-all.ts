import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  loadConfig,
  MysqlSandboxRunner,
  PostgresSandboxRunner,
  verifyProblem,
} from "@stg/api/grading";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROBLEMS_DIR = path.resolve(__dirname, "../problems");

async function main() {
  const onlyPrefixes = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const config = loadConfig();
  const mysql = new MysqlSandboxRunner(config);
  const postgres = new PostgresSandboxRunner(config);

  try {
    const [mHealth, pHealth] = await Promise.all([mysql.checkHealth(), postgres.checkHealth()]);
    if (!mHealth.ok || !pHealth.ok) {
      console.error("Database engines are not reachable!");
      console.error("  MySQL 8:", mHealth);
      console.error("  Postgres 16:", pHealth);
      console.error("Run `pnpm db:up` first.");
      process.exit(1);
    }

    console.log(`Connected to MySQL ${mHealth.version} and PostgreSQL ${pHealth.version}`);
    console.log("Running Auto-Verification Pipeline across curated problems...\n");

    const entries = await fs.readdir(PROBLEMS_DIR, { withFileTypes: true });
    const files = entries
      .filter((e) => e.isFile() && e.name.endsWith(".json"))
      // Optional filter: `pnpm verify:curriculum 034 010` checks only files starting with those prefixes.
      .filter((e) => onlyPrefixes.length === 0 || onlyPrefixes.some((p) => e.name.startsWith(p)))
      .map((e) => e.name)
      .sort();

    if (files.length === 0) {
      console.error("No problem JSON files found in", PROBLEMS_DIR);
      process.exit(1);
    }

    let failedCount = 0;

    for (const file of files) {
      const fullPath = path.join(PROBLEMS_DIR, file);
      const raw = JSON.parse(await fs.readFile(fullPath, "utf8"));
      const report = await verifyProblem(raw, { mysql, postgres });

      const icon = report.passed ? "PASS" : "FAIL";
      console.log(`[${icon}] ${file} (${report.durationMs}ms)`);

      for (const stage of report.stages) {
        const sIcon = stage.passed ? "  OK" : "  XX";
        console.log(`${sIcon} Stage: ${stage.stage} (${stage.details.length} checks)`);
        for (const err of stage.errors) {
          console.error(`       ERROR: ${err}`);
        }
        if (stage.stage === "performance_check" || stage.stage === "tidy_check") {
          for (const d of stage.details) console.log(`       ${d}`);
        }
      }

      if (!report.passed) {
        failedCount++;
      }
    }

    console.log(`\nSummary: ${files.length - failedCount}/${files.length} problems passed every stage.`);
    if (failedCount > 0) {
      process.exit(1);
    }
  } finally {
    await Promise.all([mysql.close(), postgres.close()]);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
