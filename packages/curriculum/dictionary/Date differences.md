---
name: Date differences
group: Dates and times
works_in: MySQL, PostgreSQL (different functions)
aliases: [DATEDIFF, TIMESTAMPDIFF, AGE]
from: DataCamp Course 6, Course Path
tags: [sql, sql-dictionary]
summary: How many days, hours or months between two dates.
---

## What it does

Measures the time between two dates or timestamps.

| You want | MySQL | PostgreSQL |
|---|---|---|
| days between two dates | `DATEDIFF(later, earlier)` | `later - earlier` |
| any unit | `TIMESTAMPDIFF(HOUR, earlier, later)` | `EXTRACT(EPOCH FROM later - earlier) / 3600` |
| "2 years 3 mons 4 days" | — | `AGE(later, earlier)` |

**Watch the order of the inputs:** `DATEDIFF` puts the later date **first**, `TIMESTAMPDIFF` puts it **last**.

## Examples

Days between joining dates:

<!-- run: mysql -->
```sql
SELECT name, joined_on, DATEDIFF(DATE '2024-04-01', joined_on) AS days_until_april
FROM players ORDER BY player_id
```

<!-- out -->
**MySQL result:**

| name | joined_on | days_until_april |
|---|---|---|
| Ann | 2024-01-15 | 77 |
| Bo | 2024-02-03 | 58 |
| Cy | 2024-02-20 | 41 |
| Di | 2024-03-01 | 31 |
| Ed | 2024-03-15 | 17 |
| Flo | 2024-03-31 | 1 |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT name, joined_on, DATE '2024-04-01' - joined_on AS days_until_april
FROM players ORDER BY player_id
```

<!-- out -->
**PostgreSQL result:**

| name | joined_on | days_until_april |
|---|---|---|
| Ann | 2024-01-15 | 77 |
| Bo | 2024-02-03 | 58 |
| Cy | 2024-02-20 | 41 |
| Di | 2024-03-01 | 31 |
| Ed | 2024-03-15 | 17 |
| Flo | 2024-03-31 | 1 |

<!-- /out -->

Whole hours between orders 101 and 102:

<!-- run: mysql -->
```sql
SELECT TIMESTAMPDIFF(HOUR, TIMESTAMP '2024-01-05 09:15:00', TIMESTAMP '2024-01-20 18:30:00') AS hours_
```

<!-- out -->
**MySQL result:**

| hours_ |
|---|
| 369 |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT FLOOR(EXTRACT(EPOCH FROM TIMESTAMP '2024-01-20 18:30:00' - TIMESTAMP '2024-01-05 09:15:00') / 3600) AS hours_,
       TIMESTAMP '2024-01-20 18:30:00' - TIMESTAMP '2024-01-05 09:15:00' AS as_interval,
       AGE(DATE '2024-03-31', DATE '2024-01-15') AS age_
```

<!-- out -->
**PostgreSQL result:**

| hours_ | as_interval | age_ |
|---|---|---|
| 369 | 15 days 09:15:00 | 2 mons 16 days |

<!-- /out -->

## NULLs and edge cases

- `TIMESTAMPDIFF` counts **whole** units and drops the rest (15 days 9h15m → 369 hours).
- `DATEDIFF` ignores the time part: 23:59 on one day and 00:01 the next is 1 day apart.
- In PostgreSQL, timestamp − timestamp is an **interval**, not a number. Use `EXTRACT(EPOCH FROM …)` (seconds) to get a number.

## Works well with

[[LAG and LEAD]] (time since the previous event), [[INTERVAL and date math]].
