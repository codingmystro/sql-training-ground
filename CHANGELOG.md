# Changelog

All notable changes to **SQL Training Ground** are documented here.  
Versioning follows Semantic Versioning (`MAJOR.MINOR.PATCH`).

## [1.0.0] - 2026-12-08
### Added
- **In-App Version & Updater:** Version badge (`v1.0.0`) in header, automatic background update check against `origin/main`, Changelog modal, one-click **Update Now** button, and cross-platform `pnpm update:app` CLI script.
- **Phase 4 — Query Optimization & Polish:** Real `EXPLAIN` / `EXPLAIN ANALYZE` visualizer for MySQL 8 (`FORMAT=JSON`) and PostgreSQL 16 (`FORMAT JSON`), user-authored **Custom Test Cases** graded against verified reference SQL, Dual-Dialect Challenge CTA on AC.
- **Phase 3 — Pluggable AI Engine & AI Coach:** Gemini Free Tier (default), Ollama (local offline), and OpenAI-compatible provider support; On-Demand AI Problem Generator with 3-Stage Real-Engine Auto-Verification (SSE streaming); AI Coach tab with 3-tier hints and Post-AC cross-dialect review.
- **Phase 2 — Adaptive Engine & Full Curriculum:** Modified SM-2 Spaced Repetition with automatic MySQL ↔ PostgreSQL dialect flip, Adaptive Session Builder (4 modes), interactive 34-Skill Roadmap (`/roadmap`), `chokidar` auto-sync reload, and 36 verified curated problems covering 34/34 micro-skills.
- **Phase 1 — MVP Core:** Dual-engine Docker sandbox (MySQL 8.0 & PostgreSQL 16, 2-role least-privilege isolation), cell-by-cell diff engine, LeetCode split-pane workspace with Monaco SQL autocomplete and Dark/Light mode, conflict-free per-machine JSONL sync storage (`DATA_DIR`).
### Fixed
- Fixed `400 Bad Request` when clicking **Sync** (`POST /api/sync/reload` with empty body) by only attaching `Content-Type: application/json` when a request body is present.
