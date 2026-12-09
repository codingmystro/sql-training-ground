import crypto from "node:crypto";
import pg, { type Pool, type PoolClient } from "pg";
import type { CellValue } from "@stg/shared";
import type { AppConfig } from "../config.js";
import type {
  EngineHealth,
  SandboxQueryOutcome,
  SandboxRunParams,
  SandboxRunResult,
  SandboxRunner,
} from "./types.js";

// Prevent node-postgres from converting DATE/TIMESTAMP/TIMESTAMPTZ/NUMERIC into local JS Date / floats
// OIDs: 1082=DATE, 1114=TIMESTAMP, 1184=TIMESTAMPTZ, 1700=NUMERIC, 20=INT8
const RAW_STRING_OIDS = [1082, 1114, 1184, 1700];
for (const oid of RAW_STRING_OIDS) {
  pg.types.setTypeParser(oid, (val: string) => val);
}

function toCellValue(v: unknown): CellValue {
  if (v === null || v === undefined) return null;
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "bigint") {
    const n = Number(v);
    return Number.isSafeInteger(n) ? n : v.toString();
  }
  if (Buffer.isBuffer(v)) return v.toString("utf8");
  if (v instanceof Date) return v.toISOString();
  return JSON.stringify(v);
}

function classifyPgError(err: unknown): {
  verdict: "TLE" | "SE" | "RE";
  message: string;
} {
  const e = err as { code?: string; message?: string; detail?: string; hint?: string };
  const parts = [e.message || "PostgreSQL execution error"];
  if (e.detail) parts.push(`Detail: ${e.detail}`);
  if (e.hint) parts.push(`Hint: ${e.hint}`);
  const msg = parts.join(" — ");

  if (e.code === "57014" || msg.toLowerCase().includes("statement timeout")) {
    return { verdict: "TLE", message: `Query timed out: ${msg}` };
  }
  if (e.code === "42601") {
    return { verdict: "SE", message: msg };
  }
  return { verdict: "RE", message: msg };
}

export class PostgresSandboxRunner implements SandboxRunner {
  private adminPool: Pool;
  private studentPool: Pool;
  private studentUser: string;
  private defaultTimeoutMs: number;
  private defaultMaxRows: number;

  constructor(config: AppConfig) {
    this.studentUser = config.pg.studentUser;
    this.defaultTimeoutMs = config.queryTimeoutMs;
    this.defaultMaxRows = config.maxResultRows;

    this.adminPool = new pg.Pool({
      host: config.pg.host,
      port: config.pg.port,
      database: config.pg.database,
      user: config.pg.adminUser,
      password: config.pg.adminPassword,
      max: 10,
    });

    this.studentPool = new pg.Pool({
      host: config.pg.host,
      port: config.pg.port,
      database: config.pg.database,
      user: config.pg.studentUser,
      password: config.pg.studentPassword,
      max: 10,
    });
  }

