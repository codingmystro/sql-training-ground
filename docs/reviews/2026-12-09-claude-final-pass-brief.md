# Brief — Final pass before feature freeze

Author: Claude (chat, cloud). Implementer: Claude Code, running locally on Alex's machine.
Base: `main` @ `7107136` (after PR #11). Commit this file in the PR as
`docs/reviews/2026-12-09-claude-final-pass-brief.md`.

> This brief comes from **reading** the repo only. I had no Docker and did not run `pnpm test`.
> Every number below is a count from the JSON files or a grep, so re-check each one on the real engines.

**Goal:** grading is correct, and no public page gives away the solution. This app is for
self-study. A loose test or a spoiled statement quietly breaks the exact thing it is meant to teach.

---

## 0. Ground rules

1. Read `AGENTS.md` first. It is the single source of rules, and this brief does not override it.
2. Branch: `claude/final-pass`. **Never push to `main`.** Open **one** PR, with one commit per
   section (A–F) so it stays reviewable.
3. Work in a **separate git worktree**:
   `git worktree add ../stg-final-pass -b claude/final-pass origin/main`.
   The updater refuses to run if Alex's main working tree has uncommitted files. Remove the
   worktree when you are done.
4. Cross-review: a Claude-authored PR is **reviewed by Antigravity**. Alex merges.
5. Do not bump versions or edit `CHANGELOG.md`. Do not touch `.env`, `$DATA_DIR`, `srs.ts`,
   `diff.ts` or `guardrail.ts`.
6. For every curriculum problem you edit, find out whether the problem's `version` field must be
   bumped. Look at where `version` is used and how the engine-generated Example 1/2 cache is
   keyed. If you are unsure, say so under **Risks** in the PR. Do not guess.

---

## A. Add a second buggy query to 15 older problems (highest priority)

**Why:** a buggy query is how we test *the tests*. We write a plausible wrong answer and prove
that a test case rejects it. Problems 041–069 all have at least 2 buggy queries. The 15 problems
below have only 1, so only one kind of mistake has ever been proven to be caught.

**Rules:** each new buggy query must
- be a mistake learners really make, written in valid SQL;
- **fail at least one test** (`mustFailTestIds`) on the real engines. If no current test catches
  it, **add a hidden test** that does;
- use an existing `trapTag` from `packages/shared/src/taxonomy/`. Do not add new taxonomy.

The table gives suggestions. You may pick a better buggy query, but explain the swap in the PR.

| # | Existing buggy | Suggested 2nd buggy | Test needed |
|---|---|---|---|
| 013 | missing parentheses around OR | misreads "both" as "either": `is_recyclable='Y' OR is_low_fat='Y'` | in-stock product with only one `Y` flag, tier ≠ 1 → excluded |
| 015 | filter placed in WHERE | moves `promo_year = 2025` into ON but **forgets** `is_active = 1` | `tc_hidden_inactive_and_prior` exists; confirm it catches this |
| 016 | LAG ignores calendar gaps | `LAG(...) OVER (ORDER BY weather_id)`: orders by id, not by date | ids **not** in date order |
| 017 | COUNT(*) without DISTINCT | `HAVING COUNT(DISTINCT student_id) > 5` | class with **exactly 5** active students → included |
| 018 | CASE without ELSE 0 | `COUNT(CASE WHEN state='approved' THEN 1 ELSE 0 END)`: COUNT also counts the zeros | group containing non-approved rows |
| 021 | UNION instead of UNION ALL | no name tie-break (only `ORDER BY COUNT(*) DESC`) | `tc_hidden_lex_tie` exists; confirm the data forces a wrong result |
| 023 | UNION instead of UNION ALL | JOIN inflows to outflows on `account_id`, then `SUM(in) - SUM(out)` (fan-out, `join_fanout`) | account with ≥ 2 inflows **and** ≥ 2 outflows |
| 024 | default RANGE frame | `cum_weight < 1000` (strict) | running total of **exactly 1000** → that person still boards |
| 025 | LAST_VALUE without full frame | `MIN(amount)` / `MAX(amount)` used as first / latest | amounts **not** increasing over time |
| 027 | LAG instead of running MAX | merge condition `s2 < e1` (strict) | `tc_public_touching` exists; confirm |
| 030 | unguarded recursive CTE | cycle guard present, but returns `DISTINCT svc, hops` with no MIN | `tc_public_shortcut` exists; confirm |
| 032 | CASE without ELSE 0 | `MAX(CASE ...)` instead of `SUM` | `tc_public_multi_entries` exists; confirm |
| 034 | date-only BETWEEN drops Mar 31 afternoon | `amount > 500.00` (strict) | order of **exactly 500.00** → included |
| 035 | ignores timestamp order | rates computed with integer division, no cast (`dialect: postgres`) | data with non-integer rates |
| 038 | missing DISTINCT | self-join: author viewed **any** article, not necessarily their own | author who only views others' articles → excluded |

Every new test must give **the same result on MySQL and PostgreSQL**. Avoid data where case
matters, because MySQL's `_ai_ci` collation ignores case and PG does not.

---

## B. Statements and constraints must not reveal the solution

**Rule (from the 041–069 spec, now applied to all 69 problems):** `statementMd` and `constraintsMd`
are public, including in blind mock tests. They state **what the result must contain**. They do
not name the functions or clauses that solve the problem, do not explain how the trap works, and
contain no "Trap:" or "Tip:" blocks. The *why* and *how* belong in Hint 2 and `explanationMd`.

Confirmed violations (read by hand):
- **023** `statementMd`: `**Trap:** ... Using UNION instead of UNION ALL ...` gives away the
  answer. Rewrite it as a result requirement, e.g. "two identical transactions still count as two".
- **034** `statementMd`: `**Optimization Tip:** Avoid wrapping created_at...` gives away the answer.
  Keep "the query must be sargable", which is the task itself; drop the how-to.
- **021, 027, 030** `statementMd`: "Trap" blocks that describe the mechanism (UNION ALL, LAG,
  recursive CTE guard).

To check (rough grep, may include false positives): `constraintsMd` of 004, 005, 010, 014, 015,
019, 022, 024, 025, 026, 029, 031, 033, 036, 040, 056, 069.

The test to apply: "customers with no orders must still appear" is a **requirement**, so keep it.
"Use LEFT JOIN and put the filter in ON" is a **solution**, so remove it. Review all 69 problems,
not only the ones listed.

---

## C. Hint 1 must actually be a nudge

**Rule (matches the `Hint 1 · Nudge` label in the UI):**
- Hint 1 · Nudge: **one guiding question**. No code, no SQL function or clause names, no
  explanation of the mechanism.
- Hint 2 · Approach: names the likely mistake and the technique to use (function names allowed),
  but no query.
- Hint 3 · Near-Answer: SQL skeleton.

**Current state:** a rough filter (contains a backtick, has more than one sentence, or does not end
in `?`) flags **63 of 69** Hint 1s, including the new 041–069 batch. Examples:
- 044's Hint 1 says outright that `NULL < 1000` becomes `UNKNOWN` and drops rows.
- 049's Hint 1 says outright "integer division ... cast".

The filter is strict, since a backticked table or column name is not always a spoiler. Judge each
problem on its own. When you rewrite a Hint 1, move any mechanism it explained into Hint 2 (if
Hint 2 doesn't already say it), so no teaching content is lost.

Good example: "What should happen to an employee who has no bonus row at all?"

---

## D. Grading and labelling bugs

1. **021: `orderSensitive: false`, but the statement says row 1 is the user and row 2 is the
   movie.** Swapping the rows currently passes. Turning `orderSensitive` on is not enough on its
   own, because `UNION ALL` without `ORDER BY` has no guaranteed row order. Pick one fix and justify
   it in the PR: (a) return 1 row with 2 columns, or (b) add a sort column. If you conclude no fix
   is needed, prove it in the PR.
2. **Trap tags that don't match the content:**
   - 013 uses `single_row_or_all_same` for an AND/OR precedence bug.
   - 038 uses `single_row_or_all_same` for a duplicates bug; it should be `duplicate_rows`.
   - 030 uses `duplicate_rows` for a cycle bug.

   Change each to the closest existing id. If none fits, keep the closest one and note it in the PR.
   Trap tags feed the Weakness Report, so a wrong tag means a wrong weakness report.

---

## E. AI problem generator: isolate it and align it with the rules

**Why:** the generator's verification checks only (1) DDL and seed data run, (2) the MySQL answer
equals the PG answer, and (3) the AI's own buggy queries fail. Nothing checks that the reference
answer actually matches the statement. If the AI misreads its own problem **the same way in both
dialects**, the problem still passes as "verified", and a learner who writes the correct answer gets
marked wrong. Code can't close this gap, because it needs a human reader. So isolate these problems.

1. **Mock tests and practice queues use `curated` problems only.** Right now
   `POST /api/sessions/mock-test` (`apps/api/src/server.ts`, ~line 580) draws from all problems, so
   an unreviewed AI problem can appear in a blind test. Also check `session-builder` and the
   "Next Problem" selection.
2. **Add an `AI · unreviewed` badge** in the problem list and the workspace for
   `source: ai_generated`. UI text stays in English.
3. **Align the prompt in `apps/api/src/ai/generator.ts` with sections B and C:**
   - `constraintsMd` holds result requirements only, not "edge-case notes";
   - the three-tier hint rule from section C;
   - at least 2 `buggyQueries`;
   - template default `orderSensitive: false`, set to `true` only when the statement requires an order.
4. **Raise the floor in `verifier.ts` to at least 2 buggy queries for every problem.** Do this only
   after section A is done, and confirm all 69 curated problems still pass.

---

## F. (Optional — Alex decides) Regression guard

Add a light unit test that only reads the JSON files and needs no DB. It checks that:
- Hint 1 ends with `?` and contains no backticks;
- `statementMd` and `constraintsMd` contain no `Trap:` or `Tip:`;
- every problem has at least 2 buggy queries.

This stops future problems from repeating A, B and C. If the backtick rule proves too strict
(table names), propose a better rule in the PR.

---

## Required verification (paste real output in the PR)

This PR does not touch `docker/` or the start/stop scripts, so the Windows + Mac checklist is
**not** required.

1. `pnpm test` and `pnpm typecheck` are green.
2. `pnpm db:up`, then `pnpm verify:curriculum`. Paste the summary: all 69 problems pass all 3 stages.
3. For **each** of the 15 problems in section A, paste the stage-3 line showing which test the new
   buggy query fails.
4. D1 (problem 021): evidence that a swapped-row answer is now rejected, or the argument for why
   no change was needed.
5. Section E: screenshots of the badge, and evidence that a mock test contains only curated
   problems. Push images to the `pr-assets` branch under `pr-<number>/`.
6. Launch with `Start-Mac.command`, open 2–3 edited problems, and check that the statement and
   Hint 1 render correctly.

## PR description (per AGENTS.md)

1. **What changed:** summary by section, A–F.
2. **Evidence:** the output above.
3. **Risks / not done:** anything that departs from this brief, trap tags that still don't fit,
   and the `version` question.

## After merge

If Alex wants to record the freeze, he adds a line to `docs/decisions.md`, e.g.:
`2026-12-xx | Alex | Feature freeze; new problems only via spec → build → review | ...`
