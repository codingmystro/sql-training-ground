#!/usr/bin/env python3
"""Run every <!-- run --> SQL example in the dictionary on real MySQL + PostgreSQL
and write the real output under it, between <!-- out --> and <!-- /out -->.
See README.md in this folder for how to set up the dict_demo database first.

Directives (the line right before a ```sql fence):
  <!-- run -->         run on both
  <!-- run: mysql -->  MySQL only
  <!-- run: pg -->     PostgreSQL only
"""
import re, subprocess, sys, pathlib
from decimal import Decimal, InvalidOperation

MYSQL = ["docker", "exec", "-i", "stg-mysql8", "mysql", "-uroot", "-pstg_root_pass", "dict_demo",
         "--default-character-set=utf8mb4", "--batch", "--show-warnings"]
PG = ["docker", "exec", "-i", "stg-postgres16", "psql", "-X", "-q", "-U", "postgres", "-d", "dict_demo",
      "-v", "ON_ERROR_STOP=1", "-A", "-F", "\t", "-P", "null=NULL", "-P", "footer=off"]


def run(cmd, sql):
    p = subprocess.run(cmd, input=sql, capture_output=True, text=True)
    err = "\n".join(l for l in p.stderr.splitlines() if "Using a password" not in l).strip()
    if p.returncode != 0 or (err and "ERROR" in err):
        msg = err.splitlines()[0] if err else "unknown error"
        msg = re.sub(r"^ERROR \d+ \(\w+\) at line \d+: ", "", msg)
        msg = re.sub(r"^psql:<stdin>:\d+: ERROR:\s*", "", msg)
        msg = re.sub(r"^ERROR:\s*", "", msg)
        return {"error": msg}
    out = p.stdout[:-1] if p.stdout.endswith("\n") else p.stdout
    lines = out.split("\n") if out != "" else []
    warnings = [l for l in lines if re.match(r"^(Warning|Note) \(Code \d+\)", l)]
    lines = [l for l in lines if l not in warnings]
    if not lines:
        return {"header": [], "rows": [], "warnings": warnings}
    header = lines[0].split("\t")
    rows = [l.split("\t") for l in lines[1:]]
    return {"header": header, "rows": rows, "warnings": warnings}


def num(v):
    try:
        return round(Decimal(v), 4)
    except (InvalidOperation, ValueError):
        return None


def same(a, b):
    if "error" in a or "error" in b:
        return False
    if not a["rows"] and not b["rows"]:
        return True
    if [h.lower() for h in a["header"]] != [h.lower() for h in b["header"]] or len(a["rows"]) != len(b["rows"]):
        return False
    for ra, rb in zip(a["rows"], b["rows"]):
        if len(ra) != len(rb):
            return False
        for x, y in zip(ra, rb):
            if x == y:
                continue
            nx, ny = num(x), num(y)
            if nx is None or ny is None or nx != ny:
                return False
    return True


def cell(v):
    if v == "":
        return "`''`"
    if v != v.strip():
        return "`'" + v + "'`"
    return v.replace("|", "\\|")


def table(r):
    if "error" in r:
        return "Error: `" + r["error"].replace("`", "'") + "`"
    if not r["header"] or not r["rows"]:
        return "_(no rows)_"
    out = ["| " + " | ".join(cell(h) for h in r["header"]) + " |",
           "|" + "---|" * len(r["header"])]
    for row in r["rows"]:
        out.append("| " + " | ".join(cell(v) for v in row) + " |")
    return "\n".join(out)


def warn(r):
    ws = r.get("warnings") or []
    return "".join("\n\n_MySQL warning: " + re.sub(r"^\w+ \(Code \d+\): ", "", w) + "_" for w in ws)


def render(mode, sql):
    if mode == "mysql":
        r = run(MYSQL, sql)
        return "**MySQL result:**\n\n" + table(r) + warn(r)
    if mode == "pg":
        r = run(PG, sql)
        return "**PostgreSQL result:**\n\n" + table(r)
    m, p = run(MYSQL, sql), run(PG, sql)
    if same(m, p):
        # show the shorter number formatting (MySQL usually)
        note = ""
        if any(x != y for ra, rb in zip(m["rows"], p["rows"]) for x, y in zip(ra, rb)):
            note = "\n\n_PostgreSQL shows the same numbers with more decimal places._"
        return "**Result (same in MySQL and PostgreSQL):**\n\n" + table(m) + warn(m) + note
    return "**MySQL result:**\n\n" + table(m) + warn(m) + "\n\n**PostgreSQL result:**\n\n" + table(p)


FENCE = re.compile(r"(<!-- run(?::\s*(mysql|pg))? -->\n```sql\n(.*?)\n```\n)(?:\n?<!-- out -->.*?<!-- /out -->\n)?", re.S)


def process(path):
    text = path.read_text()
    count = 0

    def sub(m):
        nonlocal count
        count += 1
        mode = m.group(2) or "both"
        sql = m.group(3).strip()
        return m.group(1) + "\n<!-- out -->\n" + render(mode, sql) + "\n\n<!-- /out -->\n"

    stripped = re.sub(r"\n?<!-- out -->.*?<!-- /out -->\n", "", text, flags=re.S)
    new = FENCE.sub(sub, stripped)
    if new != text:
        path.write_text(new)
    return count


if __name__ == "__main__":
    total = 0
    for arg in sys.argv[1:]:
        for f in sorted(pathlib.Path(arg).glob("*.md")) if pathlib.Path(arg).is_dir() else [pathlib.Path(arg)]:
            n = process(f)
            total += n
            print(f"{f.name}: {n} examples")
    print("total", total)
