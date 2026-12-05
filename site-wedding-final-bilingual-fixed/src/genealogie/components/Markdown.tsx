import type { ReactNode } from "react";

// Petit rendu Markdown pour les rapports de recherche : titres, listes, tableaux, gras, code et liens.
// Le texte n'est jamais injecté comme HTML.

const INLINE = /(\*\*[^*]+\*\*)|(`[^`]+`)|(\[[^\]]+\]\(https?:\/\/[^)\s]+\))|(https?:\/\/[^\s)]+)/g;

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

const ext = (url: string, label: ReactNode, key: number) => (
  <a key={key} href={url} target="_blank" rel="noopener noreferrer" title={url}>
    {label}
  </a>
);

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (m[1]) out.push(<strong key={k++}>{inline(t.slice(2, -2))}</strong>);
    else if (m[2]) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else if (m[3]) {
      const mm = /^\[([^\]]+)\]\((.+)\)$/.exec(t)!;
      out.push(ext(mm[2], mm[1], k++));
    } else {
      // Ponctuation finale hors du lien.
      const url = t.replace(/[.,;:]+$/, "");
      out.push(ext(url, `${host(url)} ↗`, k++));
      if (url.length < t.length) out.push(t.slice(url.length));
    }
    last = m.index! + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LIST = /^(\s*)(?:[-*]|\d+\.)\s+(.*)$/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export default function Markdown({ text }: { text: string }) {
  const lines = text.split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const Tag = (["h1", "h2", "h3", "h3"] as const)[h[1].length - 1];
      blocks.push(<Tag key={k++}>{inline(h[2])}</Tag>);
      i++;
      continue;
    }
    if (/^-{3,}\s*$/.test(line)) {
      blocks.push(<hr key={k++} />);
      i++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(cells(lines[i]));
        i++;
      }
      const [head, ...body] = rows;
      blocks.push(
        <div key={k++} className="overflow-x-auto">
          <table>
            <thead>
              <tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {body.map((r, j) => (
                <tr key={j}>{r.map((c, n) => <td key={n}>{inline(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (LIST.test(line)) {
      const items: { depth: number; text: string }[] = [];
      while (i < lines.length && lines[i].trim() && (LIST.test(lines[i]) || /^\s+\S/.test(lines[i]))) {
        const m = LIST.exec(lines[i]);
        if (m) items.push({ depth: Math.floor(m[1].length / 2), text: m[2] });
        else items[items.length - 1].text += ` ${lines[i].trim()}`;
        i++;
      }
      blocks.push(
        <ul key={k++}>
          {items.map((it, j) => (
            <li key={j} style={{ marginLeft: `${1.2 + it.depth * 1.3}rem` }}>
              {inline(it.text)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||-{3,}\s*$)/.test(lines[i]) && !LIST.test(lines[i])) para.push(lines[i++].trim());
    if (!para.length) para.push(lines[i++].trim());
    blocks.push(<p key={k++}>{inline(para.join(" "))}</p>);
  }
  return <div className="g-md">{blocks}</div>;
}
