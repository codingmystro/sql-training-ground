# Changelog

All notable changes to **SQL Training Ground** are documented here.  
Versioning follows Semantic Versioning (`MAJOR.MINOR.PATCH`).

## [Unreleased]

## [1.4.0] - 2026-12-11
### Added
- **Course 5: Interview Ready (4 parts):**
  - **Timed Interview Mode:** 30-minute countdown session (`POST /api/sessions/interview`) picking 3 random problems the learner has attempted or mastered (with fallback if fewer than 3), locking hints, solutions, AI Coach, and mistake explanations while active. Shows a full end-of-round summary modal (solved/unsolved, time per problem, speed tier `quick` / `average` / `slow`) and saves every attempt to JSONL history (`POST /api/interview/attempts`) displayed on `/profile`.
  - **Explain Your Answer:** After any passing Submit, prompts the learner to explain their SQL approach in 2–5 sentences and sends the question, DDL, learner SQL, and explanation (never reference SQL, protected by the existing `findSolutionLeak` guard) to Gemini (`POST /api/interview/explain-answer`) for interviewer-style feedback (`whatWasClear`, `whatWasMissing`, `followUpQuestion`), with graceful offline fallback.
  - **4 Open-Ended Business Cases (`/interview/cases/[slug]`):** Realistic vague prompts (`Weekly Orders Drop`, `Checkout Conversion Dip`, `SME Portfolio Delinquency Spike`, `Gross Margin Erosion`) backed by identical MySQL 8 and PostgreSQL 16 datasets. Learners run multiple exploratory queries in a dedicated workbench, submit a written root-cause conclusion, and get checkpoint grading (`POST /api/cases/:slug/grade`) that confirms hit checkpoints while giving only guiding hint questions for missing ones.
  - **Big Unfamiliar Database (`ShopPulse E-Commerce`, 16 tables, ~4,300 rows) + Schema Browser:** 6 new verified curated problems (`073`–`078`, bringing the total to **78 verified problems**) on a shared 16-table e-commerce schema seeded identically in MySQL 8 and PostgreSQL 16, paired with a searchable **Schema** tab showing tables, columns, primary keys, and foreign-key relationships.

