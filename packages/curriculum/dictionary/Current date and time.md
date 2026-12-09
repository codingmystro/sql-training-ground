---
name: Current date and time
group: Dates and times
works_in: MySQL, PostgreSQL
aliases: [NOW, CURRENT_DATE, CURRENT_TIMESTAMP, CURDATE]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Today's date and the time right now.
---

## What it does

| Function | Gives | Works in |
|---|---|---|
| `CURRENT_DATE` | today's date | both |
| `CURRENT_TIMESTAMP` | date and time now | both |
| `NOW()` | date and time now | both |
| `CURDATE()` | today's date | MySQL |

## How it behaves

- The value is fixed for the whole query (PostgreSQL: for the whole transaction), so every row sees the same "now".
- The answer depends on the database's time zone setting. The app runs both databases in UTC.

## MySQL vs PostgreSQL

PostgreSQL's `NOW()` includes the time zone and fractions of a second (`2024-03-05 08:15:02.123456+00`). MySQL's is `2024-03-05 08:15:02`.

## Examples

Players who joined in the last 30 days. In a real query you'd write `CURRENT_DATE - INTERVAL '30' DAY`. Here a fixed day (1 April 2024) stands in for "today", so the result on this page never changes:

<!-- run -->
```sql
SELECT name, joined_on
FROM players
WHERE joined_on >= DATE '2024-04-01' - INTERVAL '30' DAY
ORDER BY joined_on
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | joined_on |
|---|---|
| Ed | 2024-03-15 |
| Flo | 2024-03-31 |

<!-- /out -->

## Common mistake

Using `NOW()` in practice problems where the answer is checked against fixed data. The answer changes every day. Problems usually give you a fixed "today" for this reason.
