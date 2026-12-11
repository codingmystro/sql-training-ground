import fs from "node:fs/promises";
import path from "node:path";
import {
  BusinessCaseSchema,
  HistoryEventSchema,
  InterviewEventSchema,
  ProblemDefinitionSchema,
  TrainingEventSchema,
  type BusinessCase,
  type Dialect,
  type HistoryEvent,
  type InterviewEvent,
  type ProblemDefinition,
  type TrainingEvent,
} from "@stg/shared";
import type { AppConfig } from "../config.js";

export class DataDirStore {
  private readonly generatedDir: string;
  private readonly historyDir: string;
  private readonly draftsDir: string;
  private readonly profileDir: string;

  constructor(private readonly config: AppConfig) {
    this.generatedDir = path.join(config.dataDir, "problems", "generated");
    this.historyDir = path.join(config.dataDir, "history");
    this.draftsDir = path.join(config.dataDir, "drafts", config.machineId);
    this.profileDir = path.join(config.dataDir, "profile");
  }

  async ensureDirs(): Promise<void> {
    await Promise.all([
      fs.mkdir(this.generatedDir, { recursive: true }),
      fs.mkdir(this.historyDir, { recursive: true }),
      fs.mkdir(this.draftsDir, { recursive: true }),
      fs.mkdir(this.profileDir, { recursive: true }),
    ]);
  }

  async loadAllProblems(): Promise<ProblemDefinition[]> {
    const curated = await this.loadProblemsFromDir(this.config.curriculumDir);
    const generated = await this.loadProblemsFromDir(this.generatedDir);

    const byId = new Map<string, ProblemDefinition>();
    for (const p of [...curated, ...generated]) {
      byId.set(p.id, p);
    }
    return Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  }

  async loadAllBusinessCases(): Promise<BusinessCase[]> {
    try {
      const entries = await fs.readdir(this.config.casesDir, { withFileTypes: true });
      const jsonFiles = entries
        .filter((e) => e.isFile() && e.name.endsWith(".json"))
        .map((e) => path.join(this.config.casesDir, e.name))
        .sort();

      const cases: BusinessCase[] = [];
      for (const filePath of jsonFiles) {
        try {
          const raw = await fs.readFile(filePath, "utf8");
          const parsed = BusinessCaseSchema.safeParse(JSON.parse(raw));
          if (parsed.success) {
            cases.push(parsed.data);
          } else {
            console.warn(`[DataDirStore] Skipping invalid business case JSON: ${filePath}`);
          }
        } catch (err) {
          console.warn(`[DataDirStore] Failed reading ${filePath}:`, (err as Error).message);
        }
      }
      return cases.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    } catch {
      return [];
    }
  }

