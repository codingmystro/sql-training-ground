import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BusinessCaseSchema, compareTables } from "@stg/shared";
import {
  loadConfig,
  MysqlSandboxRunner,
  PostgresSandboxRunner,
  verifyProblem,
} from "@stg/api/grading";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROBLEMS_DIR = path.resolve(__dirname, "../problems");
const CASES_DIR = path.resolve(__dirname, "../cases");

async function main() {
  const onlyPrefixes = process.argv.slice(2).filter((a) => !a.startsWith("-"));
  const verifyCasesOnly = onlyPrefixes.length === 1 && onlyPrefixes[0] === "cases";
  const problemPrefixes = verifyCasesOnly ? [] : onlyPrefixes;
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
    const files = verifyCasesOnly
      ? []
      : entries
          .filter((e) => e.isFile() && e.name.endsWith(".json"))
          // Optional filter: `pnpm verify:curriculum 034 010` checks only files starting with those prefixes.
          .filter((e) => problemPrefixes.length === 0 || problemPrefixes.some((p) => e.name.startsWith(p)))
          .map((e) => e.name)
          .sort();

    if (!verifyCasesOnly && files.length === 0) {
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

    if (files.length > 0) {
      console.log(`\nSummary: ${files.length - failedCount}/${files.length} problems passed every stage.`);
    }

    // Verify Open-Ended Business Cases when running full suite or `cases` filter
    let caseFailures = 0;
    if (onlyPrefixes.length === 0 || verifyCasesOnly) {
      let caseFiles: string[] = [];
      try {
        const caseEntries = await fs.readdir(CASES_DIR, { withFileTypes: true });
        caseFiles = caseEntries
          .filter((e) => e.isFile() && e.name.endsWith(".json"))
          .map((e) => e.name)
          .sort();
      } catch {
        caseFiles = [];
      }

      if (caseFiles.length > 0) {
        console.log("\nVerifying Open-Ended Business Cases on MySQL 8 and PostgreSQL 16...\n");
        for (const file of caseFiles) {
          const start = performance.now();
          const raw = JSON.parse(await fs.readFile(path.join(CASES_DIR, file), "utf8"));
          const parsed = BusinessCaseSchema.safeParse(raw);
          if (!parsed.success) {
            console.error(`[FAIL] case ${file}: schema invalid`, parsed.error.issues);
            caseFailures++;
            continue;
          }
          const c = parsed.data;
          const [mRes, pRes] = await Promise.all([
            mysql.runInSandbox({
              ddl: c.ddl.mysql,
              seed: c.seed.mysql,
              queries: [{ id: "verify", sql: c.verificationQuery.mysql }],
            }),
            postgres.runInSandbox({
              ddl: c.ddl.postgres,
              seed: c.seed.postgres,
              queries: [{ id: "verify", sql: c.verificationQuery.postgres }],
            }),
          ]);
          const mOut = mRes.outcomes["verify"];
          const pOut = pRes.outcomes["verify"];
          const parity =
            mRes.setupOk && pRes.setupOk && mOut?.ok && pOut?.ok && mOut.table && pOut.table
              ? compareTables({
                  expectedColumns: mOut.table.columns,
                  expectedRows: mOut.table.rows,
                  actualColumns: pOut.table.columns,
                  actualRows: pOut.table.rows,
                  rules: {
                    orderSensitive: true,
                    columnNameSensitive: true,
                    floatTolerance: 1e-4,
                  },
                })
              : null;

          const ok = Boolean(parity?.passed);
          const ms = Math.round(performance.now() - start);
          if (ok) {
            console.log(`[PASS] case/${file} (${ms}ms · ${mOut!.table!.rows.length} summary rows matched on MySQL & PG)`);
          } else {
            caseFailures++;
            console.error(
              `[FAIL] case/${file} (${ms}ms):`,
              !mRes.setupOk
                ? `MySQL setup: ${mRes.setupError}`
                : !pRes.setupOk
                  ? `PG setup: ${pRes.setupError}`
                  : !mOut?.ok
                    ? `MySQL query: ${mOut?.errorMessage}`
                    : !pOut?.ok
                      ? `PG query: ${pOut?.errorMessage}`
                      : `Parity mismatch: ${parity?.message ?? parity?.reason}`,
            );
          }
        }
        console.log(`\nBusiness Cases Summary: ${caseFiles.length - caseFailures}/${caseFiles.length} cases passed MySQL & PG parity.`);
      }
    }

    if (failedCount > 0 || caseFailures > 0) {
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
