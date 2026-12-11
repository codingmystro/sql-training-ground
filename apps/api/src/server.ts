import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { ulid } from "ulid";
import {
  DialectSchema,
  DifficultySchema,
  GradeRequestSchema,
  InterviewQuestionResultSchema,
  SkillIdSchema,
  SKILL_MAP,
  SKILLS,
  TrackSchema,
  TRAPS,
  TrapTagSchema,
  VerdictSchema,
  type BusinessCase,
  type HistoryEvent,
  type InterviewAttemptEvent,
  type InterviewEvent,
  type ProblemDefinition,
  type PublicBusinessCaseDetail,
  type PublicBusinessCaseSummary,
  type PublicProblemDetail,
  type TrainingEvent,
  type SubmissionEvaluatedEvent,
} from "@stg/shared";
import { z } from "zod";
import type { AppConfig } from "./config.js";
import { MysqlSandboxRunner } from "./grading/mysql-runner.js";
import { PostgresSandboxRunner } from "./grading/pg-runner.js";
import { GradingService } from "./grading/service.js";
import { runExplainPlan } from "./grading/explain.js";
import { DataDirStore } from "./storage/data-dir.js";
import { startDataDirWatcher } from "./storage/watcher.js";
import {
  recomputeUserState,
  sortProblemsForCourse,
  type RecomputedUserState,
} from "./adaptive/recompute.js";
import { buildWeaknessReportMarkdown, formatLocalDate } from "./adaptive/weakness-report.js";
import {
  FIRST_MEASURED_ROUND,
  buildProfileReport,
  buildTrainingTimeline,
  filterMeasuredEvents,
  mergeRoadmapStatus,
} from "./adaptive/rounds.js";
import { buildAdaptiveSession, isCuratedProblem } from "./adaptive/session-builder.js";
import { buildTimedInterviewSession, summarizeInterviewAttempts } from "./adaptive/interview.js";
import { createAIProvider } from "./ai/provider.js";
import { generateVerifiedProblem } from "./ai/generator.js";
import { getCoachHint, getPostAcReview } from "./ai/coach.js";
import { explainFailure } from "./ai/explain.js";
import { reviewApproachExplanation } from "./ai/interview-explain.js";
import { gradeBusinessCase, runBusinessCaseQuery, summarizeCaseProgress } from "./interview/cases.js";
import { applyUpdate, checkForUpdates, getLocalAppVersion } from "./system/updater.js";
import { loadDictionary, type DictionaryEntry } from "./dictionary/store.js";
import { getLauncherStatus, installDesktopApp, scheduleAppShutdown } from "./system/launcher.js";

const DraftBodySchema = z.object({
  sql: z.string(),
});

const HintEventBodySchema = z.object({
  problemId: z.string().min(1),
  dialect: DialectSchema,
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
});

const SkipEventBodySchema = z.object({
  problemId: z.string().min(1),
  sessionId: z.string().optional(),
  reason: z.string().optional(),
});

const AdaptiveSessionBodySchema = z.object({
  mode: z.enum(["balanced", "weakness_drill", "spaced_review", "topic_focus"]).default("balanced"),
  count: z.number().int().min(1).max(10).default(4),
  track: TrackSchema.optional(),
  skillGroup: z
    .enum([
      "filtering_null",
      "joins_sets",
      "aggregation",
      "subqueries_cte",
      "core_window",
      "advanced_window",
      "classic_hard",
      "recursive_cte",
      "reshaping_json",
      "optimization",
    ])
    .optional(),
  skillId: SkillIdSchema.optional(),
  trapId: TrapTagSchema.optional(),
});

const GenerateProblemBodySchema = z.object({
  skillId: SkillIdSchema,
  traps: z.array(TrapTagSchema).default([]),
  difficulty: DifficultySchema.default("medium"),
  domainHint: z.string().max(120).optional(),
});

const CoachHintBodySchema = z.object({
  problemId: z.string().min(1),
  dialect: DialectSchema,
  userSql: z.string(),
  tier: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  lastVerdict: VerdictSchema.optional(),
  lastError: z.string().optional(),
  triggeredTraps: z.array(TrapTagSchema).optional(),
});

const CellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const ComparisonRowSchema = z.object({
  values: z.array(CellValueSchema),
  status: z.enum(["match", "missing", "extra"]),
});
const ExplainFailureBodySchema = z.object({
  problemId: z.string().min(1),
  dialect: DialectSchema,
  userSql: z.string().max(20_000),
  testCaseId: z.string().min(1),
  verdict: VerdictSchema,
  errorMessage: z.string().max(2_000).optional(),
  expectedColumns: z.array(z.string()).max(50).optional(),
  actualColumns: z.array(z.string()).max(50).optional(),
  comparison: z
    .object({
      columns: z.array(z.string()).max(50),
      expected: z.array(ComparisonRowSchema).max(200),
      actual: z.array(ComparisonRowSchema).max(200),
      orderOnly: z.boolean(),
      truncated: z.boolean(),
    })
    .optional(),
  inputPreview: z
    .record(z.object({ columns: z.array(z.string()), rows: z.array(z.array(CellValueSchema)).max(500) }))
    .optional(),
});

const CoachReviewBodySchema = z.object({
  problemId: z.string().min(1),
  dialect: DialectSchema,
  userSql: z.string().min(1),
});

