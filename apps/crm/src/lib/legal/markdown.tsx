import type { ReactNode } from "react";

/**
 * Minimálny renderer Markdownu pre právne dokumenty (docs/legal/*.md): nadpisy, odseky, odrážky,
 * tabuľky, vodorovné čiary a inline **tučné**, `kód`, [odkaz](url). Žiadny HTML vstup sa neinterpretuje,
 * všetko ide cez React (escapovanie), takže dokument nemôže vložiť značky ani skripty.
 */

const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g;

function safeHref(href: string): string | null {
  return /^(https?:\/\/|\/|mailto:)/i.test(href) ? href : null;
}

export function renderInline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={i} className="rounded bg-slate-800 px-1 py-0.5 text-xs text-cyan-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part);
    if (link) {
      const href = safeHref(link[2]);
      return href ? (
        <a key={i} href={href} className="text-cyan-300 underline">
          {link[1]}
        </a>
      ) : (
        link[1]
      );
    }
    return part;
  });
}

type Block =
  | { kind: "h"; level: 1 | 2 | 3; text: string }
  | { kind: "hr" }
  | { kind: "table"; rows: string[][] }
  | { kind: "lines"; lines: { bullet: boolean; text: string }[] };

const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const chunks = source.replace(/\r\n/g, "\n").split(/\n{2,}/);
  for (const chunk of chunks) {
    const lines = chunk.split("\n").filter((line) => line.trim() !== "");
    if (lines.length === 0) continue;
    const first = lines[0].trim();

    if (/^-{3,}$/.test(first) && lines.length === 1) {
      blocks.push({ kind: "hr" });
      continue;
    }
    const heading = /^(#{1,3})\s+(.*)$/.exec(first);
    if (heading && lines.length === 1) {
      blocks.push({ kind: "h", level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      continue;
    }
    if (lines.every((line) => line.trim().startsWith("|"))) {
      const rows = lines.filter((line) => !/^\|\s*:?-{3,}/.test(line.trim())).map(splitRow);
      blocks.push({ kind: "table", rows });
      continue;
    }
    blocks.push({
      kind: "lines",
      lines: lines.map((line) => {
        const bullet = /^\s*-\s+/.test(line);
        return { bullet, text: line.replace(/^\s*-\s+/, "").trim() };
      }),
    });
  }
  return blocks;
}

function LinesBlock({ lines }: { lines: { bullet: boolean; text: string }[] }) {
  const out: ReactNode[] = [];
  let list: string[] = [];
  const flushList = () => {
    if (list.length === 0) return;
    out.push(
      <ul key={`ul-${out.length}`} className="mt-2 list-none space-y-1 pl-4">
        {list.map((item, i) => (
          <li key={i}>{renderInline(item)}</li>
        ))}
      </ul>,
    );
    list = [];
  };
  let text: string[] = [];
  const flushText = () => {
    if (text.length === 0) return;
    out.push(
      <p key={`p-${out.length}`} className="mt-2">
        {text.flatMap((line, i) => (i === 0 ? renderInline(line) : [<br key={`br-${i}`} />, ...renderInline(line)]))}
      </p>,
    );
    text = [];
  };
  for (const line of lines) {
    if (line.bullet) {
      flushText();
      list.push(line.text);
    } else {
      flushList();
      text.push(line.text);
    }
  }
  flushText();
  flushList();
  return <>{out}</>;
}

export function LegalMarkdown({ source, skipTitle = true }: { source: string; skipTitle?: boolean }) {
  const blocks = parseBlocks(source);
  const titleIndex = skipTitle ? blocks.findIndex((b) => b.kind === "h" && b.level === 1) : -1;
  return (
    <div className="space-y-1 text-sm leading-relaxed text-slate-300">
      {blocks.map((block, i) => {
        if (block.kind === "h") {
          if (i === titleIndex) return null;
          if (block.level === 1) return <h2 key={i} className="mt-6 text-xl font-bold text-white">{block.text}</h2>;
          if (block.level === 2) {
            return (
              <h2 key={i} className="mt-8 text-lg font-semibold text-white">
                {block.text}
              </h2>
            );
          }
          return (
            <h3 key={i} className="mt-6 text-base font-semibold text-cyan-200">
              {block.text}
            </h3>
          );
        }
        if (block.kind === "hr") return <hr key={i} className="my-4 border-slate-700" />;
        if (block.kind === "table") {
          const [head, ...rows] = block.rows;
          return (
            <div key={i} className="mt-3 overflow-x-auto rounded-lg border border-slate-700">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-slate-400">
                  <tr>
                    {head.map((cell, c) => (
                      <th key={c} className="px-3 py-2 font-semibold">
                        {renderInline(cell)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, r) => (
                    <tr key={r} className="border-t border-slate-800">
                      {row.map((cell, c) => (
                        <td key={c} className="px-3 py-2">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <LinesBlock key={i} lines={block.lines} />;
      })}
    </div>
  );
}
