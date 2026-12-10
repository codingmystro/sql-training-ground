import fs from "node:fs/promises";
import path from "node:path";

/**
 * SQL function dictionary. One Markdown file per entry in packages/curriculum/dictionary.
 * The same files are meant to be copied into Obsidian, so they use Obsidian conventions:
 * YAML frontmatter and [[wiki links]] between entries.
 */
export interface DictionarySampleTable {
  name: string;
  columns: string[];
  rows: string[][];
  note: string | null;
}

export interface DictionaryEntry {
  slug: string;
  name: string;
  group: string;
  worksIn: string;
  from: string | null;
  summary: string;
  aliases: string[];
  bodyMd: string;
  sampleTables: DictionarySampleTable[];
}

export type DictionaryEntrySummary = Omit<DictionaryEntry, "bodyMd" | "sampleTables">;

/** Order of the groups in the app's sidebar. Unknown groups go last, alphabetically. */
export const DICTIONARY_GROUP_ORDER = [
  "Start here",
  "How it works",
  "Query building blocks",
  "Filtering",
  "NULL handling",
  "Joins",
  "Combining queries",
  "Aggregate functions",
  "Window functions",
  "Numbers and math",
  "Text",
  "Dates and times",
  "Types and JSON",
];

export function dictionarySlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function splitMarkdownTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim())
    // A cell wrapped in backticks (like `'  ann SMITH '`) is code in Markdown; the panel shows plain text.
    .map((cell) => cell.replace(/^`(.*)`$/, "$1"));
}

/**
 * Parses the sample tables defined in `Sample tables.md` so each dictionary entry can display
 * the exact input tables its examples query without duplicating Markdown across 70+ files.
 */
export function parseSampleTables(bodyMd: string): DictionarySampleTable[] {
  const sections = bodyMd.replace(/\r\n/g, "\n").split(/^##\s+/m).slice(1);
  const tables: DictionarySampleTable[] = [];

  for (const section of sections) {
    const firstNewline = section.indexOf("\n");
    if (firstNewline === -1) continue;
    const name = section.slice(0, firstNewline).trim();
    const rest = section.slice(firstNewline + 1);
    const outMatch = /<!--\s*out\s*-->([\s\S]*?)<!--\s*\/out\s*-->/.exec(rest);
    if (!outMatch) continue;

    const tableLines = outMatch[1]!
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l.startsWith("|"));
    if (tableLines.length < 3) continue;

    const columns = splitMarkdownTableRow(tableLines[0]!);
    // Skip header (0) and separator (1)
    const rows = tableLines.slice(2).map(splitMarkdownTableRow);

    const afterOut = rest
      .slice(outMatch.index + outMatch[0].length)
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");
    const beforeRun = rest
      .slice(0, rest.indexOf("<!-- run"))
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join(" ");
    const note = afterOut || beforeRun || null;

    tables.push({ name, columns, rows, note });
  }

  return tables;
}

/**
 * Detects which sample tables are queried by SQL code blocks in an entry, preserving the order
 * of first appearance. Ignores SQL line comments and single-quoted string literals so words
 * inside strings (like `'The players were running fast'`) never false-match.
 */
export function extractUsedSampleTables(
  bodyMd: string,
  knownTables: ReadonlyMap<string, DictionarySampleTable>,
): DictionarySampleTable[] {
  const seen = new Set<string>();
  const used: DictionarySampleTable[] = [];

  for (const block of bodyMd.matchAll(/```sql\n([\s\S]*?)\n```/g)) {
    const cleaned = block[1]!
      .replace(/--[^\n]*/g, " ")
      .replace(/'(?:''|[^'])*'/g, "''");
    for (const ref of cleaned.matchAll(/\b(?:FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_]*)/gi)) {
      const tableName = ref[1]!.toLowerCase();
      if (seen.has(tableName)) continue;
      const table = knownTables.get(tableName);
      if (table) {
        seen.add(tableName);
        used.push(table);
      }
    }
  }

  return used;
}

/** Minimal frontmatter reader: `key: value` lines, and `[a, b]` or `[a, "b"]` lists. */
export function parseDictionaryEntry(fileName: string, raw: string): DictionaryEntry {
  const text = raw.replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!match) throw new Error(`${fileName}: missing frontmatter`);
  const fields = new Map<string, string>();
  for (const line of match[1]!.split("\n")) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    fields.set(line.slice(0, idx).trim(), line.slice(idx + 1).trim().replace(/^"(.*)"$/, "$1"));
  }
  const required = (key: string): string => {
    const v = fields.get(key);
    if (!v) throw new Error(`${fileName}: missing "${key}" in frontmatter`);
    return v;
  };
  const name = required("name");
  const aliasesRaw = fields.get("aliases") ?? "";
  const aliases = aliasesRaw.startsWith("[")
    ? aliasesRaw
        .slice(1, -1)
        .split(",")
        .map((a) => a.trim().replace(/^"(.*)"$/, "$1"))
        .filter(Boolean)
    : [];
  return {
    slug: dictionarySlug(name),
    name,
    group: required("group"),
    worksIn: required("works_in"),
    from: fields.get("from") ?? null,
    summary: required("summary"),
    aliases,
    bodyMd: text.slice(match[0].length).trim(),
    sampleTables: [],
  };
}

function groupRank(group: string): number {
  const i = DICTIONARY_GROUP_ORDER.indexOf(group);
  return i === -1 ? DICTIONARY_GROUP_ORDER.length : i;
}

export async function loadDictionary(dir: string): Promise<DictionaryEntry[]> {
  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md"));
  } catch {
    return [];
  }
  const entries = await Promise.all(
    files.map(async (f) => parseDictionaryEntry(f, await fs.readFile(path.join(dir, f), "utf8"))),
  );

  const sampleEntry = entries.find((e) => e.slug === "sample-tables");
  if (sampleEntry) {
    const knownTables = new Map(
      parseSampleTables(sampleEntry.bodyMd).map((table) => [table.name.toLowerCase(), table]),
    );
    for (const entry of entries) {
      entry.sampleTables =
        entry.slug === "sample-tables" ? [] : extractUsedSampleTables(entry.bodyMd, knownTables);
    }
  }

  return entries.sort(
    (a, b) =>
      groupRank(a.group) - groupRank(b.group) ||
      a.group.localeCompare(b.group) ||
      a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
}
