"""Copy the dictionary into an Obsidian "SQL Functions" base folder.

Usage: python3 to_obsidian.py <packages/curriculum/dictionary> <vault folder with SQL Functions.base>

New entries become notes with the base's properties (Use case, Difficulty, Type) plus aliases.
Entries whose note already exists in the vault (Alex's own notes) are NOT overwritten: the
dictionary text is appended once at the bottom under MARK. Run markers (<!-- run --> etc.) are removed.
Existing files are never replaced; delete a generated note first to regenerate it.
"""
import sys, re, glob, os
SRC, DST = sys.argv[1], sys.argv[2]
M = {
"How SQL runs a query":("Other","Basic",["Analytics"]),
"How CTEs work":("Subquery / CTE","Intermediate",["Data prep"]),"How subqueries work":("Subquery / CTE","Intermediate",["Filtering","Analytics"]),"How window functions work":("Window","Intermediate",["Analytics","Ranking"]),"Sample tables":("Other","Basic",["Data prep"]),
"LIMIT and OFFSET":("Other","Basic",["Ranking"]),"AND, OR and NOT":("Logical/Conditional","Basic",["Filtering"]),
"BETWEEN":("Logical/Conditional","Basic",["Filtering","Time analysis"]),"EXISTS":("Subquery / CTE","Intermediate",["Filtering"]),
"IN and NOT IN":("Logical/Conditional","Basic",["Filtering"]),"LIKE and ILIKE":("String","Basic",["Filtering","Text cleaning"]),
"COALESCE":("Other","Basic",["Data Cleaning"]),"IS DISTINCT FROM":("Logical/Conditional","Advanced",["Filtering"]),
"IS NULL":("Logical/Conditional","Basic",["Filtering","Data Cleaning"]),"NULLIF":("Other","Intermediate",["Data Cleaning","Business logic"]),
"Anti join":("Join","Intermediate",["Filtering","Analytics"]),"FULL JOIN":("Join","Intermediate",["Combination"]),
"Self join":("Join","Intermediate",["Combination"]),"CTE (WITH)":("Subquery / CTE","Intermediate",["Data prep"]),
"INTERSECT and EXCEPT":("Other","Intermediate",["Combination"]),"Recursive CTE":("Subquery / CTE","Advanced",["Data prep","Time analysis"]),
"Subqueries":("Subquery / CTE","Intermediate",["Filtering","Analytics"]),"UNION and UNION ALL":("Other","Basic",["Combination"]),
"AVG":("Aggregate","Basic",["Analytics"]),"COUNT":("Aggregate","Basic",["Counting"]),"FILTER":("Aggregate","Intermediate",["Counting","Business logic"]),
"MIN and MAX":("Aggregate","Basic",["Analytics"]),"PERCENTILE_CONT and PERCENTILE_DISC":("Aggregate","Advanced",["Analytics"]),
"Pivoting rows into columns":("Aggregate","Intermediate",["Analytics","Business logic"]),"ROLLUP and CUBE":("Aggregate","Advanced",["Grouping","Analytics"]),
"STRING_AGG and GROUP_CONCAT":("Aggregate","Intermediate",["Grouping","Text cleaning"]),"SUM":("Aggregate","Basic",["Analytics"]),
"Statistics functions":("Aggregate","Advanced",["Analytics"]),"FIRST_VALUE and LAST_VALUE":("Window","Advanced",["Analytics"]),
"LAG and LEAD":("Window","Intermediate",["Time analysis"]),"NTILE":("Window","Intermediate",["Ranking"]),
"OVER and PARTITION BY":("Window","Intermediate",["Analytics"]),"RANK and DENSE_RANK":("Window","Intermediate",["Ranking"]),
"ROW_NUMBER":("Window","Intermediate",["Ranking","Dedup"]),"Window frames (ROWS and RANGE)":("Window","Advanced",["Time analysis","Analytics"]),
"CEIL and FLOOR":("Math","Basic",["Data prep"]),"Division":("Math","Basic",["Analytics"]),"GENERATE_SERIES":("Other","Advanced",["Time analysis","Data prep"]),
"GREATEST and LEAST":("Math","Intermediate",["Business logic"]),"MOD":("Math","Basic",["Filtering"]),"ROUND":("Math","Basic",["Analytics"]),
"TRUNC and TRUNCATE":("Math","Basic",["Data prep"]),"CONCAT":("String","Basic",["Text cleaning"]),"Full-text search":("String","Advanced",["Filtering"]),
"Fuzzy matching":("String","Advanced",["Text cleaning"]),"LEFT and RIGHT":("String","Basic",["Text cleaning"]),
"LENGTH and CHAR_LENGTH":("String","Basic",["Text cleaning"]),"LPAD and RPAD":("String","Basic",["Text cleaning"]),
"POSITION, STRPOS and LOCATE":("String","Intermediate",["Text cleaning"]),"REPLACE":("String","Basic",["Text cleaning"]),
"REVERSE":("String","Basic",["Text cleaning"]),"Regular expressions":("String","Advanced",["Filtering","Text cleaning"]),
"SPLIT_PART":("String","Intermediate",["Text cleaning"]),"SUBSTRING":("String","Basic",["Text cleaning"]),
"TRIM, LTRIM and RTRIM":("String","Basic",["Text cleaning"]),"UPPER, LOWER and INITCAP":("String","Basic",["Text cleaning"]),
"Current date and time":("Date","Basic",["Time analysis"]),"DATE_FORMAT and TO_CHAR":("Date","Intermediate",["Time analysis"]),
"DATE_TRUNC":("Date","Intermediate",["Time analysis","Grouping"]),"Date differences":("Date","Intermediate",["Time analysis"]),
"EXTRACT and DATE_PART":("Date","Basic",["Time analysis"]),"INTERVAL and date math":("Date","Intermediate",["Time analysis"]),
"CAST":("Other","Basic",["Data prep"]),"JSON":("Other","Advanced",["Data prep"]),"Arrays":("Other","Advanced",["Data prep"]),
}
APPEND = {"CASE":"CASE WHEN","INNER JOIN":"JOIN","CROSS JOIN":"CROSS JOIN","DISTINCT":"DISTINCT","GROUP BY":"GROUP BY",
          "HAVING":"HAVING","LEFT JOIN":"LEFT JOIN","ORDER BY":"ORDER BY","WHERE":"WHERE"}
