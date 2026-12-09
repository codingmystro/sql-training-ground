---
name: JSON
group: Types and JSON
works_in: MySQL, PostgreSQL (different functions)
aliases: ["->", "->>", JSON_EXTRACT, JSON_UNQUOTE, JSONB]
from: Course Path
tags: [sql, sql-dictionary]
summary: Read values out of a JSON column.
---

## What it does

A JSON column holds a little document like `{"color": "blue", "price": 1.5}`. These operators pull values out of it.

| You want | MySQL | PostgreSQL (JSONB) |
|---|---|---|
| a value, as JSON | `attrs -> '$.color'` | `attrs -> 'color'` |
| a value, as plain text | `attrs ->> '$.color'` | `attrs ->> 'color'` |
| inside a list | `attrs ->> '$.tags[0]'` | `attrs -> 'tags' ->> 0` |

In MySQL, `attrs -> '$.color'` is a short way to write `JSON_EXTRACT(attrs, '$.color')`, and `->>` is `JSON_UNQUOTE(JSON_EXTRACT(…))`. `JSON_TYPE(…)` tells you what kind of value it is (`STRING`, `INTEGER`, `ARRAY`…). PostgreSQL's matching function is `JSONB_TYPEOF(…)`.

MySQL uses a **path** that starts with `$`. PostgreSQL uses the **key name**. List positions start at **0** in both.

## How it behaves

- `->` keeps the JSON form, so text comes back **with quotes**: `"blue"`.
- `->>` gives plain text: `blue`. That's usually what you want, for comparing and displaying.
- A key that doesn't exist gives NULL.

## Examples

<!-- run: mysql -->
```sql
SELECT name, attrs -> '$.color' AS as_json, attrs ->> '$.color' AS as_text, attrs ->> '$.tags[0]' AS first_tag
FROM products ORDER BY product_id
```

<!-- out -->
**MySQL result:**

| name | as_json | as_text | first_tag |
|---|---|---|---|
| Pen | "blue" | blue | NULL |
| Mug | "white" | white | kitchen |
| Cap | NULL | NULL | NULL |

<!-- /out -->

<!-- run: pg -->
```sql
SELECT name, attrs -> 'color' AS as_json, attrs ->> 'color' AS as_text, attrs -> 'tags' ->> 0 AS first_tag
FROM products ORDER BY product_id
```

<!-- out -->
**PostgreSQL result:**

| name | as_json | as_text | first_tag |
|---|---|---|---|
| Pen | "blue" | blue | NULL |
| Mug | "white" | white | kitchen |
| Cap | NULL | NULL | NULL |

<!-- /out -->

Numbers come back as text from `->>`, so cast before doing maths:

<!-- run: pg -->
```sql
SELECT name, (attrs ->> 'price')::numeric * 2 AS double_price FROM products ORDER BY product_id
```

<!-- out -->
**PostgreSQL result:**

| name | double_price |
|---|---|
| Pen | 3.0 |
| Mug | NULL |
| Cap | 14 |

<!-- /out -->

## NULLs and edge cases

Missing key vs JSON `null` are different things inside the document, but `->>` returns SQL NULL for both.
