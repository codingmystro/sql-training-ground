# SQL Training Ground — System Design & MVP Blueprint

> **Trạng thái:** Implemented v1.0 (Hoàn tất cả 4 Phases — Verified on MySQL 8.0 & PostgreSQL 16)  
> **Repository:** `codingmystro/sql-training-ground`  
> **Mục tiêu:** Xây dựng nền tảng luyện SQL thích ứng (Adaptive SQL Training) chạy **Offline-First ($0/tháng)** trên **MySQL 8** và **PostgreSQL 16** thật, lấy cảm hứng từ độ gắt edge-case của **LeetCode SQL 50** và mở rộng lên **Advanced SQL**.

---

## Mục lục

1. [Tổng quan & Nguyên tắc thiết kế](#1-tổng-quan--nguyên-tắc-thiết-kế)
2. [Kiến trúc hệ thống tổng thể](#2-kiến-trúc-hệ-thống-tổng-thể)
3. [Cấu trúc Monorepo](#3-cấu-trúc-monorepo)
4. [Curriculum, Skill Taxonomy & Edge-Case Traps](#4-curriculum-skill-taxonomy--edge-case-traps)
5. [Data Model & Lưu trữ chống xung đột (`DATA_DIR`)](#5-data-model--lưu-trữ-chống-xung-đột-data_dir)
6. [SQL Grading Engine & Sandbox Security](#6-sql-grading-engine--sandbox-security)
7. [Adaptive Engine & Spaced Repetition](#7-adaptive-engine--spaced-repetition)
8. [AI Engine & Auto-Verification Pipeline](#8-ai-engine--auto-verification-pipeline)
9. [UI/UX Architecture (LeetCode-Inspired)](#9-uiux-architecture-leetcode-inspired)
10. [API Specification](#10-api-specification)
11. [Vận hành Local & Đồng bộ Mac ↔ Windows PC](#11-vận-hành-local--đồng-bộ-mac--windows-pc)
12. [Lộ trình triển khai (Phased Roadmap & MVP Scope)](#12-lộ-trình-triển-khai-phased-roadmap--mvp-scope)

---

## 1. Tổng quan & Nguyên tắc thiết kế

### 1.1. Bài toán cần giải quyết
LeetCode SQL 50 rất tốt ở khả năng bắt lỗi edge-case (NULL traps, bảng rỗng, fan-out join, chia 0, tie-breaking), nhưng có 3 hạn chế khi luyện sâu:
1. **Ít bài trên mỗi chủ đề:** Làm xong 1–2 bài chưa đủ hình thành phản xạ, nhất là khi gặp biến thể schema khác.
2. **Thiếu tính thích ứng & ôn tập ngắt quãng:** Không đo được bạn hay dính loại bẫy nào nhất (ví dụ hay quên `NOT IN` với `NULL` hay hay dính duplicate join fan-out) và không có lịch ôn lại tự động.
3. **Khoảng trống Advanced SQL & Multi-Dialect:** Chưa bao phủ sâu Window Frames (`ROWS` vs `RANGE`), Gaps & Islands, Recursive CTE, Pivoting, `EXPLAIN` plan, và khó so sánh trực tiếp hành vi khác biệt giữa **MySQL 8** vs **PostgreSQL 16**.

### 1.2. Nguyên tắc kiến trúc (Non-Negotiable Constraints)
- **Real Engine Execution:** Mọi truy vấn chạy trên **MySQL 8.0** và **PostgreSQL 16** thật qua Docker Desktop (không giả lập bằng SQLite/DuckDB để giữ nguyên hành vi dialect thật).
- **Offline-First & $0/tháng:** Toàn bộ app, DB engines, chấm bài và kho bài curated chạy hoàn toàn local. Không cần server cloud, không chạy Docker trên NAS (Synology DS223j chỉ có 1GB RAM — chỉ dùng làm file sync storage).
- **Conflict-Free Multi-Device Sync:** Không dùng file SQLite/binary trong thư mục đồng bộ. Toàn bộ lịch sử học tập dùng mô hình **Event-Sourced append-only JSONL theo từng máy** (`<machine-id>-<yyyy-mm>.jsonl`) kết hợp file đề bài JSON độc lập (`problems/<id>.json`). Mở app ở Mac hay PC đều tự recompute state sạch sẽ, **0% nguy cơ file conflict** trên Synology Drive / Google Drive Desktop.
- **Verified AI Content Only:** Mọi bài toán do AI sinh ra bắt buộc đi qua **Auto-Verification Pipeline 3 lớp** (DDL/Seed check → Cross-dialect parity check → Buggy-query mutation check) trước khi được lưu vào kho.
- **Pluggable AI with Graceful Degradation:** Mặc định dùng **Gemini API (Free tier)** qua interface trừu tượng (`AIProvider`). Nếu offline hoặc chưa cấu hình API key, toàn bộ chức năng luyện bài curated, chấm bài, adaptive session và spaced repetition vẫn hoạt động 100%.

---

## 2. Kiến trúc hệ thống tổng thể

```mermaid
flowchart TB
    subgraph Client["Frontend (Next.js App Router - localhost:3000)"]
        UI_Dash["Dashboard & Roadmap\n(Heatmap, Top Traps, Adaptive CTA)"]
        UI_Work["LeetCode Workspace\n(Split-Pane, Monaco SQL Editor, Cell Diff)"]
        UI_Coach["AI Coach & Problem Generator"]
    end

    subgraph API["Backend API (Fastify + TypeScript - localhost:4000)"]
        Router["REST & SSE Routes"]
        Grader["Grading Engine\n(Sandbox Orchestrator + Normalizer + Diff)"]
        Adaptive["Adaptive & SRS Engine\n(In-Memory State Recompute)"]
        AIService["AI Service\n(Pluggable Provider + 3-Stage Verifier)"]
        Store["File Store & Watcher\n(Curated Repo + DATA_DIR)"]
    end

    subgraph Docker["Local Docker Compose (Mac / Windows PC)"]
        MySQL[("MySQL 8.0\n(Ephemeral DB: run_*)")]
        PG[("PostgreSQL 16\n(Ephemeral Schema: run_*)")]
    end

    subgraph Sync["DATA_DIR (Synology Drive / Google Drive Desktop)"]
        GenProb["problems/generated/*.json"]
        Events["history/<machine-id>-<YYYY-MM>.jsonl"]
        Prefs["profile/settings.json"]
    end

    subgraph External["External AI (Optional)"]
        Gemini["Gemini API (Default)\n/ OpenAI / Anthropic / Ollama"]
    end

    Client <-->|"HTTP JSON / SSE"| Router
    Router --> Grader
    Router --> Adaptive
    Router --> AIService
    Router --> Store

    Grader -->|"runner_admin / runner_student"| MySQL
    Grader -->|"runner_admin / runner_student"| PG
    AIService -->|"Auto-Verification"| Grader
    AIService <-->|"HTTPS"| Gemini

    Adaptive <--> Store
    Store <--> Sync
```

### Luồng tương tác chính
1. **Startup & Sync Reload:** Backend đọc kho bài curated từ `packages/curriculum` + bài AI đã verify từ `$DATA_DIR/problems/generated/`, đọc toàn bộ `$DATA_DIR/history/*.jsonl`, deduplicate theo `event_id` và tái dựng trạng thái Mastery, Trap Stats, Spaced Repetition vào RAM (< 50ms). File watcher (`chokidar`) tự động reload khi Synology Drive / Google Drive đồng bộ file mới từ máy còn lại.
2. **Code & Grade:** User viết SQL trong Monaco Editor, chọn dialect (`mysql` hoặc `postgres`), bấm **Run** (chạy public test cases + custom test case nếu có) hoặc **Submit** (chạy toàn bộ public + hidden test cases). Grading Engine tạo sandbox tạm, seed dữ liệu, chạy query của user dưới quyền chỉ đọc, normalize output, tính cell-level diff và ghi sự kiện vào file `.jsonl` của máy hiện tại.
3. **Adapt & Generate:** Adaptive Engine cập nhật ngay Mastery Score và Trap Profile. Khi user bấm **Start Adaptive Session**, hệ thống chọn bộ bài tối ưu; nếu kho bài cho một micro-skill/trap cụ thể đã cạn, user có thể kích hoạt **AI Problem Generator** để sinh bài mới và tự kiểm chứng ngay trên MySQL 8 + PostgreSQL 16.

---

## 3. Cấu trúc Monorepo

Sử dụng **`pnpm` workspaces** (nhẹ, cài nhanh, hỗ trợ tốt trên cả macOS và Windows).

```text
sql-training-ground/
├── apps/
│   ├── web/                          # Next.js (App Router + Tailwind CSS + Monaco Editor)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── page.tsx          # Dashboard (Adaptive CTA, Heatmap, Top Traps)
│   │   │   │   ├── roadmap/          # SQL 50 -> Advanced Skill Tree
│   │   │   │   ├── problems/         # Problem Bank + AI Generator modal
│   │   │   │   └── problems/[slug]/  # LeetCode Split-Pane Workspace
│   │   │   ├── components/
│   │   │   │   ├── workspace/        # EditorPane, DescriptionPane, ResultDiffTable, SchemaViewer
│   │   │   │   ├── dashboard/        # SkillHeatmap, TrapRadar, SessionLauncher
│   │   │   │   └── coach/            # Multi-tier Hint & Review drawer
│   │   │   └── lib/                  # API client, Monaco SQL autocomplete provider
│   │   └── package.json
│   │
│   └── api/                          # Fastify + TypeScript Backend
│       ├── src/
│       │   ├── routes/               # problems, grade, dashboard, sessions, coach, sync
│       │   ├── grading/
│       │   │   ├── mysql-runner.ts   # Ephemeral DB runner + timeout + KILL QUERY
│       │   │   ├── pg-runner.ts      # Ephemeral schema runner + statement_timeout
│       │   │   ├── normalizer.ts     # Cross-dialect type/date/float/null normalizer
│       │   │   └── diff.ts           # Row multiset/ordered matching + cell diff
│       │   ├── adaptive/
│       │   │   ├── recompute.ts      # Event-log -> Mastery, Traps, Streak, SRS
│       │   │   ├── srs.ts            # Modified SM-2 scheduler
│       │   │   └── session-builder.ts# Balanced / Weakness / Review / Frontier picker
│       │   ├── ai/
│       │   │   ├── provider.ts       # AIProvider interface
│       │   │   ├── gemini-provider.ts# Default Gemini implementation
│       │   │   ├── generator.ts      # Problem generation prompt + retry loop
│       │   │   ├── verifier.ts       # 3-Stage Auto-Verification Pipeline
│       │   │   └── coach.ts          # 3-Tier Hint + Post-AC Review
│       │   └── storage/
│       │       ├── data-dir.ts       # DATA_DIR resolution, JSON/JSONL I/O
│       │       └── watcher.ts        # Auto-reload on cloud sync updates
│       └── package.json
│
├── packages/
│   ├── shared/                       # Shared Types, Zod Schemas, Taxonomy Constants
│   │   └── src/
│   │       ├── schemas/              # problem.ts, event.ts, grading.ts, api.ts
│   │       └── taxonomy/             # skills.ts (34 micro-skills), traps.ts (15 traps)
│   │
│   └── curriculum/                   # Curated Problem Bank (Git-versioned)
│       ├── problems/                 # 001_*.json, 002_*.json, ...
│       └── scripts/
│           └── verify-all.ts         # CLI chạy Auto-Verification cho toàn bộ kho curated
│
├── docker/
│   ├── docker-compose.yml            # MySQL 8.0 + PostgreSQL 16 (config qua command flags + resource limits)
│   ├── mysql/
│   │   └── init.sql                  # Tạo runner_admin & runner_student (least privilege)
│   └── postgres/
│       └── init.sql                  # Tạo runner_admin & runner_student roles
│
├── docs/
│   └── ARCHITECTURE.md               # Tài liệu này
├── .env.example                      # Template cấu hình DATA_DIR, MACHINE_ID, GEMINI_API_KEY
├── pnpm-workspace.yaml
└── package.json
```

---

## 4. Curriculum, Skill Taxonomy & Edge-Case Traps

### 4.1. Bản đồ 34 Micro-Skills (SQL 50 Foundation → Advanced SQL)

#### Track 1: Core & LeetCode SQL 50 Foundation (20 Micro-Skills)
| Nhóm | Skill ID | Tên kỹ năng | Trọng tâm & Bẫy điển hình |
| :--- | :--- | :--- | :--- |
| **A. Filtering & NULL** | `select_filter_basics` | Basic Filtering & Boolean Logic | Thứ tự ưu tiên `AND`/`OR`, ngoặc đơn |
| | `null_three_valued_logic` | Three-Valued Logic (`NULL`) | `!=` bỏ sót `NULL`, `IS DISTINCT FROM`, `COALESCE` |
| | `string_pattern_matching` | String Functions & Regex | `LIKE` vs `REGEXP`/`~`, case sensitivity giữa MySQL/PG |
| | `date_range_boundaries` | Date Arithmetic & Boundaries | Biên đóng/mở (`BETWEEN` với timestamp), năm nhuận |
| **B. Joins & Sets** | `inner_left_join_basics` | INNER & LEFT JOIN Semantics | Điều kiện lọc đặt ở `ON` vs `WHERE` (biến LEFT thành INNER) |
| | `anti_join_missing_records` | Anti-Join & Missing Data | `LEFT JOIN ... IS NULL` vs `NOT EXISTS` vs `NOT IN` (bẫy NULL) |
| | `self_join_pairs` | Self-Joins & Pairwise Comparison | Tránh tự ghép cặp với chính mình (`a.id < b.id`), ngày kế tiếp |
| | `join_fanout_dedup` | Join Fan-Out & Pre-Aggregation | Join 1-N rồi N-M gây nhân bản tổng (`SUM`/`COUNT` bị phình) |
| | `cross_join_matrix` | Cross Join & Combination Grid | Tạo lưới đầy đủ `(student x subject)` kể cả cặp count = 0 |
| **C. Aggregation** | `group_by_having` | GROUP BY & HAVING | Khác biệt lọc trước/sau gom nhóm, `ONLY_FULL_GROUP_BY` |
| | `conditional_aggregation` | Conditional Aggregation | `SUM(CASE WHEN ...)` / Postgres `FILTER (WHERE ...)` |
| | `division_by_zero_precision` | Ratio, Precision & Division by Zero | `NULLIF(denom, 0)`, integer division (`1/2 = 0` ở PG vs `0.5` ở MySQL) |
| | `null_in_aggregates` | Aggregates on Empty/NULL Sets | `COUNT(*)` vs `COUNT(col)`, `AVG` bỏ qua `NULL`, bảng rỗng trả `NULL` |
| **D. Subqueries & CTE** | `correlated_subquery` | Correlated Subqueries | So sánh với trung bình/max của từng nhóm |
| | `cte_multi_step` | Multi-Step CTE Pipelines | Chia nhỏ logic nhiều tầng rõ ràng, tái sử dụng bước trung gian |
| | `exists_vs_in_traps` | `EXISTS` / `ANY` / `ALL` vs `IN` | Bẫy `NOT IN (SELECT nullable_col)` trả về 0 dòng |
| | `set_operations` | `UNION`, `INTERSECT`, `EXCEPT` | `UNION` vs `UNION ALL` (mất duplicate), ép kiểu cột |
| **E. Core Window** | `order_limit_offset_ties` | Sorting, `LIMIT/OFFSET` & Ties | `NULLS FIRST/LAST`, xử lý khi không có dòng thứ N (trả `NULL` vs rỗng) |
| | `top_n_per_group` | Top-N per Group | `ROW_NUMBER` vs `RANK` vs `DENSE_RANK` khi hòa điểm (ties) |
| | `running_totals_basic` | Running Totals & Cumulative % | `SUM() OVER (ORDER BY ...)`, bẫy default `RANGE` khi trùng giá trị `ORDER BY` |

#### Track 2: Advanced & Production SQL (14 Micro-Skills)
| Nhóm | Skill ID | Tên kỹ năng | Trọng tâm & Bẫy điển hình |
| :--- | :--- | :--- | :--- |
| **F. Advanced Window** | `window_frames_rows_range` | Window Frames (`ROWS` vs `RANGE`) | Moving average 7 ngày có ngày bị khuyết (rolling time vs rolling N rows) |
| | `lead_lag_sessionization` | `LEAD`/`LAG` & Sessionization | Chia session theo khoảng nghỉ > 30 phút, tính delta trạng thái |
| | `first_last_nth_value` | `FIRST_VALUE` / `LAST_VALUE` | Bẫy default frame `UNBOUNDED PRECEDING TO CURRENT ROW` với `LAST_VALUE` |
| | `percent_rank_median` | Percentiles, Median & `NTILE` | Tính median bằng window/percentile trên cả chẵn/lẻ dòng |
| **G. Classic Hard** | `gaps_and_islands` | Gaps & Islands | Gom chuỗi ngày liên tiếp / trạng thái liên tục bằng `date - ROW_NUMBER()` |
| | `overlapping_intervals` | Overlapping & Merging Intervals | Gộp khoảng thời gian chồng lấn, tính concurrent active users tối đa |
| | `date_spine_fill` | Date Spine & Gap Filling | Sinh chuỗi ngày đầy đủ + `LEFT JOIN` để không mất ngày có doanh thu = 0 |
| | `retention_cohort_funnel` | Retention, Cohort & Funnels | Day-1/Week-1 retention, conversion funnel nhiều bước đúng thứ tự thời gian |
| **H. Recursive CTE** | `recursive_hierarchy` | Tree & Org Chart Traversal | Duyệt cây cấp bậc, tính tổng subtree, path building |
| | `recursive_graph_cycles` | Graph Traversal & Cycle Guard | Ngăn vòng lặp vô hạn trên đồ thị có chu trình |
| | `recursive_series_gen` | Series & Calendar Generation | Sinh dãy số/ngày portable giữa MySQL 8 và PostgreSQL 16 |
| **I. Reshaping & JSON** | `pivoting_unpivoting` | Pivoting & Unpivoting | Xoay cột bằng conditional aggregation, unpivot qua `UNION ALL` / `LATERAL` |
| | `json_querying` | JSON Extraction & Aggregation | `JSON_EXTRACT`/`JSON_TABLE` (MySQL) vs `->`/`->>`/`jsonb_array_elements` (PG) |
| **J. Optimization** | `explain_index_sargability` | `EXPLAIN` & Sargable Queries | Tránh bọc hàm lên cột có index (`YEAR(dt) = 2025` → range scan), composite index order |

### 4.2. Danh mục Edge-Case Traps chuẩn hóa (`TrapTag`)
Mỗi hidden test case sẽ được gắn 1 hoặc nhiều `trap_tag` để Adaptive Engine thống kê chính xác điểm yếu của người học:
1. `empty_table` — Bảng đầu vào rỗng (0 dòng) hoặc lọc ra 0 dòng.
2. `null_comparison` — Dùng `=` / `!=` trực tiếp với cột chứa `NULL`.
3. `null_not_in` — Dùng `NOT IN` với subquery có thể trả về `NULL`.
4. `left_join_where_trap` — Lọc cột của bảng phải trong `WHERE` làm hỏng `LEFT JOIN`.
5. `join_fanout` — Join nhiều-nhiều gây nhân bản dòng trước khi tổng hợp.
6. `zero_count_missing` — Mất các entity có count = 0 do dùng `INNER JOIN` hoặc `COUNT(*)` nhầm.
7. `tie_breaking` — Hòa điểm/giá trị ở ranh giới Top-N (`ROW_NUMBER` vs `DENSE_RANK`, secondary sort).
8. `division_by_zero` — Mẫu số bằng 0 khi tính tỷ lệ.
9. `integer_division` — Chia hai số nguyên bị cắt phần thập phân (đặc biệt trên PostgreSQL).
10. `date_boundary` — Lỗi biên `BETWEEN` với `DATETIME`/`TIMESTAMP` hoặc biên cuối tháng/năm.
11. `duplicate_rows` — Dữ liệu nguồn có dòng trùng hoặc `UNION` làm mất dòng trùng hợp lệ.
12. `window_frame_default` — Quên khai báo frame cho `LAST_VALUE` hoặc dính `RANGE` default khi `ORDER BY` bị trùng.
13. `group_by_strict` — Chọn cột không nằm trong `GROUP BY` (fail dưới `ONLY_FULL_GROUP_BY` / PostgreSQL).
14. `case_sensitivity` — Khác biệt collation case-insensitive (MySQL mặc định) vs case-sensitive (PostgreSQL mặc định).
15. `single_row_or_all_same` — Dữ liệu chỉ có 1 dòng hoặc mọi giá trị đều bằng nhau.

### 4.3. Dialect Parity Reference (MySQL 8 vs PostgreSQL 16)
Tab **Dialect Notes** trong workspace sẽ nêu bật khác biệt cụ thể cho từng bài, xoay quanh các điểm chính:
- **Integer Division:** MySQL `1 / 2 = 0.5000`; PostgreSQL `1 / 2 = 0` (cần `1.0 * a / b` hoặc `::numeric`).
- **String Concat & Aggregation:** MySQL `GROUP_CONCAT(col ORDER BY ... SEPARATOR ',')` vs PG `STRING_AGG(col, ',' ORDER BY ...)`.
- **Date Arithmetic:** MySQL `DATE_ADD(d, INTERVAL 1 DAY)` / `DATEDIFF(d1, d2)` vs PG `d + INTERVAL '1 day'` / `(d1 - d2)`.
- **NULL Ordering:** MySQL `ORDER BY col ASC` xếp `NULL` lên đầu; PostgreSQL xếp `NULL` xuống cuối (`NULLS FIRST` / `NULLS LAST`).
- **Regex & Case Sensitivity:** MySQL `LIKE` mặc định không phân biệt hoa/thường theo collation; PostgreSQL `LIKE` phân biệt hoa/thường (`ILIKE` để không phân biệt).
- **Series & Full Outer Join:** PostgreSQL có `FULL OUTER JOIN` và `GENERATE_SERIES(...)`; MySQL 8 cần mô phỏng bằng `LEFT JOIN UNION RIGHT JOIN` và `WITH RECURSIVE`.

---

## 5. Data Model & Lưu trữ chống xung đột (`DATA_DIR`)

### 5.1. Tổ chức thư mục trên Cloud Sync (Synology Drive / Google Drive Desktop)
Cấu hình qua biến môi trường `DATA_DIR` (khác nhau giữa Mac và PC, trỏ tới thư mục sync). **Tuyệt đối không đặt file binary/SQLite trong `DATA_DIR`.**

```text
$DATA_DIR/
├── problems/
│   └── generated/
│       ├── gen_01JQ8X9A2B3C4D5E6F.json   # Immutable problem JSON (đã qua 3-stage verifier)
│       └── ...
├── history/
│   ├── macbook-pro-2026-12.jsonl         # Append-only log riêng máy Mac theo tháng
│   ├── win-desktop-2026-12.jsonl         # Append-only log riêng máy Windows theo tháng
│   └── ...
├── drafts/
│   ├── macbook-pro/
│   │   └── <problem-id>.<dialect>.sql    # Auto-save code đang viết dở (tách theo máy)
│   └── win-desktop/
│       └── <problem-id>.<dialect>.sql
└── profile/
    └── preferences.json                  # Cấu hình nhẹ (theme, default dialect, daily goal)
```

**Vì sao 0% conflict khi đổi qua lại Mac ↔ Windows PC?**
- Máy Mac **chỉ ghi** vào `history/<mac-machine-id>-YYYY-MM.jsonl` và `drafts/<mac-machine-id>/`.
- Máy PC **chỉ ghi** vào `history/<pc-machine-id>-YYYY-MM.jsonl` và `drafts/<pc-machine-id>/`.
- Bài AI mới tạo có tên file theo ULID duy nhất (`gen_<ULID>.json`), ghi một lần (atomic write via temp file + rename).
- Khi mở app, backend đọc hợp nhất (union) mọi file `history/*.jsonl`, dedupe theo `event_id`, sort theo `ts`, và tái dựng toàn bộ trạng thái trong RAM.

### 5.2. Schema đề bài (`ProblemDefinition` — `*.json`)

```ts
export interface ProblemDefinition {
  id: string; // e.g., "cur_001_customer_no_tx" hoặc "gen_01JQ8X..."
  slug: string; // URL-friendly unique slug
  version: number; // Schema version = 1
  source: "curated" | "ai_generated";
  title: string;
  difficulty: "easy" | "medium" | "hard";
  estimatedMinutes: number;

  // Taxonomy
  primarySkill: SkillId;
  secondarySkills: SkillId[];
  traps: TrapTag[];
  track: "sql50_core" | "advanced";

  // Statement & Learning Content
  statementMd: string;
  constraintsMd?: string;
  dialectNotes: {
    mysql: string;
    postgres: string;
    keyDifferences: string[];
  };
  hints: [string, string, string]; // Tier 1 (Nudge), Tier 2 (Strategy), Tier 3 (Skeleton)

  // Schema Metadata (dùng cho UI Schema Viewer + Monaco Autocomplete)
  schemaMetadata: {
    tables: Array<{
      name: string;
      description?: string;
      columns: Array<{
        name: string;
        type: string; // Logical type: INT, VARCHAR, DECIMAL, DATE, TIMESTAMP, BOOLEAN, JSON
        nullable: boolean;
        isPrimaryKey?: boolean;
        description?: string;
      }>;
    }>;
  };

  // Real Engine DDL
  ddl: {
    mysql: string;
    postgres: string;
  };

  // Test Cases
  testCases: Array<{
    id: string; // e.g., "tc_public_1", "tc_hidden_null_trap"
    name: string;
    visibility: "public" | "hidden";
    trapsTested: TrapTag[];
    description?: string; // Mô tả ngắn về edge-case (chỉ lộ sau khi user fail/submit nếu muốn)
    seedMysql: string;
    seedPostgres: string;
  }>;

  // Grading Rules
  gradingRules: {
    orderSensitive: boolean;
    columnNameSensitive: boolean; // default: true (như LeetCode)
    floatTolerance: number; // default: 1e-5
    allowDml?: boolean; // default: false (chỉ SELECT / WITH ... SELECT)
  };

  // Verification & Reference (dùng cho Auto-Verification + Expected Output + Post-AC Review)
  reference: {
    mysqlSql: string;
    postgresSql: string;
    explanationMd: string;
    buggyQueries: Array<{
      label: string;
      dialect: "mysql" | "postgres" | "both";
      sql: string;
      trapTag: TrapTag;
      mustFailTestIds: string[];
    }>;
  };

  verificationMeta?: {
    verifiedAt: string; // ISO UTC
    mysqlVersion: string;
    postgresVersion: string;
    checksum: string;
  };
}
```

### 5.3. Schema sự kiện học tập (`HistoryEvent` — `history/<machine-id>-<YYYY-MM>.jsonl`)

Mỗi dòng là một JSON object độc lập:

```ts
export type HistoryEvent =
  | {
      eventId: string; // ULID
      type: "submission_evaluated";
      ts: string; // ISO 8601 UTC
      machineId: string;
      sessionId?: string;
      problemId: string;
      dialect: "mysql" | "postgres";
      sql: string;
      verdict: "AC" | "WA" | "TLE" | "RE" | "SE"; // Accepted, Wrong Answer, Time Limit, Runtime Error, Syntax Error
      passedTests: number;
      totalTests: number;
      failedTestIds: string[];
      triggeredTraps: TrapTag[]; // Tập hợp trapsTested từ các test case bị fail
      execTimeMs: number;
      hintsUsedMaxTier: 0 | 1 | 2 | 3;
      durationSec: number; // Thời gian user làm bài trước khi submit
    }
  | {
      eventId: string;
      type: "hint_used";
      ts: string;
      machineId: string;
      problemId: string;
      dialect: "mysql" | "postgres";
      tier: 1 | 2 | 3;
    }
  | {
      eventId: string;
      type: "problem_skipped";
      ts: string;
      machineId: string;
      sessionId?: string;
      problemId: string;
      reason?: string;
    }
  | {
      eventId: string;
      type: "problem_bookmarked";
      ts: string;
      machineId: string;
      problemId: string;
      bookmarked: boolean;
    };
```

---

## 6. SQL Grading Engine & Sandbox Security

### 6.1. Cơ chế cô lập 2-Role & Ephemeral Namespace

Để đảm bảo truy vấn của người dùng (hoặc bài AI mới sinh) **không thể làm hỏng dữ liệu, rò rỉ giữa các test case, hoặc treo DB container**, mỗi engine dùng 2 tài khoản tách biệt:

1. **`runner_admin`** (chỉ Grading Engine sử dụng để chuẩn bị môi trường):
   - Tạo namespace tạm `run_<short_id>`, chạy DDL + Seed SQL, và xóa sạch sau khi chạy (`DROP ... CASCADE`).
2. **`runner_student`** (chỉ chạy câu lệnh SQL của người dùng):
   - Chỉ có quyền **`SELECT`** (và `CREATE TEMPORARY TABLES` nếu cần) trên namespace tạm `run_<short_id>`.
   - Không có quyền `INSERT/UPDATE/DELETE/DROP/ALTER`, không đọc file hệ thống, không đụng database/schema khác.

| Khía cạnh | MySQL 8.0 | PostgreSQL 16 |
| :--- | :--- | :--- |
| **Namespace tạm** | `CREATE DATABASE run_<id>` | `CREATE SCHEMA run_<id>` + `SET search_path TO run_<id>` |
| **Quyền `runner_student`** | `GRANT SELECT, CREATE TEMPORARY TABLES ON \`run\_%\`.*` | `GRANT USAGE ON SCHEMA run_<id>` + `GRANT SELECT ON ALL TABLES IN SCHEMA run_<id>` + `SET TRANSACTION READ ONLY` |
| **SQL Mode / Strictness** | `STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,ERROR_FOR_DIVISION_BY_ZERO,NO_ZERO_DATE` | Strict mặc định của PostgreSQL 16 |
| **Timeout bảo vệ** | `SET SESSION max_execution_time = 3000` + app timer + `KILL QUERY <thread_id>` | `SET LOCAL statement_timeout = '3000ms'`; `SET LOCAL lock_timeout = '1000ms'` |
| **Bảo mật hệ thống** | `secure_file_priv = NULL`, tắt `local_infile` | Không cấp superuser, chặn `pg_read_file` / `COPY PROGRAM` |
| **Dọn dẹp (Cleanup)** | `finally { DROP DATABASE IF EXISTS run_<id> }` + startup sweeper dọn `run_%` mồ côi | `finally { DROP SCHEMA IF EXISTS run_<id> CASCADE }` + startup sweeper dọn `run_%` mồ côi |

### 6.2. Luồng chấm bài (Sequence Flow)

```mermaid
sequenceDiagram
    participant UI as Workspace UI
    participant API as Fastify Grading API
    participant Guard as SQL Guardrail
    participant Pool as Sandbox Runner (MySQL / PG)
    participant Diff as Normalizer & Cell Diff
    participant Store as History JSONL

    UI->>API: POST /api/submit (problemId, dialect, sql)
    API->>Guard: Validate single SELECT/WITH (no multi-stmt injection)
    loop For each TestCase (public + hidden, concurrency <= 3)
        API->>Pool: [runner_admin] CREATE namespace + DDL + Seed
        API->>Pool: [runner_student] Run Reference SQL (hoặc lấy từ in-memory cache)
        API->>Pool: [runner_student] Run User SQL (timeout 3s, row cap 5000)
        API->>Pool: [runner_admin] DROP namespace (always in finally)
        API->>Diff: Normalize types/dates/floats & Compare
    end
    Diff-->>API: Verdict (AC/WA/TLE/RE/SE) + Cell Diff + Triggered Traps
    API->>Store: Append submission_evaluated to history/<machine>-<YYYY-MM>.jsonl
    API->>API: Incremental update in-memory Adaptive & SRS State
    API-->>UI: GradingResponse (verdict, testResults, cellDiff, updatedMastery)
```

> **Tối ưu hiệu năng:** Expected output của `reference` query cho từng `(problemId, dialect, testCaseId)` được cache trong RAM (LRU cache) sau lần tính đầu tiên — giúp các lần Run/Submit tiếp theo nhanh gần gấp đôi (chỉ chạy user query).

### 6.3. Result Normalization & Cell-Level Diff Algorithm

Một trong những nguồn bug phổ biến nhất khi build SQL judge bằng Node.js là sai lệch ép kiểu driver (`mysql2` / `pg`). Hệ thống giải quyết triệt để từ tầng driver:

1. **Driver Raw Serialization (Chống lệch Timezone):**
   - `mysql2`: bật `dateStrings: true` và `decimalNumbers: false` (trả `DATE`/`DATETIME`/`DECIMAL` dạng chuỗi thô chuẩn xác từ MySQL).
   - `pg`: đăng ký custom type parsers cho OID `1082` (`DATE`), `1114` (`TIMESTAMP`), `1184` (`TIMESTAMPTZ`), `1700` (`NUMERIC`) trả chuỗi thô thay vì chuyển sang `JS Date` (tránh lệch múi giờ local).
2. **Canonical Value Normalization (`normalizeCell`):**
   - `null` / `undefined` → `{ kind: "null", raw: null }` (tuyệt đối **không** bằng chuỗi rỗng `""`).
   - Boolean: chuẩn hóa `true`/`false` (và map `0`/`1` chỉ khi cross-check MySQL `TINYINT(1)` với PG `BOOLEAN`).
   - Numeric (`INT`, `BIGINT`, `DECIMAL`, `FLOAT`): parse số chuẩn; nếu cả expected và actual đều numeric → so sánh với `|a - b| <= floatTolerance` (mặc định `1e-5`), đồng thời bỏ qua khác biệt trailing zeros khi là kiểu số (`10.50` == `10.5` trừ khi đề yêu cầu format chuỗi).
   - Date / Timestamp: chuẩn hóa về `YYYY-MM-DD` hoặc `YYYY-MM-DD HH:mm:ss`.
   - String: so sánh exact (có giữ nguyên khoảng trắng).
3. **Header & Row Comparison:**
   - Kiểm tra tên cột (case-sensitive hoặc báo rõ `column_mismatch` nếu chỉ lệch chữ hoa/thường hoặc alias).
   - Nếu `orderSensitive === true`: so sánh tuần tự hàng `i` với hàng `i`.
   - Nếu `orderSensitive === false`: sort canonical tuple của cả `expectedRows` và `actualRows` rồi so sánh theo multiset (bảo toàn số lần xuất hiện của duplicate rows!).
4. **Cell-Level Diff Payload (cho UI tô đỏ/xanh):**
   - Mỗi hàng trong diff kết quả mang trạng thái: `matched` | `modified` (khớp vị trí/key gần nhất nhưng sai một số ô) | `missing` (thiếu dòng so với expected) | `extra` (thừa dòng).
   - Với hàng `modified`, trả về từng ô `{ expected, actual, status: "match" | "mismatch" }` để UI tô nền xanh/đỏ trực quan từng cell (giới hạn 200 dòng đầu gửi về UI để giữ mượt trình duyệt).
   - **Ẩn dữ liệu nhạy cảm của hidden test vừa đủ học:** Với hidden test bị fail, hệ thống hiển thị tên test case, `trapsTested` (ví dụ: *"Trap: NULL in NOT IN subquery"*), và hiển thị input/diff tối giản nếu bảng nhỏ (≤ 20 dòng) — giống LeetCode hiện tại khi fail hidden test, giúp người học debug thực chất thay vì đoán mù.

---

## 7. Adaptive Engine & Spaced Repetition

Toàn bộ chỉ số được **recompute thuần túy (pure function)** từ danh sách `HistoryEvent[]`, giúp state luôn nhất quán 100% giữa Mac và PC.

### 7.1. Mastery Score cho từng Micro-Skill (0 – 100)

Với mỗi `submission_evaluated` thuộc một skill (primary trọng số `1.0`, secondary trọng số `0.4`):
1. **Quality Score của lần giải bài ($Q \in [0, 1]$):**
   - Nếu `verdict !== "AC"`: không cộng mastery; nếu thất bại lặp lại nhiều lần ở cùng bài, hạ nhẹ EWMA hiện tại.
   - Nếu `verdict === "AC"`:
     - Base = `1.0`
     - Trừ penalty theo số lần WA trước đó trong cùng phiên: `-0.08 * min(priorWaCount, 4)`
     - Trừ penalty theo mức Hint đã dùng: Tier 0 = `0`, Tier 1 = `-0.10`, Tier 2 = `-0.25`, Tier 3 = `-0.45`
     - Điểm sàn cho một lần AC = `0.30`
2. **Cập nhật Mastery (EWMA + Breadth Factor):**
   - Kết hợp điểm chất lượng các bài đã giải với **độ phủ số bài khác nhau** trong skill (giải 1 bài duy nhất không thể đạt Mastery 100% — cần tối thiểu 3 bài khác nhau hoặc pass cả 2 dialect để đạt ngưỡng Mastered ≥ 85%).
3. **Forgetting Decay (Suy giảm theo thời gian):**
   - Nếu quá 14 ngày không luyện skill đó, Mastery hiển thị giảm nhẹ dần (tối đa -20 điểm) để báo hiệu cần ôn trên Heatmap.

### 7.2. Trap Profiler (Bản đồ bẫy hay dính)
- Với mỗi `TrapTag`, tính trên cửa sổ gần nhất (30 ngày hoặc 20 lần gặp gần nhất):
  - `exposures`: số lần làm bài có hidden test chứa trap đó.
  - `hits`: số lần bị fail ở test case gắn `trapTag` đó.
  - `trapFailRate = hits / exposures`.
- Dashboard xếp hạng **Top 5 Traps hay dính nhất** kèm ví dụ lỗi gần nhất và nút **Drill This Trap**.

### 7.3. Spaced Repetition (Modified SM-2)
Áp dụng ở cấp độ từng **Problem**:
- Chuyển đổi kết quả giải bài thành thang chất lượng SM-2 (`q` từ 0 đến 5):
  - `q = 5`: AC ở lần thử đầu, không dùng hint.
  - `q = 4`: AC sau 1–2 lần sửa, không dùng hint (hoặc chỉ hint Tier 1).
  - `q = 3`: AC sau nhiều lần sửa hoặc dùng hint Tier 2–3.
  - `q = 1`: Skip hoặc bỏ dở sau nhiều lần WA.
- Lịch ôn tập:
  - Lần 1 (`q >= 3`): `interval = 1 ngày`
  - Lần 2 (`q >= 3`): `interval = 6 ngày`
  - Lần n (`q >= 3`): `interval = round(prevInterval * easeFactor)`
  - `q < 3`: reset `interval = 1 ngày`
- **Cross-Dialect Twist:** Khi một bài đến hạn ôn (`due`), nếu lần trước user giải bằng MySQL, hệ thống gợi ý mặc định mở bằng **PostgreSQL** (và ngược lại) để rèn phản xạ đa dialect.

### 7.4. Adaptive Session Builder ("Start Adaptive Session")
Khi user bấm **Start Adaptive Session** (mặc định 4 bài, ~45 phút), hỗ trợ 4 chế độ:
- **Balanced (Mặc định):**
  - **2 bài (50%) — Weakness & Trap Drill:** Chọn bài thuộc micro-skill có Mastery thấp nhất hoặc chứa `TrapTag` trong Top Traps chưa pass.
  - **1 bài (25%) — Spaced Review:** Chọn bài đến hạn ôn (`nextReviewAt <= now`) ưu tiên bài có `easeFactor` thấp nhất.
  - **1 bài (25%) — Roadmap Frontier:** Chọn bài ở micro-skill tiếp theo trong lộ trình SQL 50 → Advanced (khi prerequisite đã đạt Mastery ≥ 65%).
- **Weakness Drill:** 100% nhắm vào Top Traps & Weakest Skills.
- **Spaced Review:** Ôn tập các bài đến hạn.
- **Topic / Track Focus:** Lọc theo 1 nhóm kỹ năng cụ thể (ví dụ: chỉ luyện *Window Frames & Gaps/Islands*).

Nếu thuật toán không tìm đủ bài chưa giải trong kho curated cho skill/trap mục tiêu → UI hiển thị thẻ **"Generate Targeted Problem with AI"** đã điền sẵn `targetSkill` và `targetTraps`.

---

## 8. AI Engine & Auto-Verification Pipeline

### 8.1. Pluggable Provider Layer

```ts
export interface AIProvider {
  readonly name: string; // "gemini" | "openai" | "anthropic" | "ollama"
  generateJson<T>(params: {
    systemPrompt: string;
    userPrompt: string;
    schema: ZodSchema<T>;
    temperature?: number;
  }): Promise<T>;

  generateText(params: {
    systemPrompt: string;
    messages: Array<{ role: "user" | "assistant"; content: string }>;
    temperature?: number;
  }): Promise<string>;
}
```

- **Mặc định:** `GeminiProvider` sử dụng `@google/genai` (model cấu hình qua `AI_MODEL`, mặc định `gemini-3.5-flash-lite` trên Free Tier, có structured JSON output và exponential backoff khi gặp HTTP 429).
- **Mở rộng sau này:** Chỉ cần thêm class implement `AIProvider` (OpenAI, Anthropic, hoặc Ollama chạy local) và đổi `AI_PROVIDER` trong `.env`.

### 8.2. Auto-Verification Pipeline (3-Stage Quality Gate)

Áp dụng cho **cả bài AI sinh on-demand trong app** lẫn **CLI verify toàn bộ kho bài curated** (`pnpm verify:curriculum`). Một bài toán **chỉ được chấp nhận** khi vượt qua đủ 3 cổng kiểm chứng trên engine thật:

```mermaid
flowchart LR
    Gen["AI Generator\n(Target Skill + Traps)"] --> S1["Stage 1: Schema & DDL/Seed\nZod valid + Chạy sạch\nMySQL 8 & PG 16"]
    S1 -->|"Pass"| S2["Stage 2: Cross-Dialect Parity\nOutput(ref_mysql) == Output(ref_postgres)\ntrên 100% test cases"]
    S2 -->|"Pass"| S3["Stage 3: Mutation / Trap Check\nMỗi buggy_query PHẢI FAIL\nđúng hidden test case mục tiêu"]
    S3 -->|"Pass"| Save["Lưu vào DATA_DIR\nproblems/generated/gen_<ULID>.json"]

    S1 -->|"Fail + Error Log"| Retry{"Retry <= 3?"}
    S2 -->|"Diff Mismatch"| Retry
    S3 -->|"Buggy Query Passed"| Retry
    Retry -->|"Yes"| Gen
    Retry -->|"No"| Reject["Báo lỗi & không lưu bài rác"]
```

Chi tiết 3 cổng kiểm chứng:
1. **Stage 1 — Schema, DDL & Seed Integrity:**
   - Validate JSON theo `ProblemDefinition` Zod schema.
   - Chạy `ddl.mysql` + `seedMysql` trên MySQL 8 thật và `ddl.postgres` + `seedPostgres` trên PostgreSQL 16 thật cho **mọi test case** (tối thiểu 2 public + 4 hidden test cases). Không có bất kỳ lỗi syntax/constraint nào.
2. **Stage 2 — Cross-Dialect Reference Parity:**
   - Chạy `reference.mysqlSql` trên MySQL 8 và `reference.postgresSql` trên PostgreSQL 16 trên **tất cả test cases**.
   - Dùng chính `Normalizer & Diff Engine` của hệ thống xác nhận kết quả hai engine **trùng khớp 100%** (tên cột, số hàng, giá trị sau normalize).
   - Kiểm tra sanity: ít nhất 1 public test case có kết quả không rỗng; kiểm tra có ít nhất 1 hidden test case dạng biên (empty / NULL / duplicate / tie).
3. **Stage 3 — Mutation / Trap Strength Verification:**
   - AI bắt buộc sinh kèm ít nhất 2 `buggyQueries` đại diện cho các lỗi phổ biến (ví dụ: dùng `INNER JOIN` thay vì `LEFT JOIN`, quên `COALESCE`, dùng `ROW_NUMBER` thay vì `DENSE_RANK`, dùng `NOT IN` dính `NULL`).
   - Hệ thống chạy từng `buggyQuery` trên engine thật:
     - Phải thực thi hợp lệ (không sai cú pháp SQL vớ vẩn, trừ khi trap là `group_by_strict` hoặc `division_by_zero`).
     - **Bắt buộc FAIL** ít nhất các `mustFailTestIds` trong tập hidden tests.
     - Nếu `buggyQuery` vẫn PASS hết hidden tests → chứng tỏ hidden tests chưa đủ gắt → tự động gửi feedback lại cho AI bổ sung test case và chạy lại pipeline (tối đa 3 vòng).

### 8.3. AI Coach (Gợi ý nhiều nấc & Post-AC Review)
- **Context truyền vào Coach:** Đề bài, Schema, Dialect đang chọn, SQL hiện tại của user, Verdict & danh sách `triggeredTraps` (không dump thẳng lời giải reference trừ khi user chọn xem Solution).
- **3 nấc gợi ý (Progressive Disclosure):**
  - **Tier 1 (Conceptual Nudge):** Chỉ ra lỗ hổng tư duy hoặc đặt câu hỏi về edge-case đang bỏ sót (ví dụ: *"Điều gì xảy ra nếu bảng `Orders` có `customer_id` là `NULL` khi bạn dùng `NOT IN`?"*).
  - **Tier 2 (Structural Strategy):** Gợi ý hướng tách CTE / loại JOIN / window frame phù hợp cho dialect đang chọn.
  - **Tier 3 (SQL Skeleton / Debug Fix):** Chỉ ra chính xác đoạn nào trong query của user gây sai và đưa khung SQL có chỗ trống để user tự hoàn thiện.
- **Post-AC Review:** Chỉ mở sau khi user đạt `AC` — phân tích độ sạch của query, chỉ ra sự khác biệt nếu port sang dialect còn lại (MySQL ↔ Postgres) và gợi ý tối ưu index/sargability.

---

## 9. UI/UX Architecture (LeetCode-Inspired)

### 9.1. Màn hình Problem Workspace (`/problems/[slug]`)
Thiết kế Dark Mode làm mặc định (có hỗ trợ Light Mode), mật độ thông tin gọn gàng chuẩn LeetCode:

```text
+---------------------------------------------------------------------------------------------------+
| [< Dashboard]  #04 Top Customers Without Fan-Out [Medium]   (Session 2/4)  [MySQL 8 v] [Run] [Submit] |
+---------------------------------------------+-----------------------------------------------------+
| [Description] [Schema] [Dialect] [Coach] [Sub] |  Monaco SQL Editor (MySQL 8 / PostgreSQL 16)     |
|                                             |  - Schema-aware autocomplete (tables, columns, fns) |
|  Đề bài chi tiết (Markdown)                 |  - Format SQL (Shift+Alt+F), Reset, Auto-save draft |
|  - Example Input / Output tables            |  - Shortcuts: Ctrl+Enter (Run), Ctrl+Shift+Enter    |
|  - Constraints & Edge-Case checklist        |                                                     |
|  - Tags: [join_fanout_dedup] [Medium]       +-----------------------------------------------------+
|                                             |  [Testcase]  [Test Result]  [Explain (Phase 4)]     |
|  (Resizable horizontal divider)             |  Verdict: Wrong Answer (4/6 passed) · 18ms          |
|                                             |  [Case 1 ✓] [Case 2 ✓] [Hidden: Fan-Out ✗]          |
|                                             |  Trap Detected: Join Fan-Out                        |
|                                             |  +------------------------------------------------+ |
|                                             |  | Expected vs Actual (Cell-by-Cell Diff Table)   | |
|                                             |  | user_id | total_spent                          | |
|                                             |  | 101     | 250.00  (Actual: 500.00 ❌ đỏ)       | |
|                                             |  | 102     | 0.00    (Missing Row ❌ đỏ)          | |
|                                             |  +------------------------------------------------+ |
+---------------------------------------------+-----------------------------------------------------+
```

**Điểm nổi bật về UX:**
- **Monaco Schema-Aware Autocomplete:** Đăng ký custom `CompletionItemProvider` đọc trực tiếp `problem.schemaMetadata` — gõ `u.` sẽ gợi ý cột của bảng alias `u`, gõ tên bảng gợi ý tên cột + kiểu dữ liệu, kèm snippet hàm đặc thù của dialect đang bật (`DATE_ADD` ở MySQL vs `INTERVAL` ở Postgres).
- **Dual-Dialect Status Badges:** Mỗi bài hiển thị 2 dấu tích nhỏ `[M ✓]` và `[P ✓]` để khuyến khích chinh phục cả MySQL 8 và PostgreSQL 16.
- **Cell-by-Cell Diff Table:** Tô nền xanh nhạt cho ô đúng, đỏ nhạt với giá trị `Expected` vs `Actual` đặt cạnh nhau cho ô sai, gắn nhãn rõ `NULL` (italic badge) phân biệt hoàn toàn với `""` (empty string badge).

### 9.2. Màn hình Dashboard (`/`) & Roadmap (`/roadmap`)
- **Top Banner:** Nút CTA nổi bật **"Start Adaptive Session"** (kèm selector chọn Mode: Balanced / Weakness Drill / Spaced Review / Topic Focus) + 4 thẻ KPI: Solved (MySQL / PG), Active Streak, Due Reviews hôm nay, Overall Readiness %.
- **Skill Heatmap:** Lưới 34 micro-skills chia 2 khu vực (**Core SQL 50** và **Advanced SQL**), mỗi ô đổi màu theo Mastery Score (xám = chưa học, đỏ/cam = yếu < 50%, vàng = đang lên 50–79%, xanh = vững ≥ 80%, viền chấm = lâu chưa ôn). Click vào bất kỳ skill nào để mở danh sách bài hoặc drill ngay.
- **Top Traps Radar:** Danh sách 5 bẫy hay dính nhất kèm tỷ lệ fail và nút **"Drill Trap"**.
- **Sync & Engine Status Indicator (Footer/Header):** Hiển thị chấm xanh/đỏ trạng thái kết nối `MySQL 8`, `PostgreSQL 16`, đường dẫn `DATA_DIR`, số lượng event đã load và nút `Reload Sync` thủ công (bên cạnh auto-watcher).

---

## 10. API Specification

Backend Fastify chạy mặc định tại `http://localhost:4000` (CORS mở cho `http://localhost:3000`):

| Method | Endpoint | Chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Trạng thái MySQL 8, PostgreSQL 16, `DATA_DIR`, AI provider availability |
| `GET` | `/api/problems` | Danh sách bài (filter: `track`, `skill`, `trap`, `difficulty`, `status`, `source`, `q`) kèm trạng thái AC từng dialect |
| `GET` | `/api/problems/:slug` | Chi tiết bài toán (ẩn SQL reference & raw hidden seed nếu chưa AC hoặc chỉ trả public test cases) |
| `GET` | `/api/problems/:slug/solution` | Lấy lời giải reference MySQL + PG + giải thích (ghi nhận đã xem hoặc mở sau AC) |
| `POST` | `/api/grade/run` | Chạy user SQL trên public test cases (hoặc custom seed), **không** ghi lịch sử submission |
| `POST` | `/api/grade/submit` | Chạy user SQL trên toàn bộ public + hidden test cases, ghi `submission_evaluated` vào `.jsonl`, trả cell diff & updated mastery |
| `GET` | `/api/dashboard` | Trả về KPIs, 34-skill Mastery Heatmap, Top Traps, Due Reviews, Recent Submissions |
| `POST` | `/api/sessions/adaptive` | Sinh danh sách bài cho 1 Adaptive Session theo `mode` và `count` |
| `POST` | `/api/problems/generate` | Kích hoạt AI sinh bài theo `{ skillId, traps, difficulty }` + chạy 3-Stage Auto-Verification (SSE stream tiến trình từng stage) |
| `POST` | `/api/coach/hint` | Lấy gợi ý Tier 1 / 2 / 3 (ghi sự kiện `hint_used`) |
| `POST` | `/api/coach/review` | Post-AC code review & so sánh cross-dialect |
| `GET/PUT` | `/api/drafts/:problemId/:dialect` | Đọc / lưu nháp SQL code trên máy hiện tại |
| `POST` | `/api/sync/reload` | Ép đọc lại `DATA_DIR` và recompute state (cũng tự chạy qua file watcher) |

---

## 11. Vận hành Local & Đồng bộ Mac ↔ Windows PC

### 11.1. Docker Compose (`docker/docker-compose.yml`)
- **MySQL 8.0 (`mysql:8.0`)**: port `13306:3306` (tránh đụng port 3306 local nếu máy đã cài MySQL), RAM limit `768m`, truyền toàn bộ tham số qua `command:` (tránh lỗi world-writable `my.cnf` trên Windows Docker Desktop) và mount `init.sql`.
- **PostgreSQL 16 (`postgres:16-alpine`)**: port `15432:5432`, RAM limit `512m`, mount `init.sql`.
- Không cần persistent volume lâu dài cho dữ liệu chấm bài (mọi test case đều ephemeral; thậm chí dùng `tmpfs` cho data dir của container nếu muốn tốc độ chấm bài cực nhanh!).

### 11.2. Cấu hình môi trường (`.env`) trên từng máy
File `.env` được `.gitignore`, mỗi máy cấu hình 1 lần từ `.env.example`:

```dotenv
# Định danh máy để tách file .jsonl chống xung đột sync
MACHINE_ID=macbook-pro   # Trên Windows đặt là: win-desktop

# Thư mục đồng bộ qua Synology Drive / Google Drive Desktop
DATA_DIR=/Users/yourname/SynologyDrive/sql-training-ground-data
# Trên Windows: DATA_DIR=D:\SynologyDrive\sql-training-ground-data

# Sandbox Database Connections (Docker Compose local)
MYSQL_HOST=127.0.0.1
MYSQL_PORT=13306
PG_HOST=127.0.0.1
PG_PORT=15432

# AI Provider (Optional - mặc định Gemini Free Tier)
AI_PROVIDER=gemini
AI_MODEL=gemini-3.5-flash-lite
GEMINI_API_KEY=your_api_key_here
```

### 11.3. Quy trình làm việc hằng ngày giữa 2 máy
1. `git pull` (nếu có cập nhật code app hoặc bài curated mới).
2. `pnpm db:up` (khởi động MySQL 8 + PostgreSQL 16 container — tốn ~3 giây).
3. `pnpm dev` (khởi chạy đồng thời Next.js + Fastify API).
4. Làm bài bình thường — mọi lịch sử và bài AI mới sinh tự động lưu vào `DATA_DIR` và Synology Drive tự đồng bộ sang máy kia trong vài giây.

---

## 12. Lộ trình triển khai (Phased Roadmap & MVP Scope)

### Phase 1: MVP Core — Chạy End-to-End Thật trên MySQL 8 & PostgreSQL 16
**Mục tiêu:** Mở app, chọn bài, code SQL trên Monaco Editor có autocomplete, chuyển đổi MySQL 8 ↔ PostgreSQL 16, bấm Run/Submit chấm thật trên Docker engine với Cell Diff đỏ/xanh và lưu lịch sử vào `DATA_DIR`.

**Deliverables cụ thể của Phase 1:**
1. **Monorepo & Infrastructure:**
   - Khởi tạo `pnpm` workspace (`apps/web`, `apps/api`, `packages/shared`, `packages/curriculum`).
   - Viết `docker/docker-compose.yml` + `init.sql` (2 roles `runner_admin` / `runner_student`) cho MySQL 8.0 & PostgreSQL 16.
   - Thiết lập scripts root: `pnpm db:up`, `pnpm db:down`, `pnpm dev`, `pnpm verify:curriculum`, `pnpm test`.
2. **Shared Schemas & Core Grading Engine (`packages/shared` + `apps/api`):**
   - Định nghĩa toàn bộ 34 Micro-Skills, 15 TrapTags, `ProblemDefinition` & `HistoryEvent` Zod schemas.
   - Xây dựng `mysql-runner.ts` và `pg-runner.ts` (ephemeral DB/schema, read-only student role, 3s timeout, cleanup sweeper).
   - Xây dựng `normalizer.ts` và `diff.ts` (xử lý NULL vs `""`, float tolerance, raw date strings, multiset vs ordered compare, cell-level diff) kèm bộ **unit tests đầy đủ**.
   - Xây dựng `data-dir.ts` (đọc curated + `DATA_DIR`, append `.jsonl` theo `MACHINE_ID`, auto-save draft).
3. **Curated Seed Pack #1 (12 bài chuẩn gắt, đa dạng cấp độ) + Verification CLI:**
   - Bao phủ các trap kinh điển: NULL 3-valued logic, `NOT IN` NULL trap, `LEFT JOIN` WHERE trap, Join Fan-out, Division by Zero + Integer Division, Date Boundaries, Top-N Ties (`DENSE_RANK`), Running Total `ROWS` vs `RANGE`, Gaps & Islands, Recursive Org Chart.
   - Viết CLI `pnpm verify:curriculum` chạy đủ **3-Stage Auto-Verification** trên MySQL 8 & PG 16 thật để đảm bảo 100% bài seed không có lỗi.
4. **Frontend LeetCode Workspace & Basic Dashboard (`apps/web`):**
   - Hỗ trợ **Dark Mode mặc định + Light Mode toggle** (đồng bộ với theme Monaco Editor `vs-dark`/`vs`, lưu preference ở `localStorage`).
   - Màn hình Workspace Split-pane hoàn chỉnh: Description / Schema / Dialect Notes / Submissions / Solution bên trái; Monaco SQL Editor (schema autocomplete + dialect switcher + shortcuts) bên phải trên; Testcase & Cell-level Diff Result bên phải dưới.
   - Màn hình Problem Bank (filter theo track, skill, difficulty, trạng thái MySQL/PG) và Dashboard cơ bản hiển thị tiến độ từ `.jsonl`.

### Phase 2: Adaptive Engine, Spaced Repetition & Full Analytics Dashboard
- Hoàn thiện bộ recompute Mastery Score (EWMA + Breadth + Decay), Trap Profiler (Top Traps Radar), và Modified SM-2 Scheduler.
- Xây dựng **Adaptive Session Builder** (4 chế độ: Balanced, Weakness Drill, Spaced Review, Topic Focus) + thanh điều hướng Session trong Workspace.
- Hoàn thiện UI **Skill Heatmap 34 ô**, **Roadmap Tree** (SQL 50 → Advanced), **Top Traps Widget**, và `chokidar` auto-reload khi `DATA_DIR` đồng bộ.
- Mở rộng kho Curated lên **35–50 bài** phủ kín 34 micro-skills.

### Phase 3: Pluggable AI Engine, On-Demand Problem Generator & AI Coach
- Triển khai `AIProvider` interface + `GeminiProvider` (Free tier + rate-limit handling).
- Đưa **3-Stage Auto-Verification Pipeline** vào luồng sinh bài on-demand trong app với tiến trình streaming (SSE) cho người dùng theo dõi từng bước kiểm chứng.
- Xây dựng tab **AI Coach** (gợi ý 3 nấc progressive disclosure + Post-AC cross-dialect review).

### Phase 4: Query Optimization (`EXPLAIN`) & Polish
- Thêm chế độ **`EXPLAIN` / `EXPLAIN ANALYZE`** visualizer (MySQL JSON plan & Postgres JSON plan) cho nhóm bài Query Optimization & Sargability.
- Hỗ trợ Custom Test Cases ngay trong tab Testcase, Dual-Dialect Challenge Mode, và keyboard shortcuts nâng cao.

---

## Quyết định đã chốt cho Phase 1

1. **Package manager & Runtime:** `pnpm` workspaces + Node.js 22.
2. **UI Styling:** Hỗ trợ cả **Dark Mode (mặc định)** và **Light Mode toggle** ngay từ Phase 1 (đồng bộ Monaco Editor theme).
3. **Phạm vi Seed Pack Phase 1:** **12 bài curated chuẩn gắt** trải đều từ SQL 50 traps tới Advanced (Window Frame, Gaps & Islands, Lead/Lag Sessionization, Recursive CTE), kiểm chứng thật qua CLI `pnpm verify:curriculum` trên MySQL 8 & PostgreSQL 16.
