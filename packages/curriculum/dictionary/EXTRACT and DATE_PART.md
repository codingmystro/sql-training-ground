---
name: EXTRACT and DATE_PART
group: Dates and times
works_in: EXTRACT in MySQL and PostgreSQL. DATE_PART is PostgreSQL only. MySQL also has YEAR(), MONTH(), DAY().
aliases: [EXTRACT, DATE_PART, YEAR, MONTH, DAY, DAYOFWEEK, DOW, WEEKDAY]
from: DataCamp Course 4, Course 6
tags: [sql, sql-dictionary]
summary: Pull one part (year, month, day, hour…) out of a date.
---

## What it does

`EXTRACT(part FROM d)` gives one part of a date or time as a number.

## Syntax

```sql
EXTRACT(YEAR FROM d)        -- both
DATE_PART('year', d)        -- PostgreSQL
YEAR(d), MONTH(d), DAY(d)   -- MySQL
```

Common parts: `YEAR`, `QUARTER`, `MONTH`, `WEEK`, `DAY`, `HOUR`, `MINUTE`, `SECOND`.

## Examples

<!-- run -->
```sql
SELECT order_id, ordered_at,
       EXTRACT(YEAR FROM ordered_at) AS y,
       EXTRACT(MONTH FROM ordered_at) AS m,
       EXTRACT(DAY FROM ordered_at) AS d,
       EXTRACT(HOUR FROM ordered_at) AS h
FROM orders ORDER BY order_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| order_id | ordered_at | y | m | d | h |
|---|---|---|---|---|---|
| 101 | 2024-01-05 09:15:00 | 2024 | 1 | 5 | 9 |
| 102 | 2024-01-20 18:30:00 | 2024 | 1 | 20 | 18 |
| 103 | 2024-01-21 11:00:00 | 2024 | 1 | 21 | 11 |
| 104 | 2024-02-02 08:05:00 | 2024 | 2 | 2 | 8 |
| 105 | 2024-02-14 20:45:00 | 2024 | 2 | 14 | 20 |
| 106 | 2024-02-29 23:59:59 | 2024 | 2 | 29 | 23 |

<!-- /out -->

## MySQL vs PostgreSQL

- **Seconds:** PostgreSQL's `EXTRACT` returns a decimal (`59.000000`), MySQL a whole number.
- **Day of the week** is numbered differently, a classic trap:

| | Sunday | Monday | … | Saturday |
|---|---|---|---|---|
| PostgreSQL `EXTRACT(DOW FROM d)` | 0 | 1 | | 6 |
| PostgreSQL `EXTRACT(ISODOW FROM d)` | 7 | 1 | | 6 |
| MySQL `DAYOFWEEK(d)` | 1 | 2 | | 7 |
| MySQL `WEEKDAY(d)` | 6 | 0 | | 5 |

1 March 2024 was a Friday:

<!-- run: pg -->
```sql
SELECT EXTRACT(DOW FROM DATE '2024-03-01') AS dow, EXTRACT(ISODOW FROM DATE '2024-03-01') AS isodow
```

<!-- out -->
**PostgreSQL result:**

| dow | isodow |
|---|---|
| 5 | 5 |

<!-- /out -->

<!-- run: mysql -->
```sql
SELECT DAYOFWEEK(DATE '2024-03-01') AS dayofweek_, WEEKDAY(DATE '2024-03-01') AS weekday_
```

<!-- out -->
**MySQL result:**

| dayofweek_ | weekday_ |
|---|---|
| 6 | 4 |

<!-- /out -->

## Common mistake

Grouping by `EXTRACT(MONTH …)` alone across several years: January 2023 and January 2024 end up in the same group. Group by year **and** month, or use [[DATE_TRUNC]].
