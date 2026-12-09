---
name: LPAD and RPAD
group: Text
works_in: MySQL, PostgreSQL
aliases: [LPAD, RPAD]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Pad a text to a fixed length, on the left or the right.
---

## What it does

`LPAD(s, n, fill)` adds `fill` on the **left** until `s` is `n` characters long. `RPAD` adds on the right.

## How it behaves

If `s` is already **longer** than `n`, it is **cut** to `n` characters.

## Examples

<!-- run -->
```sql
SELECT LPAD('7', 3, '0') AS zero_padded, RPAD('Bo', 5, '.') AS dotted, LPAD('abcdef', 3, '*') AS cut
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| zero_padded | dotted | cut |
|---|---|---|
| 007 | Bo... | abc |

<!-- /out -->

## MySQL vs PostgreSQL

The fill character is optional in PostgreSQL (defaults to a space) but required in MySQL. Always give it.

## Works well with

Making codes the same length: `LPAD(CAST(player_id AS CHAR), 4, '0')` → `0001`. (In PostgreSQL: `LPAD(player_id::text, 4, '0')`.)