## [1.3.0] - 2026-12-10
### Added
- **Course 4: Faster & Cleaner SQL (#18, #19, #21):**
  - Speed checks on 5 problems (`001`, `005`, `007`, `010`, `034`) comparing rows read on large hidden datasets against the reference solution on both MySQL 8 and PostgreSQL 16, rated in 3 tiers: **quick** (≤ 3×), **average** (3–8×), and **slow** (> 8×). In Dragon Warrior mode, slow answers still count as clean while tagged as slow on Profile.
  - 3 **Tidy** lessons (`070`–`072`, bringing the total to **72 verified problems**) with starter SQL and deterministic neatness tips (`packages/shared/src/grading/style.ts`).
- **Workspace Course Navigation & Problem List Drawer (#17, #22):** LeetCode-style slide-over drawer (`Problem List`) with all 4 courses (`Beginner`, `Intermediate`, `Advanced`, `Faster & Cleaner`), grouped lessons, solved/fast/neat progress, `Unsolved only` / `Show tags` toggles, header `Prev / Next` buttons, and a `Next Problem` button in the Accepted banner.
- **Dictionary guides (#20):** a new **How it works** group at the top of the Dictionary with three step-by-step guides: **How CTEs work**, **How subqueries work**, and **How window functions work**.
- **Dictionary input tables:** every Dictionary entry that queries sample tables now renders the exact raw input tables (`players`, `teams`, `orders`, `staff`, `daily_sales`, `contacts`, `products`) right above its examples so you can trace input → SQL → output without leaving the page.
### Fixed
- **SQL Editor autocomplete (#16):** disabled `acceptSuggestionOnEnter` and `acceptSuggestionOnCommitCharacter` so pressing `Enter` always inserts a newline while `Tab` or mouse click accepts suggestions.

## [1.2.0] - 2026-12-09
### Added
- **Practice modes and Profile page (`/profile`) (#14):** Choose **Normal Practice** (everything counts, as before) or **Dragon Warrior Training**, which practices in rounds. Training Round 1 is a mistake round that never affects mastery, trap stats or the Weakness Report. Rounds 2 and later are measured, and a problem is **Mastered** after a clean solve (first submit correct, no hints, no solution) in its latest round. The Profile page shows round-by-round stats and each problem's growth. Leaving training and coming back resumes the same round. Existing history needs no migration.
- **SQL Dictionary page (`/dictionary`):** 76 plain-English entries covering every function and building block in the DataCamp SQL track and the Course Path (functions, CASE, joins, CTEs, window frames). Each entry explains how it works, NULL and edge cases, MySQL vs PostgreSQL differences, what it combines with, and examples. Searchable by name and alias, with links between entries.
- **Real example output:** every example result was produced by running it on MySQL 8 and PostgreSQL 16 (`packages/curriculum/scripts/dictionary/run_examples.py`), and differences between the two are shown side by side.
### Changed
- `MarkdownView` renders Markdown tables and skips HTML comments.
- **Profile menu (#14):** Database status, version/updates, Sync and light/dark mode moved into one Profile menu in the top bar. A status dot still signals an available update or a stopped engine.
- **Course chapters (#14):** Course Path lessons are grouped into collapsible chapters by topic, with per-chapter progress. Only the chapter holding your next lesson opens by default.
- Dashboard counter renamed from "mastered" to "solved", so "mastered" only means the training definition.

## [1.1.1] - 2026-12-09
### Fixed
- **Spaced Repetition Schedule:** Re-solving a card in the same session no longer advances its SM-2 interval; only reviews on or after the due date count (#1).
- **Windows MySQL Config Ignored:** MySQL settings moved from a mounted `my.cnf` (rejected on Windows as world-writable) into `docker-compose.yml` flags, so both machines run the same engine config (#2).
- **Fresh-Clone `pnpm dev`:** `@stg/shared` is built automatically before dev starts (#2).
- **Update Badge Honesty:** Shows commits behind even when the version number is unchanged, and warns when an update needs `pnpm db:reset` (#4).
- **Order-Insensitive Grading:** Correct answers could be marked wrong when rows came back in a different order (ICU sort ignoring the row separator, or float values near a rounding boundary). Verdict now comes from pairing rows, not from sorting (#5).
- **Stale Build Artifacts:** `typecheck`, `test` and `verify:curriculum` rebuild shared code first, so they never run against an outdated `dist/` (#7).

### Docs
- Agent rules, cross-review workflow and a Windows + Mac verification checklist in `AGENTS.md` (#3, #6).
- Problem count corrected from 36 to 40 in `README.md` and `AGENTS.md`.

## [1.1.0] - 2026-12-08
### Added
- **3-Mode Learning Dashboard:**
  1. **Course Path (`Beginner` → `Intermediate` → `Advanced`):** Structured progression with per-course progress bars, numbered lessons (`#1..#40`), and direct `Start / Continue` buttons.
  2. **Blind 5-Question Mock Test (`POST /api/sessions/mock-test`):** Randomly mixes difficulties (`Full Mix`, `Foundation Mix`, `Senior Mix`), hides difficulty/tags and locks Hints/Solution/AI Coach until you click **Finish & Grade Test**, then displays a full **Scorecard** (`X/5 Passed`) with review links.
  3. **Practice by Topic:** 8 clean grouped SQL topics with completion counts.
- **4 New Warm-up Beginner Problems (40/40 Verified on Real MySQL 8 & PG 16):** Added `Large Countries Overview`, `Authors Who Viewed Their Own Articles`, `High-Spending Paid Customers (WHERE vs HAVING)`, and `Department Headcount & Average Salary (Basic LEFT JOIN)` to start Course 1 smoothly; reclassified `Customers Without Completed Orders` to `Medium` (Intermediate).
- **Blur + Confirmation Gate on `Solution` Tab & `solution_viewed` Event Tracking:** Peeking at a solution before solving independently requires explicit confirmation and flags the problem as **`Viewed Solution · Needs Retry`** across Dashboard & Workspace until you solve it cleanly later without peeking.
- **Plain-English Execution Plan Grading (`ExplainPlanViewer`):** Automatically rates query plans (`Good Execution Plan` / `Watch Out` / `Slow Plan`) and explains Hash Anti-Join, Index Lookups, tiny-table scans, and non-sargable predicates in everyday language.
### Changed
- **Numbered Title Inside Description:** Displays `#N. Problem Title` and difficulty badge directly at the top of `Description` (hidden in Blind Mock Test mode).
- **Hidden Edge-Case Inputs Collapsed by Default:** On failed hidden tests, the raw input tables stay collapsed with a click-to-reveal prompt so you practice reasoning through edge cases first.

## [1.0.6] - 2026-12-08
### Changed
- **Blank SQL Editor on New Problems:** Removed pre-filled starter SQL comments and `SELECT * FROM ... LIMIT 10` template — every new problem now opens completely blank so you write from scratch.
- **Explicit `Save Draft` (`Ctrl/Cmd + S`) & `Clear` Buttons:** Click **Save Draft** whenever you want to save work-in-progress to resume later (synced across Mac & Windows), or click **Clear** to wipe the editor and draft completely blank.

## [1.0.5] - 2026-12-08
### Added
- **Automatic Edge-Case Failure Explanation (`FailureDiagnosisBox`):** Whenever a Run or Submit test case fails (`WA`, `SE`, `RE`, `TLE`), the `Test Result` pane automatically diagnoses your live SQL & diff (e.g., `NOT IN` + `NULL` collapse, `LEFT JOIN` filter in `WHERE`, `INNER JOIN` dropping unmatched rows, Join Fan-Out duplicates, MySQL double-quoted strings, PG integer division, missing `ORDER BY`) alongside the exact edge-case trap defense tip and auto-expanded input tables preview.
### Fixed
- **Schema Table Alignment:** Removed `max-w-md` width mismatch on Schema tables inside `Description` so table borders and rows align cleanly edge-to-edge.
- **Single Clean Example:** Shows 1 crisp visual `Example 1` (Input Tables → Expected Output) and automatically strips duplicate inline text examples from `statementMd`.

## [1.0.4] - 2026-12-08
### Changed
- **Optional Workspace Timer (Off by Default):** Replaced the always-running stopwatch in the workspace header with a 1-click toggleable timer icon (hidden/off by default for stress-free practice; click the clock icon anytime to show/hide and remember your preference in `localStorage`).

## [1.0.3] - 2026-12-08
### Changed
- **LeetCode SQL 50–Style Problem Description:** Every problem now displays full Schema tables (`Column Name | Type` with PK/FK badges + collapsible `SQL Schema` DDL), the problem statement, and real **Example 1 / Example 2** Input & Expected Output data tables directly inside `Description` (auto-generated & cached from real engines for all 36 curated + AI-generated problems).
- **Simplified 4-Tab Workspace Left Pane:** Reduced from 6 tabs to **4 clean tabs** (`Description | Solution | History | AI Coach`), folding `Schema`, `Dialect Notes`, `Hints`, and spoiler `Traps` neatly inside `Description`.

## [1.0.2] - 2026-12-08
### Changed
- **Redesigned Clean & Action-First Dashboard:** Replaced the noisy 34-skill heatmap, marketing text block, and 4-mode session jargon with a clear **Next Problem** hero action card (`Solve Now` + 1-click `4-Problem Practice Session`), compact progress bar, LeetCode-style **Up Next to Practice** queue (with `All` / `SQL 50 Core` / `Advanced` tabs), and a focused **Needs More Practice** panel showing only skills/mistakes you actually struggled with.

## [1.0.1] - 2026-12-08
### Added
- **1-Click Desktop App Icon (No Terminal Needed):** Click **Desktop Icon** (or open the version modal) to create `SQL Training Ground.app` on macOS Desktop (with custom app icon & baked-in PATH) or `SQL Training Ground.lnk` on Windows Desktop. Double-clicking automatically launches Docker Desktop if stopped, brings up MySQL 8 & PostgreSQL 16, starts the app silently in background, and opens your browser.
- **1-Click Clean Shutdown (`Power` button):** Stop the local Web & API servers cleanly from the top navigation bar (with optional checkbox to stop Docker DB containers) — no Terminal or `Control + C` hangs.
- **Double-Click Repo Launchers:** Added `Start-Mac.command`, `Stop-Mac.command`, `Start-Windows.bat`, and `Stop-Windows.bat` backed by cross-platform `scripts/launch-app.mjs` & `scripts/stop-app.mjs`.

## [1.0.0] - 2026-12-08
### Added
- **In-App Version & Updater:** Version badge (`v1.0.0`) in header, automatic background update check against `origin/main`, Changelog modal, one-click **Update Now** button, and cross-platform `pnpm update:app` CLI script.
- **Phase 4 — Query Optimization & Polish:** Real `EXPLAIN` / `EXPLAIN ANALYZE` visualizer for MySQL 8 (`FORMAT=JSON`) and PostgreSQL 16 (`FORMAT JSON`), user-authored **Custom Test Cases** graded against verified reference SQL, Dual-Dialect Challenge CTA on AC.
- **Phase 3 — Pluggable AI Engine & AI Coach:** Gemini Free Tier (default), Ollama (local offline), and OpenAI-compatible provider support; On-Demand AI Problem Generator with 3-Stage Real-Engine Auto-Verification (SSE streaming); AI Coach tab with 3-tier hints and Post-AC cross-dialect review.
- **Phase 2 — Adaptive Engine & Full Curriculum:** Modified SM-2 Spaced Repetition with automatic MySQL ↔ PostgreSQL dialect flip, Adaptive Session Builder (4 modes), interactive 34-Skill Roadmap (`/roadmap`), `chokidar` auto-sync reload, and 36 verified curated problems covering 34/34 micro-skills.
- **Phase 1 — MVP Core:** Dual-engine Docker sandbox (MySQL 8.0 & PostgreSQL 16, 2-role least-privilege isolation), cell-by-cell diff engine, LeetCode split-pane workspace with Monaco SQL autocomplete and Dark/Light mode, conflict-free per-machine JSONL sync storage (`DATA_DIR`).
### Fixed
- Fixed `400 Bad Request` when clicking **Sync** (`POST /api/sync/reload` with empty body) by only attaching `Content-Type: application/json` when a request body is present.
