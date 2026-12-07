import type { Family } from "./model";
import type { GPerson } from "./types";

/** Pour chaque personne atteinte depuis `start`, le plus court chemin (start compris). */
function walk(fam: Family, start: number, next: (p: GPerson) => number[]) {
  const paths = new Map<number, number[]>([[start, [start]]]);
  const queue = [start];
  while (queue.length) {
    const id = queue.shift()!;
    const p = fam.get(id);
    if (!p) continue;
    for (const n of next(p)) {
      if (!fam.get(n) || paths.has(n)) continue;
      paths.set(n, [...paths.get(id)!, n]);
      queue.push(n);
    }
  }
  return paths;
}

const up = (p: GPerson) => p.parents;
const down = (p: GPerson) => p.unions.flatMap((u) => u.children);

export interface Kinship {
  /** L'ancêtre commun le plus proche, et son conjoint s'il est lui aussi commun. */
  couple: number[];
  /** Les deux descendances, de l'enfant de l'ancêtre jusqu'à chacune des deux personnes. */
  chains: [number[], number[]];
  /** Quand leurs descendants se sont mariés : la suite des deux chemins et leur enfant commun. */
  reunion?: { chains: [number[], number[]]; child: number };
}

/** Le plus petit total de générations parmi les personnes présentes des deux côtés ; à égalité, la préférée. */
function nearest(a: Map<number, number[]>, b: Map<number, number[]>, prefer: (id: number) => boolean = () => false) {
  let best: { id: number; size: number } | undefined;
  for (const [id, path] of a) {
    const other = b.get(id);
    if (!other) continue;
    const size = path.length + other.length - (prefer(id) ? 0.5 : 0);
    if (!best || size < best.size) best = { id, size };
  }
  return best?.id;
}

/** Le lien entre deux personnes qui ont un ancêtre commun sans descendre l'une de l'autre. */
export function kinship(fam: Family, a: number, b: number): Kinship | null {
  const upA = walk(fam, a, up);
  const upB = walk(fam, b, up);
  if (a === b || upA.has(b) || upB.has(a)) return null;
  const top = nearest(upA, upB);
  if (top == null) return null;
  const spouse = fam
    .get(top)!
    .unions.map((u) => u.spouse)
    .find((s) => s != null && upA.get(s)?.length === upA.get(top)!.length && upB.get(s)?.length === upB.get(top)!.length);
  const chain = (m: Map<number, number[]>) => m.get(top)!.slice(0, -1).reverse();
  const out: Kinship = { couple: spouse != null ? [top, spouse] : [top], chains: [chain(upA), chain(upB)] };

  const downA = walk(fam, a, down);
  const downB = walk(fam, b, down);
  // Parmi des frères et sœurs, celui de la lignée directe (numéro Sosa).
  const child = nearest(downA, downB, (id) => Boolean(fam.get(id)?.sosa));
  if (child != null && child !== a && child !== b) {
    out.reunion = { chains: [downA.get(child)!.slice(1, -1), downB.get(child)!.slice(1, -1)], child };
  }
  return out;
}

const surname = (p: GPerson) => p.last.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toUpperCase();

/**
 * Les porteurs du même nom reliés à p par un ancêtre commun (hors parents directs et fratrie).
 * Quand une personne et son descendant répondent tous deux, seul le descendant est gardé.
 */
export function namesakes(fam: Family, p: GPerson): { person: GPerson; link: Kinship }[] {
  const name = surname(p);
  if (!name || name === "?") return [];
  const found = fam
    .all()
    .filter((q) => q.id !== p.id && surname(q) === name)
    .map((person) => ({ person, link: kinship(fam, p.id, person.id) }))
    .filter((x): x is { person: GPerson; link: Kinship } => x.link != null && x.link.chains.some((c) => c.length > 1));
  const ids = new Set(found.map((x) => x.person.id));
  return found.filter((x) => ![...walk(fam, x.person.id, down).keys()].some((id) => id !== x.person.id && ids.has(id)));
}
