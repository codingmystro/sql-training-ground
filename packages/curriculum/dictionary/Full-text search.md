---
name: Full-text search
group: Text
works_in: PostgreSQL (TO_TSVECTOR). MySQL has its own MATCH … AGAINST.
aliases: [TO_TSVECTOR, TO_TSQUERY, "@@", MATCH AGAINST]
from: DataCamp Course 6
tags: [sql, sql-dictionary]
summary: Search text by words, the way a search engine does.
---

## What it does

`LIKE '%run%'` matches letters. Full-text search matches **words**, and understands that "running", "runs" and "run" are the same word.

## Syntax

```sql
TO_TSVECTOR('english', text_column) @@ TO_TSQUERY('english', 'word')   -- PostgreSQL
```

- `TO_TSVECTOR` turns a text into a list of base words.
- `TO_TSQUERY` turns your search into the same form. `&` means AND, `|` means OR.
- `@@` means "matches".

## Examples

<!-- run: pg -->
```sql
SELECT TO_TSVECTOR('english', 'The players were running fast') AS words
```

<!-- out -->
**PostgreSQL result:**

| words |
|---|
| 'fast':5 'player':2 'run':4 |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT 'The players were running fast' AS sentence,
       TO_TSVECTOR('english', 'The players were running fast') @@ TO_TSQUERY('english', 'run') AS finds_run,
       'The players were running fast' LIKE '%run %' AS like_finds_run
```

<!-- out -->
**PostgreSQL result:**

| sentence | finds_run | like_finds_run |
|---|---|---|
| The players were running fast | t | f |

<!-- /out -->

## MySQL vs PostgreSQL

MySQL uses `MATCH(col) AGAINST('word')`, which needs a special `FULLTEXT` index on the table first. It's rarely needed in practice problems.
