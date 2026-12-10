import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  DICTIONARY_GROUP_ORDER,
  dictionarySlug,
  loadDictionary,
  parseSampleTables,
  type DictionaryEntry,
} from "./store.js";

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../packages/curriculum/dictionary");

let entries: DictionaryEntry[] = [];
beforeAll(async () => {
  entries = await loadDictionary(DIR);
});

describe("SQL dictionary", () => {
  it("loads every entry", () => {
    expect(entries.length).toBeGreaterThanOrEqual(70);
  });

  it("uses only known groups", () => {
    const unknown = entries.filter((e) => !DICTIONARY_GROUP_ORDER.includes(e.group)).map((e) => `${e.name}: ${e.group}`);
    expect(unknown).toEqual([]);
  });

  it("has unique slugs", () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const e of entries) {
      if (seen.has(e.slug)) dupes.push(`${e.name} / ${seen.get(e.slug)}`);
      seen.set(e.slug, e.name);
    }
    expect(dupes).toEqual([]);
  });

  it("every [[link]] points at an existing entry", () => {
    const names = new Set(entries.map((e) => e.name));
    const broken: string[] = [];
    for (const e of entries) {
      for (const m of e.bodyMd.matchAll(/\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/g)) {
        // In a table, Obsidian needs the alias pipe escaped: [[Target\|label]]
        const target = m[1]!.replace(/\\$/, "");
        if (!names.has(target)) broken.push(`${e.name} -> ${target}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("every example that is marked to run has its real output saved under it", () => {
    const missing = entries.filter((e) => {
      const runs = (e.bodyMd.match(/<!-- run(?::\s*\w+)? -->/g) ?? []).length;
      const outs = (e.bodyMd.match(/<!-- out -->/g) ?? []).length;
      return runs !== outs;
    });
    expect(missing.map((e) => e.name)).toEqual([]);
  });

  it("names are safe file names on Windows, Mac and in Obsidian", () => {
    const bad = entries.filter((e) => /[\\/:*?"<>|#^[\]]/.test(e.name)).map((e) => e.name);
    expect(bad).toEqual([]);
  });

  it("makes readable slugs", () => {
    expect(dictionarySlug("AND, OR and NOT")).toBe("and-or-and-not");
    expect(dictionarySlug("Window frames (ROWS and RANGE)")).toBe("window-frames-rows-and-range");
  });

  it("parses all 7 sample tables from Sample tables.md", () => {
    const sampleEntry = entries.find((e) => e.slug === "sample-tables");
    expect(sampleEntry).toBeDefined();
    const tables = parseSampleTables(sampleEntry!.bodyMd);
    expect(tables.map((t) => [t.name, t.rows.length])).toEqual([
      ["players", 6],
      ["teams", 3],
      ["orders", 6],
      ["staff", 5],
      ["daily_sales", 5],
      ["contacts", 3],
      ["products", 3],
    ]);
    expect(tables.every((t) => t.columns.length > 0 && Boolean(t.note))).toBe(true);
    // Backticks around a cell are Markdown code marks, not data; the extra spaces are kept
    const contacts = tables.find((t) => t.name === "contacts")!;
    expect(contacts.rows[0]![1]).toBe("'  ann SMITH '");
    // The note under products describes the single result shown, not two different ones
    expect(tables.find((t) => t.name === "products")!.note).not.toMatch(/two results/);
  });

  it("attaches only the input sample tables actually queried by each entry", () => {
    const bySlug = new Map(entries.map((e) => [e.slug, e]));
    expect(bySlug.get("self-join")?.sampleTables.map((t) => t.name)).toEqual(["staff", "daily_sales"]);
    expect(bySlug.get("left-join")?.sampleTables.map((t) => t.name)).toEqual(["teams", "players"]);
    expect(bySlug.get("how-ctes-work")?.sampleTables.map((t) => t.name)).toEqual(["orders", "staff", "players"]);
    // String literal "'The players were running fast'" must not falsely attach players
    expect(bySlug.get("full-text-search")?.sampleTables).toEqual([]);
    // Sample tables page itself does not duplicate its own tables
    expect(bySlug.get("sample-tables")?.sampleTables).toEqual([]);
    // Scalar-only entries have no input tables
    expect(bySlug.get("round")?.sampleTables).toEqual([]);
  });
});
