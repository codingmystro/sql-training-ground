---
name: AND, OR and NOT
group: Filtering
works_in: MySQL, PostgreSQL
from: DataCamp Course 2
tags: [sql, sql-dictionary]
summary: Combine conditions. AND is done before OR, so use brackets.
---

## What it does

- `a AND b` is true only when **both** are true.
- `a OR b` is true when **at least one** is true.
- `NOT a` flips true and false.

## How it behaves

**`AND` is done before `OR`**, just like `×` is done before `+` in maths.
So `a OR b AND c` means `a OR (b AND c)`.

## NULLs and edge cases

With NULL in the mix, a condition can be "unknown". The rules:

| | Result |
|---|---|
| `TRUE AND unknown` | unknown |
| `FALSE AND unknown` | **false** |
| `TRUE OR unknown` | **true** |
| `FALSE OR unknown` | unknown |
| `NOT unknown` | unknown |

[[WHERE]] keeps only rows where the final answer is true.

## Examples

We want Red-team players who **either** scored 90 **or** joined in February. Without brackets it goes wrong:

<!-- run -->
```sql
SELECT name, team, pts, joined_on
FROM players
WHERE team = 'Red' AND pts = 90 OR joined_on >= '2024-02-01'
ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts | joined_on |
|---|---|---|---|
| Ann | Red | 90 | 2024-01-15 |
| Bo | Red | 90 | 2024-02-03 |
| Cy | Red | 70 | 2024-02-20 |
| Di | Blue | 80 | 2024-03-01 |
| Ed | Blue | NULL | 2024-03-15 |
| Flo | NULL | 60 | 2024-03-31 |

<!-- /out -->

Di, Ed and Flo are not on Red but slipped in, because the query was read as `(team = 'Red' AND pts = 90) OR joined_on >= …`. With brackets:

<!-- run -->
```sql
SELECT name, team, pts, joined_on
FROM players
WHERE team = 'Red' AND (pts = 90 OR joined_on >= '2024-02-01')
ORDER BY name
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| name | team | pts | joined_on |
|---|---|---|---|
| Ann | Red | 90 | 2024-01-15 |
| Bo | Red | 90 | 2024-02-03 |
| Cy | Red | 70 | 2024-02-20 |

<!-- /out -->

## Common mistake

Mixing `AND` and `OR` without brackets. Add brackets every time you mix them, even when you think you don't need them.
