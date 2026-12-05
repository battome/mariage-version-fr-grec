import { useMemo } from "react";
import { hierarchy, tree as d3tree, type HierarchyPointNode } from "d3-hierarchy";
import type { GPerson } from "../types";
import type { Family } from "../model";
import ZoomCanvas from "../components/ZoomCanvas";
import PersonNode, { NODE_H, NODE_W } from "../components/PersonNode";

interface Item {
  p: GPerson;
  children?: Item[];
}

const GAP_Y = 130;

const elbow = (x1: number, y1: number, x2: number, y2: number) => {
  const my = (y1 + y2) / 2;
  return `M${x1},${y1}V${my}H${x2}V${y2}`;
};

interface Props {
  fam: Family;
  focus: GPerson;
  up: number;
  down: number;
  onSelect: (id: number) => void;
}

/** Arbre vertical classique : ancêtres au-dessus, descendants en dessous de la personne choisie. */
export default function VerticalTree({ fam, focus, up, down, onSelect }: Props) {
  const layout = useMemo(() => {
    const ancestors = (p: GPerson, depth: number, seen: Set<number>): Item => {
      seen.add(p.id);
      if (depth >= up) return { p };
      const ps = [fam.father(p), fam.mother(p)].filter((x): x is GPerson => !!x && !seen.has(x.id));
      return { p, children: ps.length ? ps.map((x) => ancestors(x, depth + 1, seen)) : undefined };
    };
    const descendants = (p: GPerson, depth: number, seen: Set<number>): Item => {
      seen.add(p.id);
      if (depth >= down) return { p };
      const ks = fam.children(p).filter((x) => !seen.has(x.id));
      return { p, children: ks.length ? ks.map((x) => descendants(x, depth + 1, seen)) : undefined };
    };

    const mk = d3tree<Item>().nodeSize([NODE_W + 24, GAP_Y]).separation((a, b) => (a.parent === b.parent ? 1 : 1.12));
    const up_ = mk(hierarchy(ancestors(focus, 0, new Set())));
    const down_ = mk(hierarchy(descendants(focus, 0, new Set())));

    const spouses = fam.spouses(focus);
    // Les conjoints se placent à droite de la personne ; la descendance se décale d'autant pour rester centrée sous le couple.
    const shift = spouses.length ? (NODE_W + 30) / 2 : 0;

    const nodes: { p: GPerson; x: number; y: number; sub?: string }[] = [];
    const links: { d: string; strong?: boolean }[] = [];

    up_.each((n) => {
      if (n.depth > 0) nodes.push({ p: n.data.p, x: n.x, y: -n.y });
    });
    up_.links().forEach((l) => links.push({ d: elbow(l.target.x, -l.target.y + NODE_H / 2, l.source.x, -l.source.y - NODE_H / 2), strong: true }));

    nodes.push({ p: focus, x: 0, y: 0 });
    spouses.forEach((s, i) => {
      const u = focus.unions.find((x) => x.spouse === s.id);
      const married = u?.text.match(/(\d{4})/)?.[1];
      nodes.push({ p: s, x: (NODE_W + 30) * (i + 1), y: 0, sub: married ? `∞ ${married}` : undefined });
      links.push({ d: `M${(NODE_W + 30) * i + NODE_W / 2},0H${(NODE_W + 30) * (i + 1) - NODE_W / 2}`, strong: true });
    });

    down_.each((n: HierarchyPointNode<Item>) => {
      if (n.depth > 0) nodes.push({ p: n.data.p, x: n.x + shift, y: n.y });
    });
    down_.links().forEach((l) => {
      const sx = l.source.depth === 0 ? shift : l.source.x + shift;
      links.push({ d: elbow(sx, l.source.y + NODE_H / 2, l.target.x + shift, l.target.y - NODE_H / 2) });
    });

    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const bounds = {
      x: Math.min(...xs) - NODE_W / 2 - 20,
      y: Math.min(...ys) - NODE_H / 2 - 20,
      width: Math.max(...xs) - Math.min(...xs) + NODE_W + 40,
      height: Math.max(...ys) - Math.min(...ys) + NODE_H + 40,
    };
    return { nodes, links, bounds };
  }, [fam, focus, up, down]);

  return (
    <ZoomCanvas bounds={layout.bounds} focus={{ x: 0, y: 0 }} resetKey={`v-${focus.id}-${up}-${down}`}>
      {layout.links.map((l, i) => (
        <path key={i} d={l.d} className={`g-link ${l.strong ? "is-strong" : ""}`} />
      ))}
      {layout.nodes.map((n) => (
        <PersonNode key={`${n.p.id}-${n.x}-${n.y}`} p={n.p} x={n.x} y={n.y} sub={n.sub} focus={n.p.id === focus.id} onSelect={onSelect} />
      ))}
    </ZoomCanvas>
  );
}
