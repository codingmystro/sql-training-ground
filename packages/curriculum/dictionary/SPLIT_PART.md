---
name: SPLIT_PART
group: Text
works_in: PostgreSQL only. MySQL uses SUBSTRING_INDEX.
aliases: [SUBSTRING_INDEX]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Cut a text at a separator and take piece number N.
---

## What it does

`SPLIT_PART(s, separator, n)` cuts `s` wherever `separator` appears and gives back piece number `n` (counting from 1).

## Examples

<!-- run: pg -->
```sql
SELECT email, SPLIT_PART(email, '@', 1) AS user_name, SPLIT_PART(email, '@', 2) AS domain, SPLIT_PART(email, '@', 3) AS no_third
FROM contacts ORDER BY contact_id
```

<!-- out -->
**PostgreSQL result:**

| email | user_name | domain | no_third |
|---|---|---|---|
| Ann.Smith@Mail.com | Ann.Smith | Mail.com | `''` |
| bo.tran@mail.com | bo.tran | mail.com | `''` |
| cy@work.org | cy | work.org | `''` |

<!-- /out -->

A piece that doesn't exist gives an **empty text** `''`, not NULL.

## MySQL vs PostgreSQL

MySQL uses `SUBSTRING_INDEX(s, sep, n)`, which works a bit differently: it gives everything **before** the n-th separator. A negative `n` counts from the end.

<!-- run: mysql -->
```sql
SELECT email, SUBSTRING_INDEX(email, '@', 1) AS user_name, SUBSTRING_INDEX(email, '@', -1) AS domain
FROM contacts ORDER BY contact_id
```

<!-- out -->
**MySQL result:**

| email | user_name | domain |
|---|---|---|
| Ann.Smith@Mail.com | Ann.Smith | Mail.com |
| bo.tran@mail.com | bo.tran | mail.com |
| cy@work.org | cy | work.org |

<!-- /out -->

## Works well with

[[SUBSTRING]], [[POSITION, STRPOS and LOCATE]].