export interface ServerContext {
  app: FastifyInstance;
  close: () => Promise<void>;
}

export async function buildServer(config: AppConfig): Promise<ServerContext> {
  const app = Fastify({ logger: { level: "info" } });
  await app.register(cors, { origin: true });

  const store = new DataDirStore(config);
  const mysqlRunner = new MysqlSandboxRunner(config);
  const pgRunner = new PostgresSandboxRunner(config);
  const gradingService = new GradingService(mysqlRunner, pgRunner);
  const aiProvider = createAIProvider(config);

  let problems: ProblemDefinition[] = [];
  let problemsById = new Map<string, ProblemDefinition>();
  let problemsBySlug = new Map<string, ProblemDefinition>();
  let displayNumberById = new Map<string, number>();
  let events: HistoryEvent[] = [];
  let trainingEvents: TrainingEvent[] = [];
  let interviewEvents: InterviewEvent[] = [];
  let businessCases: BusinessCase[] = [];
  let casesBySlug = new Map<string, BusinessCase>();
  // userState: every event (solved flags, SRS, sessions). measuredState: everything except
  // training round 1 (mastery, traps, Weakness Report), so the mistake round never hurts stats.
  let userState: RecomputedUserState = recomputeUserState([], []);
  let measuredEvents: HistoryEvent[] = [];
  let measuredState: RecomputedUserState = userState;

  function recomputeAll(): void {
    userState = recomputeUserState(problems, events);
    measuredEvents = filterMeasuredEvents(events, buildTrainingTimeline(trainingEvents));
    measuredState = recomputeUserState(problems, measuredEvents);
  }
  let lastReloadedAt = new Date().toISOString();
  let dictionary: DictionaryEntry[] = [];

  async function reloadState(): Promise<{ problemCount: number; eventCount: number; lastReloadedAt: string }> {
    await store.ensureDirs();
    problems = sortProblemsForCourse(await store.loadAllProblems());
    problemsById = new Map(problems.map((p) => [p.id, p]));
    problemsBySlug = new Map(problems.map((p) => [p.slug, p]));
    displayNumberById = new Map(problems.map((p, idx) => [p.id, idx + 1]));
    ({ events, trainingEvents, interviewEvents } = await store.loadHistory());
    recomputeAll();
    dictionary = await loadDictionary(config.dictionaryDir);
    businessCases = await store.loadAllBusinessCases();
    casesBySlug = new Map(businessCases.map((c) => [c.slug, c]));
    lastReloadedAt = new Date().toISOString();
    return { problemCount: problems.length, eventCount: events.length, lastReloadedAt };
  }

  await reloadState();

  const watcher = startDataDirWatcher(config.dataDir, async () => {
    app.log.info("Detected external DATA_DIR sync update — reloading state...");
    gradingService.clearCache();
    await reloadState();
  });

  // Best-effort sweep orphaned ephemeral DBs/schemas on startup
  void Promise.all([mysqlRunner.sweepOrphans(), pgRunner.sweepOrphans()]).catch(() => undefined);

  // GET /api/health
  app.get("/api/health", async () => {
    const [mysqlHealth, pgHealth, appVersion] = await Promise.all([
      mysqlRunner.checkHealth(),
      pgRunner.checkHealth(),
      getLocalAppVersion(),
    ]);
    return {
      ok: mysqlHealth.ok && pgHealth.ok,
      appVersion,
      machineId: config.machineId,
      dataDir: config.dataDir,
      problemCount: problems.length,
      eventCount: events.length,
      lastReloadedAt,
      engines: {
        mysql: mysqlHealth,
        postgres: pgHealth,
      },
      ai: {
        provider: aiProvider.name,
        model: aiProvider.model,
        apiKeyConfigured: aiProvider.isConfigured(),
      },
    };
  });

  // GET /api/system/update-check
  app.get("/api/system/update-check", async () => {
    return checkForUpdates();
  });

  // POST /api/system/update-apply
  app.post("/api/system/update-apply", async () => {
    const result = await applyUpdate();
    if (result.ok) {
      gradingService.clearCache();
      await reloadState();
    }
    return result;
  });

  // GET /api/system/launcher
  app.get("/api/system/launcher", async () => {
    return getLauncherStatus();
  });

  // POST /api/system/install-desktop-app
  app.post("/api/system/install-desktop-app", async (_req, reply) => {
    try {
      const appVersion = await getLocalAppVersion();
      return await installDesktopApp(appVersion);
    } catch (err) {
      return reply.code(500).send({
        ok: false,
        error: (err as Error).message,
      });
    }
  });

  // POST /api/system/shutdown
  app.post("/api/system/shutdown", async (req) => {
    const body = (req.body as { stopContainers?: boolean } | null | undefined) ?? {};
    const stopContainers = Boolean(body.stopContainers);
    scheduleAppShutdown({
      stopContainers,
      onBeforeExit: async () => {
        await watcher.close();
        await Promise.all([mysqlRunner.close(), pgRunner.close()]);
      },
    });
    return {
      ok: true,
      stopContainers,
      message: stopContainers
        ? "Stopping SQL Training Ground and Docker database containers..."
        : "Stopping SQL Training Ground...",
    };
  });

  // GET /api/taxonomy
  app.get("/api/taxonomy", async () => ({
    skills: SKILLS,
    traps: TRAPS,
  }));

  // GET /api/roadmap
  app.get("/api/roadmap", async () => ({
    roadmap: mergeRoadmapStatus(measuredState.roadmap, userState.roadmap),
    kpis: { ...userState.kpis, overallMastery: measuredState.kpis.overallMastery },
    practiceMode: buildTrainingTimeline(trainingEvents).mode,
    currentRound: buildTrainingTimeline(trainingEvents).currentRound,
  }));

  // GET /api/dictionary — every entry without its body, for the sidebar and search
  app.get("/api/dictionary", async () => ({
    entries: dictionary.map(({ bodyMd: _bodyMd, sampleTables: _sampleTables, ...rest }) => rest),
  }));

  // GET /api/dictionary/:slug — one full entry
  app.get("/api/dictionary/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const entry = dictionary.find((e) => e.slug === slug);
    if (!entry) return reply.code(404).send({ error: "Dictionary entry not found" });
    return entry;
  });

  // GET /api/problems
  app.get("/api/problems", async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const trackFilter = query.track;
    const difficultyFilter = query.difficulty;
    const skillFilter = query.skill;
    const trapFilter = query.trap;
    const statusFilter = query.status; // solved | solved_both | unsolved | due | single_dialect
    const sourceFilter = query.source; // curated | ai_generated
    const search = query.q?.trim().toLowerCase();

    const items = problems
      .map((p) => {
        const prog = userState.problemProgress[p.id];
        const srs = userState.srsCards[p.id];
        return {
          id: p.id,
          displayNumber: displayNumberById.get(p.id) ?? 0,
          slug: p.slug,
          source: p.source,
          title: p.title,
          difficulty: p.difficulty,
          estimatedMinutes: p.estimatedMinutes,
          track: p.track,
          primarySkill: p.primarySkill,
          secondarySkills: p.secondarySkills,
          traps: p.traps,
          publicTestCount: p.testCases.filter((tc) => tc.visibility === "public").length,
          hiddenTestCount: p.testCases.filter((tc) => tc.visibility === "hidden").length,
          hasSpeedCheck: Boolean(p.performance),
          speedLesson: p.performance?.lesson ?? p.tidy?.lesson,
          isTidyLesson: Boolean(p.tidy),
          interviewSchema: p.interviewSchema,
          status: {
            mysqlSolved: prog?.mysqlSolved ?? false,
            postgresSolved: prog?.postgresSolved ?? false,
            mysqlFast: prog?.mysqlFast ?? false,
            postgresFast: prog?.postgresFast ?? false,
            mysqlNeat: prog?.mysqlNeat ?? false,
            postgresNeat: prog?.postgresNeat ?? false,
            attempts: prog?.attempts ?? 0,
            lastAttemptAt: prog?.lastAttemptAt,
            viewedSolution: prog?.viewedSolution ?? false,
            needsIndependentRetry: prog?.needsIndependentRetry ?? false,
          },
          srs: {
            isDue: srs?.isDue ?? false,
            overdueDays: srs?.overdueDays ?? 0,
            nextReviewAt: srs?.nextReviewAt,
            suggestedDialect: srs?.suggestedDialect ?? "mysql",
          },
        };
      })
      .filter((item) => {
        if (trackFilter && item.track !== trackFilter) return false;
        if (difficultyFilter && item.difficulty !== difficultyFilter) return false;
        if (sourceFilter && item.source !== sourceFilter) return false;
        if (
          skillFilter &&
          item.primarySkill !== skillFilter &&
          !item.secondarySkills.includes(skillFilter as never)
        ) {
          return false;
        }
        if (trapFilter && !item.traps.includes(trapFilter as never)) return false;
        if (statusFilter === "solved" && !(item.status.mysqlSolved || item.status.postgresSolved)) {
          return false;
        }
        if (statusFilter === "solved_both" && !(item.status.mysqlSolved && item.status.postgresSolved)) {
          return false;
        }
        if (statusFilter === "unsolved" && (item.status.mysqlSolved || item.status.postgresSolved)) {
          return false;
        }
        if (statusFilter === "due" && !item.srs.isDue) {
          return false;
        }
        if (statusFilter === "single_dialect" && item.status.mysqlSolved === item.status.postgresSolved) {
          return false;
        }
        if (search) {
          const hay = `${item.title} ${item.slug} ${item.primarySkill} ${item.traps.join(" ")}`.toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      });

    return { items, total: items.length };
  });

  // GET /api/problems/:slug
  app.get("/api/problems/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const problem = problemsBySlug.get(slug) ?? problemsById.get(slug);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${slug}" not found.` });
    }

    const prog = userState.problemProgress[problem.id];
    const detail: PublicProblemDetail = {
      id: problem.id,
      displayNumber: displayNumberById.get(problem.id) ?? 0,
      slug: problem.slug,
      source: problem.source,
      title: problem.title,
      difficulty: problem.difficulty,
      estimatedMinutes: problem.estimatedMinutes,
      primarySkill: problem.primarySkill,
      secondarySkills: problem.secondarySkills,
      traps: problem.traps,
      track: problem.track,
      statementMd: problem.statementMd,
      constraintsMd: problem.constraintsMd,
      dialectNotes: problem.dialectNotes,
      hints: problem.hints,
      schemaMetadata: problem.schemaMetadata,
      ddl: problem.ddl,
      gradingRules: problem.gradingRules,
      publicTestCases: problem.testCases
        .filter((tc) => tc.visibility === "public")
        .map((tc) => ({
          id: tc.id,
          name: tc.name,
          description: tc.description,
          trapsTested: tc.trapsTested,
          seedMysql: tc.seedMysql,
          seedPostgres: tc.seedPostgres,
        })),
      hiddenTestCount: problem.testCases.filter((tc) => tc.visibility === "hidden").length,
      hasSpeedCheck: Boolean(problem.performance),
      speedLesson: problem.performance?.lesson ?? problem.tidy?.lesson,
      interviewSchema: problem.interviewSchema,
      starterSql: problem.tidy?.starterSql,
      status: {
        mysqlSolved: prog?.mysqlSolved ?? false,
        postgresSolved: prog?.postgresSolved ?? false,
        mysqlFast: prog?.mysqlFast ?? false,
        postgresFast: prog?.postgresFast ?? false,
        mysqlNeat: prog?.mysqlNeat ?? false,
        postgresNeat: prog?.postgresNeat ?? false,
        attempts: prog?.attempts ?? 0,
        lastAttemptAt: prog?.lastAttemptAt,
        viewedSolution: prog?.viewedSolution ?? false,
        needsIndependentRetry: prog?.needsIndependentRetry ?? false,
      },
    };

    const examples = await gradingService.getPublicExamplePreviews(problem);

    return {
      problem: detail,
      submissions: prog?.submissions ?? [],
      srs: userState.srsCards[problem.id] ?? null,
      examples,
    };
  });

  // GET /api/problems/:slug/solution
  app.get("/api/problems/:slug/solution", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const problem = problemsBySlug.get(slug) ?? problemsById.get(slug);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${slug}" not found.` });
    }
    return {
      mysqlSql: problem.reference.mysqlSql,
      postgresSql: problem.reference.postgresSql,
      explanationMd: problem.reference.explanationMd,
    };
  });

  // POST /api/grade/run (supports optional customSeed for user-authored test cases)
  const RunRequestSchema = GradeRequestSchema.extend({
    customSeed: z.string().max(15000).optional(),
  });

  app.post("/api/grade/run", async (req, reply) => {
    const parsed = RunRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }

    return gradingService.grade({
      problem,
      dialect: parsed.data.dialect,
      sql: parsed.data.sql,
      mode: "run",
      customSeed: parsed.data.customSeed,
    });
  });

  // POST /api/grade/explain (EXPLAIN / EXPLAIN ANALYZE plan on real MySQL 8 or PostgreSQL 16)
  const ExplainRequestSchema = z.object({
    problemId: z.string().min(1),
    dialect: DialectSchema,
    sql: z.string().min(1),
    analyze: z.boolean().default(true),
    customSeed: z.string().max(15000).optional(),
  });

  app.post("/api/grade/explain", async (req, reply) => {
    const parsed = ExplainRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid explain request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }

    return runExplainPlan({
      problem,
      dialect: parsed.data.dialect,
      sql: parsed.data.sql,
      analyze: parsed.data.analyze,
      customSeed: parsed.data.customSeed,
      runner: gradingService.getRunner(parsed.data.dialect),
    });
  });

  // POST /api/grade/submit
  app.post("/api/grade/submit", async (req, reply) => {
    const parsed = GradeRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }

    const result = await gradingService.grade({
      problem,
      dialect: parsed.data.dialect,
      sql: parsed.data.sql,
      mode: "submit",
    });

    const eventId = ulid();
    const submissionEvent: SubmissionEvaluatedEvent = {
      eventId,
      type: "submission_evaluated",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      sessionId: parsed.data.sessionId,
      problemId: problem.id,
      dialect: parsed.data.dialect,
      sql: parsed.data.sql,
      verdict: result.verdict,
      passedTests: result.passedTests,
      totalTests: result.totalTests,
      failedTestIds: result.testResults
        .filter((t) => t.verdict !== "AC")
        .map((t) => t.testCaseId),
      triggeredTraps: result.triggeredTraps,
      execTimeMs: result.totalExecTimeMs,
      hintsUsedMaxTier: parsed.data.hintsUsedMaxTier ?? 0,
      durationSec: parsed.data.durationSec ?? 0,
      ...(result.performance ? { performanceStatus: result.performance.status } : {}),
      ...(result.style ? { styleNotes: result.style.notes.length } : {}),
    };

    watcher.markLocalWrite();
    await store.appendEvent(submissionEvent);
    events.push(submissionEvent);
    recomputeAll();

    return {
      ...result,
      eventId,
    };
  });

  // POST /api/events/hint
  app.post("/api/events/hint", async (req, reply) => {
    const parsed = HintEventBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid hint event", issues: parsed.error.issues });
    }
    const event: HistoryEvent = {
      eventId: ulid(),
      type: "hint_used",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      problemId: parsed.data.problemId,
      dialect: parsed.data.dialect,
      tier: parsed.data.tier,
    };
    watcher.markLocalWrite();
    await store.appendEvent(event);
    events.push(event);
    return { ok: true, eventId: event.eventId };
  });

  // POST /api/events/skip
  app.post("/api/events/skip", async (req, reply) => {
    const parsed = SkipEventBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid skip event", issues: parsed.error.issues });
    }
    const event: HistoryEvent = {
      eventId: ulid(),
      type: "problem_skipped",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      sessionId: parsed.data.sessionId,
      problemId: parsed.data.problemId,
      reason: parsed.data.reason,
    };
    watcher.markLocalWrite();
    await store.appendEvent(event);
    events.push(event);
    recomputeAll();
    return { ok: true, eventId: event.eventId };
  });

  // POST /api/events/solution-viewed
  app.post("/api/events/solution-viewed", async (req, reply) => {
    const parsed = z
      .object({
        problemId: z.string().min(1),
        dialect: DialectSchema.default("mysql"),
      })
      .safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid solution-viewed payload", issues: parsed.error.issues });
    }
    const event: HistoryEvent = {
      eventId: ulid(),
      type: "solution_viewed",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      problemId: parsed.data.problemId,
      dialect: parsed.data.dialect,
    };
    watcher.markLocalWrite();
    await store.appendEvent(event);
    events.push(event);
    recomputeAll();
    return { ok: true, eventId: event.eventId };
  });

  // POST /api/sessions/adaptive
  app.post("/api/sessions/adaptive", async (req, reply) => {
    const parsed = AdaptiveSessionBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid session options", issues: parsed.error.issues });
    }
    return buildAdaptiveSession(problems, userState, parsed.data);
  });

  // POST /api/sessions/mock-test (5-question blind mixed-difficulty exam)
  app.post("/api/sessions/mock-test", async (req, reply) => {
    const parsed = z
      .object({
        mix: z.enum(["full", "foundation", "advanced"]).default("full"),
        count: z.number().int().min(3).max(10).default(5),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid mock test options", issues: parsed.error.issues });
    }

    const { mix, count } = parsed.data;
    const shuffle = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j]!, copy[i]!];
      }
      return copy;
    };

    const prioritizePool = (pool: ProblemDefinition[]) => {
      const priority = shuffle(
        pool.filter((p) => {
          const prog = userState.problemProgress[p.id];
          return !prog || !(prog.mysqlSolved || prog.postgresSolved) || prog.needsIndependentRetry;
        })
      );
      const rest = shuffle(pool.filter((p) => !priority.some((x) => x.id === p.id)));
      return [...priority, ...rest];
    };

    // Blind mock tests only use human-reviewed problems (see isCuratedProblem).
    const mockPool = problems.filter(isCuratedProblem);
    const easyPool = prioritizePool(mockPool.filter((p) => p.difficulty === "easy"));
    const medPool = prioritizePool(mockPool.filter((p) => p.difficulty === "medium"));
    const hardPool = prioritizePool(mockPool.filter((p) => p.difficulty === "hard"));

    const quotas =
      mix === "foundation"
        ? { easy: 2, medium: 3, hard: 0 }
        : mix === "advanced"
          ? { easy: 0, medium: 2, hard: 3 }
          : { easy: 1, medium: 2, hard: 2 };

    const picked: ProblemDefinition[] = [
      ...easyPool.slice(0, quotas.easy),
      ...medPool.slice(0, quotas.medium),
      ...hardPool.slice(0, quotas.hard),
    ];

    // Fill up to count if any bucket had fewer items
    if (picked.length < count) {
      const usedIds = new Set(picked.map((p) => p.id));
      for (const p of shuffle(mockPool)) {
        if (picked.length >= count) break;
        if (!usedIds.has(p.id)) {
          picked.push(p);
          usedIds.add(p.id);
        }
      }
    }

    // Shuffle final exam order so difficulty is truly blind
    const finalOrder = shuffle(picked.slice(0, count));

    return {
      sessionId: `mock_${ulid()}`,
      mode: "balanced" as const,
      isMockTest: true,
      mockMix: mix,
      createdAt: new Date().toISOString(),
      items: finalOrder.map((p) => ({
        problemId: p.id,
        slug: p.slug,
        title: p.title,
        difficulty: p.difficulty,
        track: p.track,
        primarySkill: p.primarySkill,
        primarySkillName: SKILL_MAP[p.primarySkill]?.name ?? p.primarySkill,
        reason: "topic_focus" as const,
        reasonDetail: "Blind Mock Test Question",
        suggestedDialect: "mysql" as const,
      })),
    };
  });

  // POST /api/problems/generate (SSE stream: AI generation + 3-Stage Auto-Verification)
  app.post("/api/problems/generate", async (req, reply) => {
    const parsed = GenerateProblemBodySchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid generator request", issues: parsed.error.issues });
    }

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "Access-Control-Allow-Origin": "*",
    });

    const sendEvent = (payload: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const outcome = await generateVerifiedProblem({
        request: parsed.data,
        provider: aiProvider,
        runners: { mysql: mysqlRunner, postgres: pgRunner },
        maxAttempts: 3,
        onProgress: (ev) => {
          if (ev.type === "completed") return; // Wait until saved & reloaded before emitting final completed event
          sendEvent(ev);
        },
      });

      if (outcome.ok) {
        watcher.markLocalWrite();
        await store.saveGeneratedProblem(outcome.problem);
        await reloadState();
        sendEvent({
          type: "completed",
          problem: {
            id: outcome.problem.id,
            slug: outcome.problem.slug,
            title: outcome.problem.title,
            difficulty: outcome.problem.difficulty,
            primarySkill: outcome.problem.primarySkill,
          },
          verification: outcome.verification,
        });
      }
    } catch (err) {
      sendEvent({ type: "failed", error: (err as Error).message });
    } finally {
      reply.raw.end();
    }
    return reply;
  });

  // POST /api/coach/hint (Contextual 3-tier hints with graceful offline fallback)
  app.post("/api/coach/hint", async (req, reply) => {
    const parsed = CoachHintBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid coach hint request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }

    const response = await getCoachHint(
      {
        problem,
        dialect: parsed.data.dialect,
        userSql: parsed.data.userSql,
        tier: parsed.data.tier,
        lastVerdict: parsed.data.lastVerdict,
        lastError: parsed.data.lastError,
        triggeredTraps: parsed.data.triggeredTraps,
      },
      aiProvider
    );

    // Record hint_used event in JSONL history
    const event: HistoryEvent = {
      eventId: ulid(),
      type: "hint_used",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      problemId: problem.id,
      dialect: parsed.data.dialect,
      tier: parsed.data.tier,
    };
    watcher.markLocalWrite();
    await store.appendEvent(event);
    events.push(event);

    return response;
  });

  // POST /api/coach/explain (Explain why one test failed, without revealing the answer.
  // Not a hint: it describes the learner's own result, so it is not recorded as hint_used.)
  app.post("/api/coach/explain", async (req, reply) => {
    const parsed = ExplainFailureBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid explain request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }
    return explainFailure({ ...parsed.data, problem }, aiProvider);
  });

  // POST /api/coach/review (Post-AC code review & cross-dialect comparison)
  app.post("/api/coach/review", async (req, reply) => {
    const parsed = CoachReviewBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid coach review request", issues: parsed.error.issues });
    }
    const problem =
      problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: `Problem "${parsed.data.problemId}" not found.` });
    }
    // The review shows reference SQL, so it is locked until this dialect is solved.
    // Otherwise it is an unrecorded peek at the answer (see docs/decisions.md, 2026-12-09).
    const prog = userState.problemProgress[problem.id];
    const solvedHere =
      parsed.data.dialect === "mysql" ? prog?.mysqlSolved : prog?.postgresSolved;
    if (!solvedHere) {
      return reply.code(403).send({
        error: "Review unlocks after you pass this problem in this engine.",
      });
    }

    return getPostAcReview(
      {
        problem,
        dialect: parsed.data.dialect,
        userSql: parsed.data.userSql,
      },
      aiProvider
    );
  });

  // GET /api/dashboard
  app.get("/api/dashboard", async () => {
    const curated = problems.filter(isCuratedProblem);
    const nextProblem =
      curated.find((p) => {
        const prog = userState.problemProgress[p.id];
        return !(prog?.mysqlSolved || prog?.postgresSolved);
      }) ??
      curated.find((p) => {
        const prog = userState.problemProgress[p.id];
        return !(prog?.mysqlSolved && prog?.postgresSolved);
      }) ??
      curated[0];

    return {
      kpis: { ...userState.kpis, overallMastery: measuredState.kpis.overallMastery },
      skillMastery: measuredState.skillMastery,
      trapStats: measuredState.trapStats,
      practiceMode: buildTrainingTimeline(trainingEvents).mode,
      currentRound: buildTrainingTimeline(trainingEvents).currentRound,
      firstMeasuredRound: FIRST_MEASURED_ROUND,
      dueReviews: userState.dueReviews,
      recentSubmissions: userState.recentSubmissions,
      lastReloadedAt,
      recommendedProblem: nextProblem
        ? {
            id: nextProblem.id,
            slug: nextProblem.slug,
            title: nextProblem.title,
            difficulty: nextProblem.difficulty,
            primarySkill: nextProblem.primarySkill,
            track: nextProblem.track,
          }
        : null,
    };
  });

  // GET /api/reports/weakness?format=md
  app.get("/api/reports/weakness", async (req, reply) => {
    const query = req.query as Record<string, string | undefined>;
    const format = (query.format ?? "md").toLowerCase();
    if (format !== "md") {
      return reply.code(400).send({ error: `Unsupported format "${format}". Use ?format=md.` });
    }

    const now = new Date();
    const dateStr = formatLocalDate(now);
    const markdown = buildWeaknessReportMarkdown({
      problems,
      events: measuredEvents,
      userState: measuredState,
      now,
      timeline: buildTrainingTimeline(trainingEvents),
    });

    return reply
      .header("Content-Type", "text/markdown; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="weakness-report-${dateStr}.md"`)
      .header("Access-Control-Expose-Headers", "Content-Disposition")
      .send(markdown);
  });

  // GET /api/profile — practice rounds, per-problem growth, and timed interview history
  // Course problems always; generated ones only once practiced, so they don't pad "not started".
  app.get("/api/profile", async () => {
    const practiced = new Set(events.map((e) => e.problemId));
    const scope = problems.filter((p) => isCuratedProblem(p) || practiced.has(p.id));
    return {
      ...buildProfileReport(scope, events, trainingEvents),
      interviewHistory: summarizeInterviewAttempts(interviewEvents),
    };
  });

  async function appendInterviewEvent(event: InterviewEvent): Promise<void> {
    watcher.markLocalWrite();
    await store.appendEvent(event);
    interviewEvents.push(event);
  }

  // POST /api/sessions/interview — Timed Interview Mode (30 min, 3 random practiced problems, no hints/AI Coach)
  app.post("/api/sessions/interview", async (req, reply) => {
    const parsed = z
      .object({
        count: z.number().int().min(1).max(5).default(3),
        timeLimitSec: z.number().int().min(60).max(7200).default(1800),
        dialect: DialectSchema.optional(),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid interview options", issues: parsed.error.issues });
    }
    return buildTimedInterviewSession(problems, userState, parsed.data);
  });

  // POST /api/interview/attempts — Save a completed Timed Interview attempt to history
  app.post("/api/interview/attempts", async (req, reply) => {
    const parsed = z
      .object({
        sessionId: z.string().min(1),
        timeLimitSec: z.number().int().positive(),
        totalTimeSec: z.number().int().nonnegative(),
        timedOut: z.boolean().default(false),
        results: z.array(InterviewQuestionResultSchema).min(1),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid interview attempt payload", issues: parsed.error.issues });
    }

    const solvedCount = parsed.data.results.filter((r) => r.solved).length;
    const event: InterviewAttemptEvent = {
      eventId: ulid(),
      type: "interview_attempt",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      sessionId: parsed.data.sessionId,
      timeLimitSec: parsed.data.timeLimitSec,
      totalTimeSec: parsed.data.totalTimeSec,
      timedOut: parsed.data.timedOut,
      solvedCount,
      totalQuestions: parsed.data.results.length,
      results: parsed.data.results,
    };
    await appendInterviewEvent(event);
    return { ok: true, attempt: event };
  });

  // POST /api/interview/explain-answer — Post-AC "Explain Your Answer" interviewer feedback
  app.post("/api/interview/explain-answer", async (req, reply) => {
    const parsed = z
      .object({
        problemId: z.string().min(1),
        dialect: DialectSchema,
        userSql: z.string().min(1),
        explanation: z.string().min(10).max(3000),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: "Please write a 2-5 sentence explanation (at least 10 characters).", issues: parsed.error.issues });
    }

    const problem = problemsById.get(parsed.data.problemId) ?? problemsBySlug.get(parsed.data.problemId);
    if (!problem) {
      return reply.code(404).send({ error: "Problem not found." });
    }

    return reviewApproachExplanation(
      {
        problem,
        dialect: parsed.data.dialect,
        userSql: parsed.data.userSql,
        explanation: parsed.data.explanation,
      },
      aiProvider,
    );
  });

  // GET /api/cases — List all Open-Ended Business Cases (without hidden checkpoints)
  app.get("/api/cases", async () => {
    const progress = summarizeCaseProgress(interviewEvents);
    const items: PublicBusinessCaseSummary[] = businessCases.map((c) => {
      const p = progress[c.id];
      return {
        id: c.id,
        slug: c.slug,
        order: c.order,
        title: c.title,
        difficulty: c.difficulty,
        estimatedMinutes: c.estimatedMinutes,
        promptMd: c.promptMd,
        tableCount: c.schemaMetadata.tables.length,
        totalCheckpoints: c.checkpoints.length,
        bestHitCount: p?.bestHitCount ?? 0,
        attempts: p?.attempts ?? 0,
        completed: p?.completed ?? false,
      };
    });
    return { items, total: items.length };
  });

  // GET /api/cases/:slug — One Open-Ended Business Case (never exposes hidden checkpoints)
  app.get("/api/cases/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const businessCase = casesBySlug.get(slug) ?? businessCases.find((c) => c.id === slug);
    if (!businessCase) {
      return reply.code(404).send({ error: `Business case "${slug}" not found.` });
    }
    const progress = summarizeCaseProgress(interviewEvents)[businessCase.id];
    const detail: PublicBusinessCaseDetail = {
      id: businessCase.id,
      slug: businessCase.slug,
      order: businessCase.order,
      title: businessCase.title,
      difficulty: businessCase.difficulty,
      estimatedMinutes: businessCase.estimatedMinutes,
      promptMd: businessCase.promptMd,
      contextMd: businessCase.contextMd,
      tableCount: businessCase.schemaMetadata.tables.length,
      totalCheckpoints: businessCase.checkpoints.length,
      bestHitCount: progress?.bestHitCount ?? 0,
      attempts: progress?.attempts ?? 0,
      completed: progress?.completed ?? false,
      schemaMetadata: businessCase.schemaMetadata,
      ddl: businessCase.ddl,
    };
    return { businessCase: detail };
  });

  // POST /api/cases/:slug/query — Run an exploratory read-only query on a business case DB
  app.post("/api/cases/:slug/query", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const businessCase = casesBySlug.get(slug) ?? businessCases.find((c) => c.id === slug);
    if (!businessCase) {
      return reply.code(404).send({ error: `Business case "${slug}" not found.` });
    }
    const parsed = z
      .object({
        dialect: DialectSchema,
        sql: z.string().min(1),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send({ error: "Invalid query payload", issues: parsed.error.issues });
    }
    const runner = gradingService.getRunner(parsed.data.dialect);
    return runBusinessCaseQuery(businessCase, parsed.data.dialect, parsed.data.sql, runner);
  });

  // POST /api/cases/:slug/grade — Grade learner's conclusion + exploratory queries against hidden checkpoints
  app.post("/api/cases/:slug/grade", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const businessCase = casesBySlug.get(slug) ?? businessCases.find((c) => c.id === slug);
    if (!businessCase) {
      return reply.code(404).send({ error: `Business case "${slug}" not found.` });
    }
    const parsed = z
      .object({
        conclusion: z.string().min(15).max(4000),
        queries: z
          .array(
            z.object({
              sql: z.string().min(1),
              columns: z.array(z.string()).optional(),
              rowCount: z.number().int().nonnegative().optional(),
              sampleRows: z.array(z.array(CellValueSchema)).max(25).optional(),
            }),
          )
          .max(30)
          .default([]),
      })
      .safeParse(req.body ?? {});
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: "Please write a brief conclusion (at least 15 characters).", issues: parsed.error.issues });
    }

    const result = await gradeBusinessCase(
      {
        businessCase,
        conclusion: parsed.data.conclusion,
        queries: parsed.data.queries,
      },
      aiProvider,
    );

    await appendInterviewEvent({
      eventId: ulid(),
      type: "case_evaluated",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      caseId: businessCase.id,
      slug: businessCase.slug,
      hitCheckpointIds: result.hitCheckpoints.map((h) => h.id),
      totalCheckpoints: result.totalCheckpoints,
      queryCount: parsed.data.queries.length,
    });

    return result;
  });

  async function appendTrainingEvent(event: TrainingEvent): Promise<void> {
    watcher.markLocalWrite();
    await store.appendEvent(event);
    trainingEvents.push(event);
    recomputeAll();
  }

  // POST /api/training/mode { enabled } — enter Dragon Warrior Training or go back to Normal Practice.
  app.post("/api/training/mode", async (req, reply) => {
    const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Body must be { enabled: boolean }" });
    }
    const before = buildTrainingTimeline(trainingEvents);
    if ((before.mode === "training") !== parsed.data.enabled) {
      await appendTrainingEvent({
        eventId: ulid(),
        type: "training_mode",
        ts: new Date().toISOString(),
        machineId: config.machineId,
        enabled: parsed.data.enabled,
      });
    }
    const after = buildTrainingTimeline(trainingEvents);
    return { ok: true, mode: after.mode, currentRound: after.currentRound };
  });

  // POST /api/rounds/start { round } — `round` must be the next round, which makes a
  // double click or a stale tab a no-op instead of skipping a round.
  app.post("/api/rounds/start", async (req, reply) => {
    const parsed = z.object({ round: z.number().int().min(FIRST_MEASURED_ROUND) }).safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "Body must be { round: number >= 2 }" });
    }
    const timeline = buildTrainingTimeline(trainingEvents);
    if (timeline.mode !== "training") {
      return reply.code(409).send({ error: "Enter Dragon Warrior Training before starting a round." });
    }
    const current = timeline.currentRound;
    if (parsed.data.round <= current) {
      return { ok: true, currentRound: current, alreadyStarted: true };
    }
    if (parsed.data.round !== current + 1) {
      return reply
        .code(409)
        .send({ error: `You are in Round ${current}; the next round is ${current + 1}.` });
    }
    await appendTrainingEvent({
      eventId: ulid(),
      type: "round_started",
      ts: new Date().toISOString(),
      machineId: config.machineId,
      round: parsed.data.round,
    });
    return { ok: true, currentRound: buildTrainingTimeline(trainingEvents).currentRound, alreadyStarted: false };
  });

  // GET /api/drafts/:problemId/:dialect
  app.get("/api/drafts/:problemId/:dialect", async (req, reply) => {
    const { problemId, dialect } = req.params as { problemId: string; dialect: string };
    const parsedDialect = DialectSchema.safeParse(dialect);
    if (!parsedDialect.success) {
      return reply.code(400).send({ error: "Invalid dialect" });
    }
    const sql = await store.readDraft(problemId, parsedDialect.data);
    return { sql };
  });

  // PUT /api/drafts/:problemId/:dialect
  app.put("/api/drafts/:problemId/:dialect", async (req, reply) => {
    const { problemId, dialect } = req.params as { problemId: string; dialect: string };
    const parsedDialect = DialectSchema.safeParse(dialect);
    const parsedBody = DraftBodySchema.safeParse(req.body);
    if (!parsedDialect.success || !parsedBody.success) {
      return reply.code(400).send({ error: "Invalid draft payload" });
    }
    await store.saveDraft(problemId, parsedDialect.data, parsedBody.data.sql);
    return { ok: true };
  });

  // POST /api/sync/reload
  app.post("/api/sync/reload", async () => {
    gradingService.clearCache();
    const summary = await reloadState();
    return { ok: true, ...summary };
  });

  return {
    app,
    close: async () => {
      await watcher.close();
      await app.close();
      await Promise.all([mysqlRunner.close(), pgRunner.close()]);
    },
  };
}
