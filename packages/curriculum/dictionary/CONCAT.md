---
name: CONCAT
group: Text
works_in: CONCAT in MySQL and PostgreSQL. || joins text only in PostgreSQL.
aliases: [CONCAT_WS, "||"]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Join pieces of text together.
---

## What it does

Glues text together: `CONCAT('Ann', ' ', 'Smith')` → `Ann Smith`.

## Syntax

```sql
CONCAT(a, b, c)
CONCAT_WS(', ', a, b, c)   -- "with separator": puts ', ' between the pieces
a || b                     -- PostgreSQL
```

## NULLs and edge cases

The NULL rules are different for each, and this is the part to remember:

| | One piece is NULL → |
|---|---|
| `CONCAT` in PostgreSQL | NULL is skipped (treated as empty) |
| `CONCAT` in MySQL | **the whole result is NULL** |
| `||` in PostgreSQL | **the whole result is NULL** |
| `CONCAT_WS` in both | NULL is skipped |

<!-- run -->
```sql
SELECT full_name, phone, CONCAT(full_name, ' / ', phone) AS with_concat, CONCAT_WS(' / ', full_name, phone) AS with_concat_ws
FROM contacts WHERE contact_id = 2
```

<!-- out -->
**MySQL result:**

| full_name | phone | with_concat | with_concat_ws |
|---|---|---|---|
| Bo Tran | NULL | NULL | Bo Tran |

**PostgreSQL result:**

| full_name | phone | with_concat | with_concat_ws |
|---|---|---|---|
| Bo Tran | NULL | `'Bo Tran / '` | Bo Tran |

<!-- /out -->

## MySQL vs PostgreSQL

In MySQL, `||` means **OR** (a logic test), not "join text". `'a' || 'b'` gives 0 and a warning, not `ab`.

<!-- run -->
```sql
SELECT 'Ann' || 'Smith' AS joined
```

<!-- out -->
**MySQL result:**

| joined |
|---|
| 0 |

_MySQL warning: '|| as a synonym for OR' is deprecated and will be removed in a future release. Please use OR instead_

_MySQL warning: Truncated incorrect DOUBLE value: 'Ann'_

_MySQL warning: Truncated incorrect DOUBLE value: 'Smith'_

**PostgreSQL result:**

| joined |
|---|
| AnnSmith |

<!-- /out -->

## Examples

<!-- run -->
```sql
SELECT CONCAT(name, ' (', team, ')') AS label FROM players ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| label |
|---|
| Ann (Red) |
| Bo (Red) |
| Cy (Red) |
| Di (Blue) |
| Ed (Blue) |
| NULL |

**PostgreSQL result:**

| label |
|---|
| Ann (Red) |
| Bo (Red) |
| Cy (Red) |
| Di (Blue) |
| Ed (Blue) |
| Flo () |

<!-- /out -->

Flo's team is NULL. In MySQL that makes her whole label NULL. Wrap the NULL part: `COALESCE(team, 'no team')`.

## Works well with

[[COALESCE]], [[TRIM, LTRIM and RTRIM|TRIM]], [[CAST]] (numbers are converted to text automatically by CONCAT in both).
