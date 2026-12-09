---
name: MOD
group: Numbers and math
works_in: MySQL, PostgreSQL
aliases: ["%", ABS]
from: Course Path
tags: [sql, sql-dictionary]
summary: The remainder after division. Handy for odd/even checks.
---

## What it does

`MOD(a, b)` (or `a % b`) is what's left over after dividing `a` by `b`. `MOD(7, 3) = 1`.

## How it behaves

- `MOD(x, 2) = 0` means x is even, `= 1` means odd (for positive numbers).
- With a negative `a`, the result is negative too: `MOD(-7, 3) = -1`. So test odd numbers with `MOD(x, 2) <> 0`, not `= 1`.

## Examples

<!-- run -->
```sql
SELECT MOD(7, 3) AS a, 7 % 3 AS b, MOD(-7, 3) AS c, MOD(-7, 2) <> 0 AS minus7_is_odd
```

<!-- out -->
**MySQL result:**

| a | b | c | minus7_is_odd |
|---|---|---|---|
| 1 | 1 | -1 | 1 |

**PostgreSQL result:**

| a | b | c | minus7_is_odd |
|---|---|---|---|
| 1 | 1 | -1 | t |

<!-- /out -->

Every other row:

<!-- run -->
```sql
SELECT player_id, name FROM players WHERE MOD(player_id, 2) = 0 ORDER BY player_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| player_id | name |
|---|---|
| 2 | Bo |
| 4 | Di |
| 6 | Flo |

<!-- /out -->

## Related

`ABS(x)` gives the size of a number without its sign: `ABS(-7) = 7`. Useful for "difference in either direction".