RENAME = {"CASE":"CASE WHEN","INNER JOIN":"JOIN"}
MARK = "## From the SQL Training Ground dictionary"

def parse(path):
    t = open(path).read()
    m = re.match(r"---\n(.*?)\n---\n", t, re.S)
    fm = {}
    for l in m.group(1).splitlines():
        k, v = l.split(":", 1); fm[k.strip()] = v.strip()
    return fm, t[m.end():].strip()

def clean(body):
    body = re.sub(r"^<!-- (run(:\s*\w+)?|out|/out) -->\n?", "", body, flags=re.M)
    body = re.sub(r"\n{3,}", "\n\n", body)
    def link(mm):
        target, label = mm.group(1), mm.group(2)
        if target in RENAME:
            return f"[[{RENAME[target]}|{label or target}]]"
        return mm.group(0)
    return re.sub(r"\[\[([^\]|]+)(?:\|([^\]]*))?\]\]", link, body)

def aliases(fm):
    a = fm.get("aliases", "")
    return [x.strip().strip('"') for x in a[1:-1].split(",") if x.strip()] if a.startswith("[") else []

def yq(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'

done_new, done_app = [], []
for path in sorted(glob.glob(os.path.join(SRC, "*.md"))):
    fm, body = parse(path)
    name = fm["name"]; summary = fm["summary"]; works = fm["works_in"].strip('"')
    body = clean(body)
    head = f"> **How it works:** {summary}\n\n**Works in:** {works}" + (f" · **From:** {fm['from']}" if fm.get("from") else "")
    if name in APPEND:
        target = os.path.join(DST, APPEND[name] + ".md")
        t = open(target).read()
        if MARK in t:
            continue
        demoted = re.sub(r"^## ", "### ", body, flags=re.M)
        t = t.rstrip() + f"\n\n---\n\n{MARK}\n\n{head}\n\n{demoted}\n"
        open(target, "w").write(t); done_app.append(APPEND[name])
        continue
    typ, diff, uses = M[name]
    out = ["---", 'base: "[[SQL Functions.base]]"', "Use case:"] + [f"  - {u}" for u in uses] + [f"Difficulty: {diff}", f"Type: {typ}"]
    al = aliases(fm)
    if al:
        out += ["aliases:"] + [f"  - {yq(x)}" for x in al]
    out += ["tags:", "  - sql", "  - sql-dictionary", "---", "", head, "", body, ""]
    target = os.path.join(DST, name + ".md")
    if os.path.exists(target):
        continue  # never replace an existing note
    open(target, "w").write("\n".join(out)); done_new.append(name)
print("new:", len(done_new), "appended:", len(done_app), sorted(done_app))
missing = [k for k in M if not os.path.exists(os.path.join(DST, k + ".md"))]; print("still missing:", missing)
