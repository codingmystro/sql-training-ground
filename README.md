# SQL Training Ground

Offline-first, adaptive SQL training platform running on **real MySQL 8.0 and PostgreSQL 16** engines via Docker Desktop ($0/month), inspired by **LeetCode SQL 50** edge-case rigor and extended to **Advanced SQL**.

> Detailed system design: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## Features (All 4 Phases Complete)

- **Real Dual-Engine Sandbox (MySQL 8.0 & PostgreSQL 16):** Executes every query in ephemeral namespaces with 2-role least-privilege isolation (`runner_admin` + strictly read-only `runner_student`), strict `sql_mode`, raw type/date parsers (zero timezone shift), and 3-second query timeouts.
- **78 Strict Curated Problems Covering 34/34 Micro-Skills + Course 5 Interview Ready:** 20 **SQL 50 Core** micro-skills (`NOT IN` NULL collapse, 3-valued logic, `LEFT JOIN` ON-vs-WHERE, Join Fan-Out, PG Integer Division, Division by Zero, Timestamp `BETWEEN` boundaries, `DENSE_RANK` ties, Scalar `NULL`, `UNION ALL` duplicates) + 14 **Advanced SQL** micro-skills (Window Frames `ROWS` vs `RANGE`, `LAST_VALUE` frame trap, Exact Window Median, Gaps & Islands, Nested Overlapping Intervals, Sweep-Line Peak Concurrency, Date Spine Gap Filling, Cohorts & Ordered 3-Step Funnels, Recursive Org Charts, Cyclic Graph Traversal with Cycle Guard, Pivoting, JSON Extraction & MySQL JSON `null` trap, `EXPLAIN` Sargability) + **Faster & Cleaner SQL** speed & tidy lessons + **Interview Ready** (Timed Interview Mode, Explain Your Answer, 4 Open-Ended Business Cases, and 6 problems on a 16-table ShopPulse e-commerce schema).
- **3-Stage Auto-Verification Pipeline (`pnpm verify:curriculum`):** Verifies DDL/seed on both real engines, 100% cross-dialect output parity (`ref_mysql == ref_postgres`), and mutation checks (every `buggy_query` must fail hidden traps).
- **Adaptive Engine, SM-2 Spaced Repetition & 34-Skill Roadmap:**
  - Interactive **Start Adaptive Session** launcher (4 modes: *Balanced*, *Weakness Drill*, *Spaced Review*, *Topic Focus*) with a Workspace session navigation strip (`Prev` / `Next` / `Skip` / `Finish`).
  - Modified SM-2 spaced repetition automatically suggests flipping dialects (`MySQL 8 ↔ PostgreSQL 16`) on review.
  - Interactive **34-Skill Roadmap** (`/roadmap`) with prerequisite tracking and one-click Skill Drill.
- **Pluggable AI Engine & AI Coach:**
  - Supports **Gemini API (Free Tier default)**, **Ollama (100% local offline LLM)**, and **OpenAI-compatible APIs**.
  - **On-Demand AI Problem Generator:** Generates targeted SQL problems by skill/trap, runs the real 3-Stage Auto-Verification Pipeline with up to 3 self-healing retries (live SSE progress UI), and saves verified JSON atomically to `$DATA_DIR/problems/generated/`.
  - **AI Coach Tab:** Query-aware 3-tier progressive hints + Post-AC cross-dialect code review (with graceful offline diagnostic fallback when no API key is configured).
- **Query Optimization (`EXPLAIN` / `EXPLAIN ANALYZE`) & Custom Test Cases:**
  - Inspect real MySQL 8 (`FORMAT=JSON` & `EXPLAIN ANALYZE`) and PostgreSQL 16 (`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`) execution plans with index/scan insights inside the Workspace.
  - Author **Custom Test Cases** (`INSERT INTO ...`) and grade your query against the verified reference solution with Cell-by-Cell Diff.
- **LeetCode-Style UI with Dark & Light Mode:** Resizable split-pane workspace, Monaco SQL Editor with schema-aware autocomplete (tables, aliases, columns, dialect functions) synced with Dark/Light themes, SQL formatter, keyboard shortcuts (`Ctrl/Cmd+Enter` Run, `Ctrl/Cmd+Shift+Enter` Submit).
- **Conflict-Free Multi-Device Sync (Mac ↔ Windows PC):** Event-sourced per-machine append-only JSONL history (`$DATA_DIR/history/<machine-id>-<YYYY-MM>.jsonl`) + `chokidar` auto-reload on Synology Drive / Google Drive Desktop sync — **0% file conflict**.

## Quickstart (Mac & Windows PC)

### Prerequisites
- **Node.js 22+** and **pnpm 10+**
- **Docker Desktop** (running)

### 1. Clone & Configure `.env`
```bash
cp .env.example .env
```
Edit `.env` to set your machine name and synced data folder:
```dotenv
# Mac example:
MACHINE_ID=macbook-pro
DATA_DIR=/Users/yourname/SynologyDrive/sql-training-ground-data

# Windows example:
# MACHINE_ID=win-desktop
# DATA_DIR=D:\SynologyDrive\sql-training-ground-data

# Optional AI (Free Gemini API or 100% local Ollama):
AI_PROVIDER=gemini
AI_MODEL=gemini-3.5-flash
GEMINI_API_KEY=
```

### 2. Install & Start Local Sandbox Engines
```bash
pnpm install
pnpm db:up
```

### 3. (Optional) Run Unit Tests & Verify All 78 Curated Problems on Real Engines
```bash
pnpm test
pnpm verify:curriculum
```

### 4. Start the App
```bash
pnpm dev
```
- Web UI: `http://localhost:3000`
- Fastify API: `http://localhost:4000` (automatically proxied at `/api/*` by Next.js)

## Daily 1-Click Launch (No Terminal Needed)

After your first launch, you never need Terminal again:
1. Click **Desktop Icon** (or the version pill `v1.0.1`) in the top navigation bar → **Create Desktop Icon**.
2. On **Mac**, a native **`SQL Training Ground.app`** appears on your Desktop (you can also drag it to your Dock). On **Windows**, a **`SQL Training Ground`** shortcut appears on your Desktop.
3. **Next time you want to study:** double-click the icon — it automatically starts Docker Desktop (if closed), boots MySQL 8 & PostgreSQL 16, starts the app in the background, and opens your browser.
4. **When done:** click the **Power (`⏻`)** button in the top-right corner of the app to shut down cleanly (or double-click `Stop-Mac.command` / `Stop-Windows.bat`).

## Updating to the Latest Version

The app uses semantic versioning (`package.json` + [`CHANGELOG.md`](./CHANGELOG.md)) and includes a built-in updater:

- **In-App (Recommended):** Click the version badge (`v1.0.0`) in the top navigation bar (turns green with **`Update vX.Y.Z`** when a newer release is available on GitHub) → review the changelog → click **Update Now**. Your local progress in `$DATA_DIR` and `.env` are untouched.
- **CLI Alternative (Mac & Windows):**
  ```bash
  pnpm update:app
  ```
- **Offline Safe:** When you have no internet connection, the update check degrades gracefully to `Offline` without blocking any features.