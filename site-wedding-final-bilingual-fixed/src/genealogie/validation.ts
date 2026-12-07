import { createContext } from "react";
import type { Valides } from "./api";
import { fullName, mergeProposals } from "./model";
import type { GChange, GConfidence, GLink, GPerson, GTree, GVerifier } from "./types";

export const ValidationContext = createContext<{
  valides: Valides;
  busy: boolean;
  error: string | null;
  setValid: (key: string, valid: boolean) => void;
}>({ valides: {}, busy: false, error: null, setValid: () => {} });

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-");

/**
 * Donne à chaque proposition une clé qui survit à un nouveau calcul des recherches :
 * les identifiants des personnes ajoutées changent, pas leur place dans l'arbre ni leur nom.
 */
export function withKeys(tree: GTree, v: GVerifier): GVerifier {
  const out: GVerifier = structuredClone(v);
  const added = new Map(out.additions.map((a) => [a.person.id, a]));
  const slot = (id: number): string => {
    const a = added.get(id);
    return a ? `${slot(a.child)}${a.person.sex}` : `${id}:`;
  };
  const keyOf = (id: number) => `a:${slot(id)}:${slug(fullName(added.get(id)!.person))}`;
  for (const a of out.additions) {
    const p = a.person.proposal!;
    p.key = keyOf(a.person.id);
    const of = added.get(a.child)?.person ?? tree.persons[a.child];
    const role = a.person.sex === "F" ? "mère" : a.person.sex === "M" ? "père" : "parent";
    if (of) p.what = `Ajouter ${fullName(a.person)} à l'arbre comme ${role} de ${fullName(of)}`;
    const child = added.get(a.child);
    if (child) p.needs = [{ key: keyOf(a.child), name: fullName(child.person) }];
  }
  for (const c of out.changes) c.key = `c:${c.id}:${slug(c.field)}:${slug(c.new)}`;
  for (const r of out.removals) r.key = `s:${r.id}:${slug(tree.persons[r.id] ? fullName(tree.persons[r.id]) : "")}`;
  // Un rattachement peut relier des personnes elles-mêmes ajoutées : il faut les valider d'abord.
  const stable = (id: number) => (added.has(id) ? keyOf(id) : String(id));
  for (const l of out.parentLinks) {
    l.key = `l:${stable(l.child)}:${l.parents.map(stable).join("-")}`;
    l.needs = [l.child, ...l.parents].filter((id) => added.has(id)).map((id) => ({ key: keyOf(id), name: fullName(added.get(id)!.person) }));
  }
  return out;
}

export interface Item {
  key: string;
  personId: number;
  name: string;
  what: string;
  confidence: GConfidence;
  source: string;
  links: GLink[];
  needs?: { key: string; name: string }[];
}

export function listItems(tree: GTree, v: GVerifier): Item[] {
  const added = new Map(v.additions.map((a) => [a.person.id, a.person]));
  const name = (id: number) => {
    const p = tree.persons[id] ?? added.get(id);
    return p ? fullName(p) : `fiche ${id}`;
  };
  return [
    ...v.additions.map(({ child, person }) => {
      const p = person.proposal!;
      return { key: p.key!, personId: person.id, name: fullName(person), what: p.what ?? `Ajouter comme parent de ${name(child)}`, confidence: p.confidence, source: p.source ?? "", links: p.links ?? [], needs: p.needs };
    }),
    ...v.changes.map((c) => ({ key: c.key!, personId: c.id, name: name(c.id), what: `${c.field} : ${c.old} → ${c.new}`, confidence: c.confidence, source: c.source, links: c.links })),
    ...v.removals.map((r) => ({ key: r.key!, personId: r.id, name: name(r.id), what: "Fiche à supprimer", confidence: r.confidence, source: r.source, links: r.links })),
    ...v.parentLinks.map((l) => ({ key: l.key!, personId: l.child, name: name(l.child), what: `Rattacher les parents : ${l.parents.map(name).join(" et ")}`, confidence: l.confidence, source: l.source, links: l.links, needs: l.needs })),
  ];
}

