import { useEffect, useMemo, useState } from "react";
import { hierarchy, tree as d3tree } from "d3-hierarchy";
import type { GPerson } from "../types";
import type { Family } from "../model";
import ZoomCanvas from "../components/ZoomCanvas";
import PersonNode, { NODE_H, NODE_W } from "../components/PersonNode";

interface Item {
  p: GPerson;
  hasKids: boolean;
  open: boolean;
  children?: Item[];
}

interface Props {
  fam: Family;
  focus: GPerson;
  mode: "descendants" | "ancestors";
  onSelect: (id: number) => void;
}

const COL = NODE_W + 90;

/** Arbre horizontal à déplier : descendance (vers la droite) ou ascendance (vers la gauche). */
export default function FreeTree({ fam, focus, mode, onSelect }: Props) {
  const [open, setOpen] = useState<Set<string>>(new Set());

  const next = (p: GPerson) =>
    mode === "descendants" ? fam.children(p) : ([fam.father(p), fam.mother(p)].filter(Boolean) as GPerson[]);

  // À chaque nouvelle personne : trois générations ouvertes.
  useEffect(() => {
    const s = new Set<string>();
    const walk = (p: GPerson, path: string, d: number, seen: Set<number>) => {
      if (d >= 3 || seen.has(p.id)) return;
      seen.add(p.id);
      s.add(path);
      next(p).forEach((c) => walk(c, `${path}/${c.id}`, d + 1, seen));
    };
    walk(focus, `${focus.id}`, 0, new Set());
    setOpen(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus.id, mode]);

  const layout = useMemo(() => {
    const build = (p: GPerson, path: string, seen: Set<number>): Item => {
      const kids = next(p).filter((c) => !seen.has(c.id));
      const isOpen = open.has(path);
      const s2 = new Set(seen).add(p.id);
      return {
        p,
        hasKids: kids.length > 0,
        open: isOpen,
        children: isOpen && kids.length ? kids.map((c) => build(c, `${path}/${c.id}`, s2)) : undefined,
        // @ts-expect-error champ technique, gardé pour le dépliage
        path,
      };
    };
    const root = d3tree<Item>().nodeSize([NODE_H + 18, COL])(hierarchy(build(focus, `${focus.id}`, new Set())));
    const dir = mode === "descendants" ? 1 : -1;
    const nodes = root.descendants().map((n) => ({ n, x: n.y * dir, y: n.x }));
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const bounds = {
      x: Math.min(...xs) - NODE_W / 2 - 40,
      y: Math.min(...ys) - NODE_H / 2 - 20,
      width: Math.max(...xs) - Math.min(...xs) + NODE_W + 80,
      height: Math.max(...ys) - Math.min(...ys) + NODE_H + 40,
    };
    const links = root.links().map((l) => {
      const x1 = l.source.y * dir + (dir * NODE_W) / 2;
      const x2 = l.target.y * dir - (dir * NODE_W) / 2;
      const mx = (x1 + x2) / 2;
      return `M${x1},${l.source.x}C${mx},${l.source.x} ${mx},${l.target.x} ${x2},${l.target.x}`;
    });
    return { nodes, links, bounds, dir };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fam, focus, open, mode]);

  const toggle = (path: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(path)) n.delete(path);
      else n.add(path);
      return n;
    });

  return (
    <ZoomCanvas bounds={layout.bounds} focus={{ x: 0, y: 0 }} resetKey={`t-${focus.id}-${mode}-${open.size ? 1 : 0}`}>
      {layout.links.map((d, i) => (
        <path key={i} d={d} className="g-link is-strong" />
      ))}
      {layout.nodes.map(({ n, x, y }) => {
        // @ts-expect-error champ technique
        const path: string = n.data.path;
        const spouses = mode === "descendants" ? fam.spouses(n.data.p) : [];
        return (
          <g key={path}>
            <PersonNode
              p={n.data.p}
              x={x}
              y={y}
              focus={n.data.p.id === focus.id}
              sub={spouses.length ? `${n.data.p.birthYear ?? ""}${n.data.p.deathYear ? `–${n.data.p.deathYear}` : ""} · ∞ ${spouses.map((s) => s.first.split(" ")[0] + " " + s.last).join(", ")}` : undefined}
              onSelect={onSelect}
            />
            {n.data.hasKids && (
              <g transform={`translate(${x + (layout.dir * NODE_W) / 2 + layout.dir * 14},${y})`} onClick={() => toggle(path)} style={{ cursor: "pointer" }}>
                <circle r={11} fill="#0b1020" stroke="#d6b878" strokeWidth={1.5} />
                <text textAnchor="middle" dy="0.35em" fill="#d6b878" style={{ fontSize: 14, fontWeight: 600 }}>
                  {n.data.open ? "–" : "+"}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </ZoomCanvas>
  );
}
