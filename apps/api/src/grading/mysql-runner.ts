import crypto from "node:crypto";
import mysql, { type FieldPacket, type Pool, type PoolConnection } from "mysql2/promise";
import type { CellValue } from "@stg/shared";
import type { AppConfig } from "../config.js";
import type {
  EngineHealth,
  SandboxQueryOutcome,
  SandboxRunParams,
  SandboxRunResult,
  SandboxRunner,
} from "./types.js";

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

function classifyMysqlError(err: unknown): {
  verdict: "TLE" | "SE" | "RE";
  message: string;
} {
  const e = err as { errno?: number; code?: string; sqlMessage?: string; message?: string };
  const msg = e.sqlMessage || e.message || "MySQL execution error";
  if (
    e.errno === 3024 ||
    e.errno === 1317 ||
    e.code === "ER_QUERY_TIMEOUT" ||
    msg.toLowerCase().includes("maximum statement execution time exceeded")
  ) {
    return { verdict: "TLE", message: `Query timed out: ${msg}` };
  }
  if (e.errno === 1064 || e.code === "ER_PARSE_ERROR") {
    return { verdict: "SE", message: msg };
  }
  return { verdict: "RE", message: msg };
}

export class MysqlSandboxRunner implements SandboxRunner {
  private adminPool: Pool;
  private studentPool: Pool;
  private defaultTimeoutMs: number;
  private defaultMaxRows: number;

  constructor(config: AppConfig) {
    this.defaultTimeoutMs = config.queryTimeoutMs;
    this.defaultMaxRows = config.maxResultRows;

    this.adminPool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.adminUser,
      password: config.mysql.adminPassword,
      multipleStatements: true,
      dateStrings: true,
      decimalNumbers: false,
      timezone: "Z",
      connectionLimit: 10,
    });

    this.studentPool = mysql.createPool({
      host: config.mysql.host,
      port: config.mysql.port,
      user: config.mysql.studentUser,
      password: config.mysql.studentPassword,
      multipleStatements: false,
      dateStrings: true,
      decimalNumbers: false,
      timezone: "Z",
      connectionLimit: 10,
    });
  }

  async checkHealth(): Promise<EngineHealth> {
    try {
      const [rows] = await this.adminPool.query("SELECT VERSION() AS ver");
      const version = (rows as Array<{ ver?: string }>)[0]?.ver ?? "unknown";
      return { ok: true, version };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }

  async sweepOrphans(): Promise<number> {
    try {
      const [rows] = await this.adminPool.query("SHOW DATABASES LIKE 'run\\_%'");
      const dbs = (rows as Array<Record<string, string>>)
        .map((r) => Object.values(r)[0])
        .filter((name): name is string => Boolean(name && /^run_[a-z0-9_]+$/.test(name)));
      for (const db of dbs) {
        await this.adminPool.query(`DROP DATABASE IF EXISTS \`${db}\``);
      }
      return dbs.length;
    } catch {
      return 0;
    }
  }

  async runInSandbox(params: SandboxRunParams): Promise<SandboxRunResult> {
    const dbName = `run_${crypto.randomBytes(6).toString("hex")}`;
    const maxRows = params.maxRows ?? this.defaultMaxRows;
    const defaultTimeout = params.defaultTimeoutMs ?? this.defaultTimeoutMs;
    const outcomes: Record<string, SandboxQueryOutcome> = {};
    let adminConn: PoolConnection | undefined;
    let studentConn: PoolConnection | undefined;

    try {
      adminConn = await this.adminPool.getConnection();
      await adminConn.query(
        `CREATE DATABASE \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci`
      );
      await adminConn.query(`USE \`${dbName}\``);

      // Run DDL
      if (params.ddl.trim()) {
        await adminConn.query(params.ddl);
      }

      // Run Seed
      if (params.seed.trim()) {
        await adminConn.query(params.seed);
      }

      // Optional input preview
      let inputPreview: Record<string, { columns: string[]; rows: CellValue[][] }> | undefined;
      if (params.previewTables && params.previewTables.length > 0) {
        inputPreview = {};
        for (const tableName of params.previewTables) {
          if (!/^[A-Za-z0-9_]+$/.test(tableName)) continue;
          try {
            const [rows, fields] = await adminConn.query({
              sql: `SELECT * FROM \`${tableName}\` LIMIT 25`,
              rowsAsArray: true,
            });
            const colNames = (fields as FieldPacket[]).map((f) => f.name);
            const matrix = (rows as unknown[][]).map((r) => r.map(toCellValue));
            inputPreview[tableName] = { columns: colNames, rows: matrix };
          } catch {
            // Skip preview error if table not present
          }
        }
      }

      // Execute each query via read-only runner_student
      studentConn = await this.studentPool.getConnection();
      await studentConn.query(`USE \`${dbName}\``);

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
        outcomes[q.id] = await this.executeStudentQuery(studentConn, q.id, q.sql, timeoutMs, maxRows);
      }

      return { setupOk: true, outcomes, inputPreview };
    } catch (err) {
      return {
        setupOk: false,
        setupError: (err as { sqlMessage?: string; message?: string }).sqlMessage || (err as Error).message,
        outcomes,
      };
    } finally {
      if (studentConn) {
        studentConn.release();
      }
      if (adminConn) {
        try {
          await adminConn.query(`DROP DATABASE IF EXISTS \`${dbName}\``);
        } catch {
          // Best-effort cleanup
        } finally {
          adminConn.release();
        }
      }
    }
  }

  private async executeStudentQuery(
    studentConn: PoolConnection,
    id: string,
    sql: string,
    timeoutMs: number,
    maxRows: number
  ): Promise<SandboxQueryOutcome> {
    const start = performance.now();
    let timer: NodeJS.Timeout | undefined;
    let timedOutByApp = false;

    try {
      await studentConn.query(`SET SESSION max_execution_time = ${Math.max(100, Math.floor(timeoutMs))}`);
      const threadId = studentConn.threadId;

      const queryPromise = studentConn.query({
        sql,
        rowsAsArray: true,
      });

      const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(async () => {
          timedOutByApp = true;
          if (threadId) {
            try {
              await this.adminPool.query(`KILL QUERY ${threadId}`);
            } catch {
              // Ignore if query already ended
            }
          }
          reject(new Error(`Query exceeded time limit (${timeoutMs}ms)`));
        }, timeoutMs + 250);
      });

      const [rawRows, rawFields] = (await Promise.race([queryPromise, timeoutPromise])) as [
        unknown,
        FieldPacket[] | undefined,
      ];

      const execTimeMs = Math.round(performance.now() - start);
      const columns = Array.isArray(rawFields) ? rawFields.map((f) => f.name) : [];
      const allRows = Array.isArray(rawRows) ? (rawRows as unknown[][]) : [];
      const truncated = allRows.length > maxRows;
      const sliced = truncated ? allRows.slice(0, maxRows) : allRows;
      const rows = sliced.map((r) => r.map(toCellValue));

      return {
        id,
        ok: true,
        execTimeMs,
        table: { columns, rows, truncated, execTimeMs },
      };
    } catch (err) {
      const execTimeMs = Math.round(performance.now() - start);
      if (timedOutByApp) {
        return {
          id,
          ok: false,
          verdict: "TLE",
          errorMessage: `Query exceeded time limit (${timeoutMs}ms).`,
          execTimeMs,
        };
      }
      const classified = classifyMysqlError(err);
      return {
        id,
        ok: false,
        verdict: classified.verdict,
        errorMessage: classified.message,
        execTimeMs,
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async close(): Promise<void> {
    await Promise.all([this.adminPool.end(), this.studentPool.end()]);
  }
}