/** Annuler un ajout annule aussi les ancêtres validés qui passaient par lui. */
export function dependents(items: Item[], key: string): string[] {
  return [key, ...items.filter((i) => i.needs?.some((n) => n.key === key)).flatMap((i) => dependents(items, i.key))];
}

const clean = (s: string) => s.replace(/\s*\((?:à confirmer|lecture)[^)]*\)/gi, "").trim();
const yearOf = (s: string) => Number(/\b(1[0-9]{3}|20[0-9]{2})\b/.exec(s)?.[1]) || undefined;
const jour = (iso: string) => new Date(iso).toLocaleDateString("fr-FR");

function applyChange(p: GPerson, c: GChange, date: string) {
  const value = clean(c.new);
  if (c.field === "Prénom") p.first = value;
  else if (c.field === "Nom" || c.field === "Nom de naissance") p.last = value;
  else if (c.field === "Naissance" || c.field === "Décès" || c.field === "Mariage") {
    const e = p.events.find((x) => x.type === c.field);
    if (e) Object.assign(e, { date: value, place: undefined, year: yearOf(value) ?? e.year });
    else p.events.push({ type: c.field, date: value, year: yearOf(value) });
    if (c.field === "Naissance") {
      p.birthYear = yearOf(value) ?? p.birthYear;
      p.facts = p.facts.filter((f) => !/^Née? /.test(f));
    }
    if (c.field === "Décès") {
      p.deathYear = yearOf(value) ?? p.deathYear;
      p.facts = p.facts.filter((f) => !/^Décédée? /.test(f));
    }
  }
  p.notes.push(`Vérifié le ${jour(date)} — ${c.field} : ${value} (avant : ${c.old}).\n${c.source}`);
}

/**
 * L'arbre avec les propositions validées à la main. L'arbre d'origine n'est pas touché :
 * annuler une validation suffit à revenir en arrière.
 */
export function applyValidated(tree: GTree, v: GVerifier, valides: Valides): GTree {
  // Un ancêtre ajouté n'entre que si toute la chaîne jusqu'à l'arbre est validée.
  const ok = new Set<string>();
  const pending = v.additions.filter((a) => valides[a.person.proposal!.key!]);
  const additions: GVerifier["additions"] = [];
  for (let grew = true; grew; ) {
    grew = false;
    for (const a of pending) {
      const { key, needs } = a.person.proposal!;
      if (ok.has(key!) || needs?.some((n) => !ok.has(n.key))) continue;
      ok.add(key!);
      additions.push(a);
      grew = true;
    }
  }
  const out = mergeProposals(tree, {
    ...v,
    additions,
    parentLinks: v.parentLinks.filter((l) => valides[l.key!]),
    changes: [],
    removals: [],
  });
  const P = out.persons;
  for (const p of Object.values(P)) {
    const proposal = p.proposal;
    if (!proposal) continue;
    if (proposal.kind === "ajout") p.notes = [...p.notes, `Ajouté après vérification le ${jour(valides[proposal.key!])}.\n${proposal.source ?? ""}`];
    delete p.proposal;
  }
  for (const c of v.changes) if (valides[c.key!] && P[c.id]) applyChange(P[c.id], c, valides[c.key!]);

  const gone = new Set(v.removals.filter((r) => valides[r.key!]).map((r) => r.id));
  if (gone.size) {
    for (const id of gone) delete P[id];
    for (const p of Object.values(P)) {
      p.parents = p.parents.filter((i) => !gone.has(i));
      p.siblings = p.siblings.filter((i) => !gone.has(i));
      p.unions = p.unions.map((u) => ({ ...u, spouse: u.spouse != null && gone.has(u.spouse) ? null : u.spouse, children: u.children.filter((i) => !gone.has(i)) }));
    }
  }
  return out;
}

/** Ce qui reste à vérifier. */
export const remaining = (v: GVerifier, valides: Valides): GVerifier => ({
  ...v,
  additions: v.additions.filter((a) => !valides[a.person.proposal!.key!]),
  changes: v.changes.filter((c) => !valides[c.key!]),
  removals: v.removals.filter((r) => !valides[r.key!]),
  parentLinks: v.parentLinks.filter((l) => !valides[l.key!]),
});
