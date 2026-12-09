import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { DICTIONARY_GROUP_ORDER, dictionarySlug, loadDictionary, type DictionaryEntry } from "./store.js";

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
});