  async checkHealth(): Promise<EngineHealth> {
    try {
      const res = await this.adminPool.query("SHOW server_version");
      const version = (res.rows[0] as { server_version?: string } | undefined)?.server_version ?? "unknown";
      return { ok: true, version };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  async sweepOrphans(): Promise<number> {
    try {
      const res = await this.adminPool.query(
        `SELECT schema_name FROM information_schema.schemata WHERE schema_name LIKE 'run\\_%'`
      );
      const schemas = res.rows
        .map((r: { schema_name?: string }) => r.schema_name)
        .filter((name): name is string => Boolean(name && /^run_[a-z0-9_]+$/.test(name)));
      for (const s of schemas) {
        await this.adminPool.query(`DROP SCHEMA IF EXISTS "${s}" CASCADE`);
      }
      return schemas.length;
    } catch {
      return 0;
    }
  }

  async runInSandbox(params: SandboxRunParams): Promise<SandboxRunResult> {
    const schemaName = `run_${crypto.randomBytes(6).toString("hex")}`;
    const maxRows = params.maxRows ?? this.defaultMaxRows;
    const defaultTimeout = params.defaultTimeoutMs ?? this.defaultTimeoutMs;
    const outcomes: Record<string, SandboxQueryOutcome> = {};
    let adminClient: PoolClient | undefined;
    let studentClient: PoolClient | undefined;

    try {
      adminClient = await this.adminPool.connect();
      await adminClient.query(`CREATE SCHEMA "${schemaName}"`);
      await adminClient.query(`SET search_path TO "${schemaName}"`);

      // Run DDL
      if (params.ddl.trim()) {
        await adminClient.query(params.ddl);
      }

      // Run Seed
      if (params.seed.trim()) {
        await adminClient.query(params.seed);
      }

      // Grant read-only access on ephemeral schema to runner_student
      await adminClient.query(`GRANT USAGE ON SCHEMA "${schemaName}" TO "${this.studentUser}"`);
      await adminClient.query(
        `GRANT SELECT ON ALL TABLES IN SCHEMA "${schemaName}" TO "${this.studentUser}"`
      );

      // Optional input preview
      let inputPreview: Record<string, { columns: string[]; rows: CellValue[][] }> | undefined;
      if (params.previewTables && params.previewTables.length > 0) {
        inputPreview = {};
        for (const tableName of params.previewTables) {
          if (!/^[A-Za-z0-9_]+$/.test(tableName)) continue;
          try {
            // Unquoted identifier matches standard PG lowercase fold (same as unquoted CREATE TABLE)
            const res = await adminClient.query({
              text: `SELECT * FROM ${tableName} LIMIT 25`,
              rowMode: "array",
            });
            const colNames = res.fields.map((f) => f.name);
            const matrix = res.rows.map((r) => (r as unknown[]).map(toCellValue));
            inputPreview[tableName] = { columns: colNames, rows: matrix };
          } catch {
            // Skip if table not present
          }
        }
      }

      // Execute each query via read-only runner_student
      studentClient = await this.studentPool.connect();
      for (const q of params.queries) {
        if (q.onlyIfOk && !outcomes[q.onlyIfOk]?.ok) {
          outcomes[q.id] = {
            id: q.id,
            ok: false,
            verdict: "RE",
            errorMessage: `Skipped because "${q.onlyIfOk}" did not succeed.`,
            execTimeMs: 0,
          };
          continue;
        }
        const timeoutMs = q.timeoutMs ?? defaultTimeout;
        outcomes[q.id] = await this.executeStudentQuery(
          studentClient,
          schemaName,
          q.id,
          q.sql,
          timeoutMs,
          maxRows
        );
      }

      return { setupOk: true, outcomes, inputPreview };
    } catch (err) {
      return {
        setupOk: false,
        setupError: (err as Error).message,
        outcomes,
      };
    } finally {
      if (studentClient) {
        studentClient.release();
      }
      if (adminClient) {
        try {
          await adminClient.query(`SET search_path TO public`);
          await adminClient.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
        } catch {
          // Best-effort cleanup
        } finally {
          adminClient.release();
        }
      }
    }
  }

  private async executeStudentQuery(
    studentClient: PoolClient,
    schemaName: string,
    id: string,
    sql: string,
    timeoutMs: number,
    maxRows: number
  ): Promise<SandboxQueryOutcome> {
    const start = performance.now();
    try {
      await studentClient.query("BEGIN READ ONLY");
      await studentClient.query(`SET LOCAL search_path TO "${schemaName}"`);
      await studentClient.query(`SET LOCAL statement_timeout = '${Math.max(100, Math.floor(timeoutMs))}ms'`);
      await studentClient.query(`SET LOCAL lock_timeout = '1000ms'`);

      const res = await studentClient.query({
        text: sql,
        rowMode: "array",
      });

      await studentClient.query("COMMIT");

      const execTimeMs = Math.round(performance.now() - start);
      const columns = res.fields.map((f) => f.name);
      const truncated = res.rows.length > maxRows;
      const sliced = truncated ? res.rows.slice(0, maxRows) : res.rows;
      const rows = sliced.map((r) => (r as unknown[]).map(toCellValue));

      return {
        id,
        ok: true,
        execTimeMs,
        table: { columns, rows, truncated, execTimeMs },
      };
    } catch (err) {
      const execTimeMs = Math.round(performance.now() - start);
      try {
        await studentClient.query("ROLLBACK");
      } catch {
        // Ignore rollback failure
      }
      const classified = classifyPgError(err);
      return {
        id,
        ok: false,
        verdict: classified.verdict,
        errorMessage: classified.message,
        execTimeMs,
      };
    }
  }

  async close(): Promise<void> {
    await Promise.all([this.adminPool.end(), this.studentPool.end()]);
  }
}
