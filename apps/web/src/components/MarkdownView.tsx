import React from "react";

/**
 * Lightweight, safe Markdown renderer for problem statements, constraints, explanations and the dictionary.
 * Supports headings, paragraphs, bullet lists, tables, fenced code blocks, inline code, and bold/italic text.
 * HTML comments (`<!-- ... -->` lines) are skipped. `[[Wiki links]]` are rendered with `renderWikiLink`
 * when it is given, and as plain text otherwise.
 */
export type WikiLinkRenderer = (target: string, label: string) => React.ReactNode;

export function MarkdownView({
  content,
  className = "",
  renderWikiLink,
}: {
  content: string;
  className?: string;
  renderWikiLink?: WikiLinkRenderer;
}) {
  const blocks = parseBlocks(content);
  const inline = (text: string) => renderInline(text, renderWikiLink);

  return (
    <div className={`space-y-3 text-sm leading-relaxed text-[var(--text-primary)] ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === "code") {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 font-mono text-xs leading-5 text-[var(--text-primary)]"
            >
              <code>{block.text}</code>
            </pre>
          );
        }
        if (block.type === "heading") {
          return (
            <h3 key={idx} className="pt-1 text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {inline(block.text)}
            </h3>
          );
        }
        if (block.type === "list") {
          return (
            <ul key={idx} className="list-disc space-y-1.5 pl-5 text-[var(--text-secondary)]">
              {block.items.map((item, i) => (
                <li key={i}>{inline(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "table") {
          return (
            <div key={idx} className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-[var(--bg-elevated)]">
                  <tr>
                    {block.header.map((cell, i) => (
                      <th
                        key={i}
                        className="border-b border-[var(--border-subtle)] px-3 py-1.5 text-left font-semibold text-[var(--text-primary)]"
                      >
                        {inline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r} className="border-t border-[var(--border-subtle)] first:border-t-0">
                      {row.map((cell, c) => (
                        <td key={c} className="px-3 py-1.5 align-top text-[var(--text-secondary)]">
                          {inline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return (
          <p key={idx} className="text-[var(--text-secondary)]">
            {inline(block.text)}
          </p>
        );
      })}
    </div>
  );
}

type Block =
  | { type: "code"; text: string }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "heading"; text: string }
  | { type: "list"; items: string[] }
  | { type: "paragraph"; text: string };

function parseBlocks(md: string): Block[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) {
      i++;
      continue;
    }

    if (line.trim().startsWith("<!--")) {
      while (i < lines.length && !lines[i]!.includes("-->")) i++;
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const header = splitTableRow(line);
      i += 2; // header + separator
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) {
        rows.push(splitTableRow(lines[i]!));
        i++;
      }
      blocks.push({ type: "table", header, rows });
      continue;
    }

    if (line.trim().startsWith("```")) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith("```")) {
        codeLines.push(lines[i]!);
        i++;
      }
      i++; // closing fence
      blocks.push({ type: "code", text: codeLines.join("\n") });
      continue;
    }

    const headingMatch = /^#{1,4}\s+(.+)$/.exec(line.trim());
    if (headingMatch) {
      blocks.push({ type: "heading", text: headingMatch[1]! });
      i++;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]!) || /^\s*\d+\.\s+/.test(lines[i]!))) {
        items.push(lines[i]!.replace(/^\s*(?:[-*]|\d+\.)\s+/, ""));
        i++;
      }
      blocks.push({ type: "list", items });
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i]!.trim() !== "" &&
      !lines[i]!.trim().startsWith("```") &&
      !/^#{1,4}\s+/.test(lines[i]!.trim()) &&
      !/^\s*[-*]\s+/.test(lines[i]!) &&
      !lines[i]!.trim().startsWith("<!--") &&
      !isTableStart(lines, i)
    ) {
      paraLines.push(lines[i]!);
      i++;
    }
    blocks.push({ type: "paragraph", text: paraLines.join(" ") });
  }

  return blocks;
}

const TABLE_SEPARATOR = /^\|?(\s*:?-{3,}:?\s*\|)+\s*:?-*:?\s*$/;

function isTableStart(lines: string[], i: number): boolean {
  const line = lines[i]?.trim() ?? "";
  const next = lines[i + 1]?.trim() ?? "";
  return line.startsWith("|") && TABLE_SEPARATOR.test(next);
}

/** Split `| a | b |` into cells. `\|` and pipes inside `code` stay part of the cell. */
function splitTableRow(line: string): string[] {
  const cells: string[] = [];
  let current = "";
  let inCode = false;
  const text = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (let k = 0; k < text.length; k++) {
    const ch = text[k]!;
    if (ch === "\\" && text[k + 1] === "|") {
      current += "|";
      k++;
      continue;
    }
    if (ch === "`") inCode = !inCode;
    if (ch === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function renderInline(text: string, renderWikiLink?: WikiLinkRenderer): React.ReactNode[] {
  const tokenRe = /(`[^`]+`|\[\[[^\]]+\]\]|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(tokenRe);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[12px] text-[var(--text-primary)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("[[") && part.endsWith("]]")) {
      const [target, label] = part.slice(2, -2).split("|");
      const shown = (label ?? target ?? "").trim();
      return (
        <React.Fragment key={idx}>
          {renderWikiLink ? renderWikiLink((target ?? "").trim(), shown) : shown}
        </React.Fragment>
      );
    }
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-semibold text-[var(--text-primary)]">
          {renderInline(part.slice(2, -2), renderWikiLink)}
        </strong>
      );
    }
    if (part.startsWith("*") && part.endsWith("*")) {
      return (
        <em key={idx} className="italic">
          {renderInline(part.slice(1, -1), renderWikiLink)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
