# SQL Training Ground

Offline-first, adaptive SQL training platform running on **real MySQL 8.0 and PostgreSQL 16** engines via Docker Desktop (\$0/month), inspired by **LeetCode SQL 50** edge-case rigor and extended to **Advanced SQL**.

> Detailed design & roadmap: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)

## Features (Phase 1 MVP)

- **Real Dual-Engine Sandbox:** Runs queries on real **MySQL 8.0** and **PostgreSQL 16** containers with 2-role least-privilege isolation (`runner_admin` + read-only `runner_student`), ephemeral namespaces, strict `sql_mode`, and 3-second query timeouts.
- **LeetCode-Style Workspace:** Resizable split-pane UI with **Dark Mode & Light Mode** toggle (synced with Monaco Editor), schema-aware SQL autocomplete (tables, aliases, columns, dialect functions), SQL formatter, keyboard shortcuts (`Ctrl/Cmd + Enter` to Run, `Ctrl/Cmd + Shift + Enter` to Submit), and **Cell-by-Cell Diff Table** with explicit `NULL` vs `""` badges.
- **12 Strict Curated Problems (Verified):** Covers core SQL 50 traps (`NOT IN` NULL collapse, `LEFT JOIN` WHERE trap, Join Fan-Out, PG Integer Division, Division by Zero, Timestamp `BETWEEN` boundaries, `DENSE_RANK` ties, Scalar NULL) plus Advanced SQL (Gaps & Islands, Rolling 7-Day `RANGE` Window Frames, Clickstream Sessionization, Recursive Org Chart).
- **3-Stage Auto-Verification Pipeline (`pnpm verify:curriculum`):** Validates DDL/seed on both engines, cross-dialect output parity (`ref_mysql == ref_postgres`), and mutation checks (buggy queries must fail hidden traps).
- **Conflict-Free Multi-Device Sync (Mac ↔ Windows PC):** Stores learning history as per-machine append-only JSONL files (`$DATA_DIR/history/<machine-id>-<YYYY-MM>.jsonl`) so Synology Drive / Google Drive Desktop syncs cleanly with zero file conflicts.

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
```

### 2. Install & Start Local Sandbox Engines
```bash
pnpm install
pnpm db:up
```

### 3. (Optional) Run Tests & Verify All Curated Problems on Real Engines
```bash
pnpm test
pnpm verify:curriculum
```

### 4. Start the App
```bash
pnpm dev
```
- Web UI: `http://localhost:3000`
- Fastify API: `http://localhost:4000`