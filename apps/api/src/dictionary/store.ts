import fs from "node:fs/promises";
import path from "node:path";

/**
 * SQL function dictionary. One Markdown file per entry in packages/curriculum/dictionary.
 * The same files are meant to be copied into Obsidian, so they use Obsidian conventions:
 * YAML frontmatter and [[wiki links]] between entries.
 */
export interface DictionaryEntry {
  slug: string;
  name: string;
  group: string;
  worksIn: string;
  from: string | null;
  summary: string;
  aliases: string[];
  bodyMd: string;
}

export type DictionaryEntrySummary = Omit<DictionaryEntry, "bodyMd">;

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
  return entries.sort(
    (a, b) =>
      groupRank(a.group) - groupRank(b.group) ||
      a.group.localeCompare(b.group) ||
      a.name.localeCompare(b.name, "en", { sensitivity: "base" }),
  );
}
