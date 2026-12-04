import type { GPerson, GTree } from "./types";

export const mediaUrl = (file?: string) => (file ? `/api/genealogie/media/${encodeURIComponent(file)}` : undefined);

/** Vignette 240 px, pour les cartes et les listes. */
export const thumbUrl = (file?: string) => (file ? `/api/genealogie/media/t_${encodeURIComponent(file)}` : undefined);

export const fullName = (p: GPerson) => `${p.first} ${p.last}`.trim();

// « vers 1644 » → « v. 1644 », « avant 1684 » → « av. 1684 », « après 1735 » → « ap. 1735 ».
const approx = (p: GPerson, re: RegExp, year?: number) => {
  if (!year) return undefined;
  const d = p.events.find((e) => re.test(e.type))?.date ?? "";
  const prefix = /^vers/.test(d) ? "v. " : /^avant/.test(d) ? "av. " : /^après/.test(d) ? "ap. " : "";
  return `${prefix}${year}`;
};

export const years = (p: GPerson) => {
  const b = approx(p, /naissance|baptême/i, p.birthYear);
  const d = approx(p, /décès|inhumation/i, p.deathYear);
  if (b && d) return `${b} – ${d}`;
  if (b) return `${b}`;
  if (d) return `† ${d}`;
  return "";
};

export class Family {
  constructor(public tree: GTree) {}

  get(id: number | null | undefined): GPerson | undefined {
    return id == null ? undefined : this.tree.persons[id];
  }

  all(): GPerson[] {
    return Object.values(this.tree.persons);
  }

  father(p: GPerson) {
    return p.parents.map((id) => this.get(id)).find((x) => x?.sex === "M") ?? this.get(p.parents[0]);
  }

  mother(p: GPerson) {
    const f = this.father(p);
    return p.parents.map((id) => this.get(id)).find((x) => x && x !== f);
  }

  spouses(p: GPerson): GPerson[] {
    return p.unions.map((u) => this.get(u.spouse)).filter(Boolean) as GPerson[];
  }

  children(p: GPerson): GPerson[] {
    const ids = [...new Set(p.unions.flatMap((u) => u.children))];
    return ids
      .map((id) => this.get(id))
      .filter(Boolean)
      .sort((a, b) => (a!.birthYear ?? 9999) - (b!.birthYear ?? 9999)) as GPerson[];
  }

  /** Nombre de générations d'ancêtres connues au-dessus de p (bornée). */
  ancestorDepth(p: GPerson, max = 30, seen = new Set<number>()): number {
    if (seen.has(p.id) || max <= 0) return 0;
    seen.add(p.id);
    const ps = p.parents.map((id) => this.get(id)).filter(Boolean) as GPerson[];
    return ps.length ? 1 + Math.max(...ps.map((x) => this.ancestorDepth(x, max - 1, seen))) : 0;
  }

  /** Lien de parenté le plus court entre deux personnes (parents, enfants, conjoints). */
  path(from: number, to: number): number[] | null {
    const prev = new Map<number, number>([[from, from]]);
    const queue = [from];
    while (queue.length) {
      const cur = queue.shift()!;
      if (cur === to) break;
      const p = this.get(cur);
      if (!p) continue;
      const next = [...p.parents, ...p.unions.flatMap((u) => [u.spouse, ...u.children])].filter(
        (x): x is number => x != null,
      );
      for (const n of next) if (!prev.has(n)) {
        prev.set(n, cur);
        queue.push(n);
      }
    }
    if (!prev.has(to)) return null;
    const out = [to];
    while (out[0] !== from) out.unshift(prev.get(out[0])!);
    return out;
  }
}

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const matches = (p: GPerson, q: string) => {
  const hay = strip(`${p.first} ${p.last} ${p.birthYear ?? ""} ${p.events.map((e) => e.place ?? "").join(" ")}`);
  return strip(q)
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
};
