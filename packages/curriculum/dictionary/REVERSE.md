---
name: REVERSE
group: Text
works_in: MySQL, PostgreSQL
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Writes a text backwards.
---

## What it does

`REVERSE('abc')` → `cba`.

## Examples

A trick: to find the **last** position of a character, search in the reversed text:

<!-- run -->
```sql
SELECT email,
       REVERSE(email) AS backwards,
       CHAR_LENGTH(email) - POSITION('.' IN REVERSE(email)) + 1 AS last_dot_pos
FROM contacts ORDER BY contact_id
```

<!-- out -->
**Result (same in MySQL and PostgreSQL):**

| email | backwards | last_dot_pos |
|---|---|---|
| Ann.Smith@Mail.com | moc.liaM@htimS.nnA | 15 |
| bo.tran@mail.com | moc.liam@nart.ob | 13 |
| cy@work.org | gro.krow@yc | 8 |

<!-- /out -->

## Works well with

[[POSITION, STRPOS and LOCATE]], [[SUBSTRING]].
