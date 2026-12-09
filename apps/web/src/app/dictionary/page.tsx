"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { BookOpen, Loader2, Search, X } from "lucide-react";
import { api } from "@/lib/api";
import type { DictionaryEntry, DictionaryEntrySummary } from "@/lib/types";
import { MarkdownView } from "@/components/MarkdownView";

function matches(entry: DictionaryEntrySummary, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [entry.name, entry.group, entry.summary, entry.worksIn, ...entry.aliases].some((s) =>
    s.toLowerCase().includes(needle),
  );
}

function DictionaryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedSlug = searchParams.get("e");

  const [entries, setEntries] = useState<DictionaryEntrySummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [entry, setEntry] = useState<DictionaryEntry | null>(null);
  const [loadingEntry, setLoadingEntry] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    api
      .getDictionary()
      .then((res) => setEntries(res.entries))
      .catch((err: unknown) => setListError(err instanceof Error ? err.message : "Failed to load the dictionary."))
      .finally(() => setLoadingList(false));
  }, []);

  const activeSlug = selectedSlug ?? entries[0]?.slug ?? null;

  useEffect(() => {
    if (!activeSlug) return;
    let cancelled = false;
    setLoadingEntry(true);
    api
      .getDictionaryEntry(activeSlug)
      .then((res) => {
        if (!cancelled) setEntry(res);
      })
      .catch(() => {
        if (!cancelled) setEntry(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingEntry(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeSlug]);

  // [[Name]] and [[Alias]] both resolve to an entry
  const slugByName = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of entries) {
      map.set(e.name.toLowerCase(), e.slug);
      for (const a of e.aliases) if (!map.has(a.toLowerCase())) map.set(a.toLowerCase(), e.slug);
    }
    return map;
  }, [entries]);

  const groups = useMemo(() => {
    const out: { group: string; items: DictionaryEntrySummary[] }[] = [];
    for (const e of entries.filter((x) => matches(x, q.trim()))) {
      const last = out[out.length - 1];
      if (last && last.group === e.group) last.items.push(e);
      else out.push({ group: e.group, items: [e] });
    }
    return out;
  }, [entries, q]);

  const shownCount = groups.reduce((n, g) => n + g.items.length, 0);

  const open = (slug: string) => {
    router.push(`/dictionary?e=${encodeURIComponent(slug)}`, { scroll: false });
    if (typeof window !== "undefined") window.scrollTo({ top: 0 });
  };

  const renderWikiLink = (target: string, label: string) => {
    const slug = slugByName.get(target.toLowerCase());
    if (!slug) return <span>{label}</span>;
    return (
      <Link
        href={`/dictionary?e=${encodeURIComponent(slug)}`}
        scroll={false}
        onClick={() => window.scrollTo({ top: 0 })}
        className="font-medium text-sky-600 underline decoration-sky-600/30 underline-offset-2 hover:decoration-sky-600 dark:text-sky-400"
      >
        {label}
      </Link>
    );
  };

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
      {/* Sidebar: search + grouped list */}
      <aside className="lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:w-72 lg:shrink-0 lg:overflow-y-auto">
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            SQL Dictionary
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search: COALESCE, dates, NULL…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-7 text-xs text-[var(--text-primary)] outline-none focus:border-sky-500"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {loadingList ? (
            <div className="flex items-center text-xs text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Loading…
            </div>
          ) : listError ? (
            <div className="text-xs text-rose-500">{listError}</div>
          ) : shownCount === 0 ? (
            <div className="text-xs text-[var(--text-muted)]">Nothing matches “{q}”.</div>
          ) : (
            <nav className="space-y-3">
              {groups.map((g) => (
                <div key={g.group}>
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {g.group}
                  </div>
                  <ul className="space-y-0.5">
                    {g.items.map((e) => (
                      <li key={e.slug}>
                        <button
                          type="button"
                          onClick={() => open(e.slug)}
                          title={e.summary}
                          className={`w-full rounded-md px-2 py-1 text-left text-xs transition-colors ${
                            e.slug === activeSlug
                              ? "bg-sky-500/10 font-semibold text-sky-700 dark:text-sky-300"
                              : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {e.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
          )}
        </div>
      </aside>

      {/* Entry */}
      <main className="min-w-0 flex-1">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 sm:p-6">
          {loadingEntry && !entry ? (
            <div className="flex items-center text-sm text-[var(--text-muted)]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading entry…
            </div>
          ) : !entry ? (
            <div className="text-sm text-[var(--text-muted)]">
              {loadingList ? "Loading…" : "Entry not found. Pick one from the list."}
            </div>
          ) : (
            <article className={`space-y-4 transition-opacity ${loadingEntry ? "opacity-60" : ""}`}>
              <header className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                  {entry.group}
                </div>
                <h1 className="font-mono text-xl font-semibold text-[var(--text-primary)]">{entry.name}</h1>
                <p className="text-sm text-[var(--text-secondary)]">{entry.summary}</p>
                <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                  <div>
                    <dt className="inline text-[var(--text-muted)]">Works in: </dt>
                    <dd className="inline text-[var(--text-primary)]">{entry.worksIn}</dd>
                  </div>
                  {entry.from && (
                    <div>
                      <dt className="inline text-[var(--text-muted)]">From: </dt>
                      <dd className="inline text-[var(--text-primary)]">{entry.from}</dd>
                    </div>
                  )}
                  {entry.aliases.length > 0 && (
                    <div>
                      <dt className="inline text-[var(--text-muted)]">Also covers: </dt>
                      <dd className="inline font-mono text-[var(--text-primary)]">{entry.aliases.join(", ")}</dd>
                    </div>
                  )}
                </dl>
              </header>
              <MarkdownView content={entry.bodyMd} renderWikiLink={renderWikiLink} />
            </article>
          )}
        </div>
      </main>
    </div>
  );
}

export default function DictionaryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] items-center justify-center text-xs text-[var(--text-muted)]">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading dictionary...
        </div>
      }
    >
      <DictionaryContent />
    </Suspense>
  );
}
