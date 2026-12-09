---
name: DATE_FORMAT and TO_CHAR
group: Dates and times
works_in: DATE_FORMAT is MySQL only; PostgreSQL uses TO_CHAR.
aliases: [DATE_FORMAT, TO_CHAR]
from: DataCamp Course 6, Course Path
tags: [sql, sql-dictionary]
summary: Turn a date into text in the layout you want.
---

## What it does

Formats a date as text using a pattern, like `2024-02` or `Feb 14, 2024`.

## Syntax

The pattern codes are **completely different** in the two databases:

| You want | MySQL `DATE_FORMAT` | PostgreSQL `TO_CHAR` |
|---|---|---|
| 2024 | `%Y` | `YYYY` |
| 02 (month) | `%m` | `MM` |
| 14 (day) | `%d` | `DD` |
| Feb | `%b` | `Mon` |
| February | `%M` | `Month` (padded with spaces; `FMMonth` removes them) |
| 20 (hour, 24h) | `%H` | `HH24` |
| 45 (minutes) | `%i` | `MI` |

## Examples

<!-- run: mysql -->
```sql
SELECT order_id, DATE_FORMAT(ordered_at, '%Y-%m') AS ym, DATE_FORMAT(ordered_at, '%b %d, %Y %H:%i') AS pretty
FROM orders ORDER BY order_id
```

<!-- out -->
**MySQL result:**

| order_id | ym | pretty |
|---|---|---|
| 101 | 2024-01 | Jan 05, 2024 09:15 |
| 102 | 2024-01 | Jan 20, 2024 18:30 |
| 103 | 2024-01 | Jan 21, 2024 11:00 |
| 104 | 2024-02 | Feb 02, 2024 08:05 |
| 105 | 2024-02 | Feb 14, 2024 20:45 |
| 106 | 2024-02 | Feb 29, 2024 23:59 |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT order_id, TO_CHAR(ordered_at, 'YYYY-MM') AS ym, TO_CHAR(ordered_at, 'Mon DD, YYYY HH24:MI') AS pretty
FROM orders ORDER BY order_id
```

<!-- out -->
**PostgreSQL result:**

| order_id | ym | pretty |
|---|---|---|
| 101 | 2024-01 | Jan 05, 2024 09:15 |
| 102 | 2024-01 | Jan 20, 2024 18:30 |
| 103 | 2024-01 | Jan 21, 2024 11:00 |
| 104 | 2024-02 | Feb 02, 2024 08:05 |
| 105 | 2024-02 | Feb 14, 2024 20:45 |
| 106 | 2024-02 | Feb 29, 2024 23:59 |

<!-- /out -->

## Common mistake

- In PostgreSQL, using `MM` for minutes. `MM` is the **month**; minutes are `MI`.
- Sorting by the formatted text: `'Feb 14'` sorts before `'Jan 05'` alphabetically. Sort by the real date, or use a `YYYY-MM` layout, which sorts correctly as text.

## Works well with

[[DATE_TRUNC]], [[EXTRACT and DATE_PART]].