  private async loadProblemsFromDir(dir: string): Promise<ProblemDefinition[]> {
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      const jsonFiles = entries
        .filter((e) => e.isFile() && e.name.endsWith(".json"))
        .map((e) => path.join(dir, e.name))
        .sort();

      const problems: ProblemDefinition[] = [];
      for (const filePath of jsonFiles) {
        try {
          const raw = await fs.readFile(filePath, "utf8");
          const parsed = ProblemDefinitionSchema.safeParse(JSON.parse(raw));
          if (parsed.success) {
            problems.push(parsed.data);
          } else {
            console.warn(`[DataDirStore] Skipping invalid problem JSON: ${filePath}`);
          }
        } catch (err) {
          console.warn(`[DataDirStore] Failed reading ${filePath}:`, (err as Error).message);
        }
      }
      return problems;
    } catch {
      return [];
    }
  }

  /**
   * Reads ALL history/*.jsonl files (from every synced machine), deduplicates by eventId,
   * and returns events ordered chronologically.
   */
  async loadAllHistoryEvents(): Promise<HistoryEvent[]> {
    return (await this.loadHistory()).events;
  }

  /**
   * Same files as loadAllHistoryEvents, but also returns Dragon Warrior Training markers
   * and Course 5 Interview events (timed interview attempts & business case evaluations).
   */
  async loadHistory(): Promise<{
    events: HistoryEvent[];
    trainingEvents: TrainingEvent[];
    interviewEvents: InterviewEvent[];
  }> {
    await this.ensureDirs();
    const byId = new Map<string, HistoryEvent>();
    const trainingById = new Map<string, TrainingEvent>();
    const interviewById = new Map<string, InterviewEvent>();

    let files: string[] = [];
    try {
      const entries = await fs.readdir(this.historyDir, { withFileTypes: true });
      files = entries
        .filter((e) => e.isFile() && e.name.endsWith(".jsonl"))
        .map((e) => path.join(this.historyDir, e.name))
        .sort();
    } catch {
      return { events: [], trainingEvents: [], interviewEvents: [] };
    }

    for (const filePath of files) {
      try {
        const content = await fs.readFile(filePath, "utf8");
        const lines = content.split(/\r?\n/);
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const json: unknown = JSON.parse(trimmed);
            const parsed = HistoryEventSchema.safeParse(json);
            if (parsed.success) {
              if (!byId.has(parsed.data.eventId)) byId.set(parsed.data.eventId, parsed.data);
              continue;
            }
            const training = TrainingEventSchema.safeParse(json);
            if (training.success) {
              if (!trainingById.has(training.data.eventId)) {
                trainingById.set(training.data.eventId, training.data);
              }
              continue;
            }
            const interview = InterviewEventSchema.safeParse(json);
            if (interview.success && !interviewById.has(interview.data.eventId)) {
              interviewById.set(interview.data.eventId, interview.data);
            }
          } catch {
            // Skip malformed line without crashing
          }
        }
      } catch {
        // Ignore unreadable file
      }
    }

    return {
      events: Array.from(byId.values()).sort((a, b) => a.ts.localeCompare(b.ts)),
      trainingEvents: Array.from(trainingById.values()).sort((a, b) => a.ts.localeCompare(b.ts)),
      interviewEvents: Array.from(interviewById.values()).sort((a, b) => a.ts.localeCompare(b.ts)),
    };
  }

  /**
   * Appends a single event to this machine's monthly JSONL file (conflict-free across devices).
   */
  async appendEvent(event: HistoryEvent | TrainingEvent | InterviewEvent): Promise<void> {
    await this.ensureDirs();
    const month = event.ts.slice(0, 7); // YYYY-MM
    const fileName = `${this.config.machineId}-${month}.jsonl`;
    const filePath = path.join(this.historyDir, fileName);
    await fs.appendFile(filePath, `${JSON.stringify(event)}\n`, "utf8");
  }

  async readDraft(problemId: string, dialect: Dialect): Promise<string | null> {
    const safeId = problemId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filePath = path.join(this.draftsDir, `${safeId}.${dialect}.sql`);
    try {
      return await fs.readFile(filePath, "utf8");
    } catch {
      return null;
    }
  }

  async saveDraft(problemId: string, dialect: Dialect, sql: string): Promise<void> {
    await this.ensureDirs();
    const safeId = problemId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filePath = path.join(this.draftsDir, `${safeId}.${dialect}.sql`);
    const tmpPath = `${filePath}.tmp`;
    await fs.writeFile(tmpPath, sql, "utf8");
    await fs.rename(tmpPath, filePath);
  }

  /**
   * Atomically saves a 3-stage verified AI-generated problem JSON to $DATA_DIR/problems/generated/.
   */
  async saveGeneratedProblem(problem: ProblemDefinition): Promise<string> {
    await this.ensureDirs();
    const safeId = problem.id.replace(/[^a-zA-Z0-9_-]/g, "_");
    const filePath = path.join(this.generatedDir, `${safeId}.json`);
    const tmpPath = `${filePath}.tmp`;
    await fs.writeFile(tmpPath, `${JSON.stringify(problem, null, 2)}\n`, "utf8");
    await fs.rename(tmpPath, filePath);
    return filePath;
  }
}
