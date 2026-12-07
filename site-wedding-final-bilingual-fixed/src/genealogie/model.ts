import type { GChange, GConfidence, GPerson, GProposal, GTree, GVerifier } from "./types";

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

export const CONFIDENCE: Record<GConfidence, string> = {
  acte: "Acte lu",
  fort: "Preuve forte",
  moyen: "Preuve moyenne",
  faible: "Arbre tiers, non vérifié",
  conteste: "Contesté",
};

export const KIND: Record<GProposal["kind"], string> = {
  ajout: "Ajout proposé",
  modif: "Correction proposée",
  suppr: "Suppression proposée",
  lien: "Parents proposés",
};

/**
 * L'arbre tel qu'il serait si toutes les propositions étaient acceptées.
 * L'arbre d'origine n'est pas touché : chaque personne concernée porte un champ `proposal`.
 */
export function mergeProposals(tree: GTree, v: GVerifier): GTree {
  const out: GTree = structuredClone(tree);
  const P = out.persons;
  const touched = new Set<number>();

  for (const a of v.additions) {
    if (!P[a.child]) continue;
    P[a.person.id] = structuredClone(a.person);
    P[a.child].parents.push(a.person.id);
    touched.add(a.child);
  }
  for (const l of v.parentLinks) {
    const c = P[l.child];
    if (!c) continue;
    for (const id of l.parents) if (P[id] && !c.parents.includes(id)) c.parents.push(id);
    c.proposal = { kind: "lien", confidence: l.confidence, source: l.source, links: l.links, key: l.key };
    touched.add(l.child);
  }
  // Les nouveaux parents forment un couple, avec l'enfant rattaché.
  for (const id of touched) {
    const ps = P[id].parents.map((i) => P[i]).filter(Boolean);
    for (const p of ps) {
      const spouse = ps.find((q) => q !== p)?.id ?? null;
      const u = p.unions.find((x) => x.spouse === spouse);
      if (u) {
        if (!u.children.includes(id)) u.children.push(id);
      } else p.unions.push({ spouse, text: "", children: [id] });
    }
  }
  const byId = new Map<number, GChange[]>();
  for (const c of v.changes) if (P[c.id]) byId.set(c.id, [...(byId.get(c.id) ?? []), c]);
  for (const [id, changes] of byId) P[id].proposal = { kind: "modif", confidence: changes[0].confidence, changes };
  for (const r of v.removals) if (P[r.id]) P[r.id].proposal = { kind: "suppr", confidence: r.confidence, source: r.source, links: r.links, key: r.key };
  // Un parent à supprimer cède la place à celui qui le remplace : il passe en fin de liste.
  const gone = new Set(v.removals.map((r) => r.id));
  for (const p of Object.values(P)) if (p.parents.some((i) => gone.has(i))) p.parents.sort((a, b) => Number(gone.has(a)) - Number(gone.has(b)));
  return out;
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
