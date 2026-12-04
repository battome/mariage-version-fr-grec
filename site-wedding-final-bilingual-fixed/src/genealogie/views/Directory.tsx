import { useMemo, useState } from "react";
import type { GPerson } from "../types";
import { fullName, matches, years, type Family } from "../model";
import { Avatar } from "../components/PersonNode";

interface Props {
  fam: Family;
  query: string;
  onSelect: (id: number) => void;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

/** Répertoire de toute la famille, par nom de famille. */
export default function Directory({ fam, query, onSelect }: Props) {
  const [letter, setLetter] = useState<string | null>(null);

  const people = useMemo(() => fam.all().filter((p) => !query || matches(p, query)), [fam, query]);

  const groups = useMemo(() => {
    const m = new Map<string, GPerson[]>();
    for (const p of people) {
      const k = norm(p.last || "?");
      if (letter && !k.startsWith(letter)) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(p);
    }
    for (const list of m.values()) list.sort((a, b) => (a.birthYear ?? 9999) - (b.birthYear ?? 9999));
    // Les fiches sans nom (« ? ? », conjoints inconnus) passent en dernier.
    return [...m.entries()].sort((a, b) => (a[0] === "?") !== (b[0] === "?") ? (a[0] === "?" ? 1 : -1) : a[0].localeCompare(b[0]));
  }, [people, letter]);

  const letters = useMemo(() => [...new Set(fam.all().map((p) => norm(p.last || "?")[0]))].filter((l) => /[A-Z]/.test(l)).sort(), [fam]);

  return (
    <div className="g-scroll h-full overflow-y-auto px-4 pb-16 pt-4 md:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="mb-6 flex flex-wrap gap-1.5">
          <button className="g-btn" aria-pressed={letter === null} onClick={() => setLetter(null)}>
            Tous · {people.length}
          </button>
          {letters.map((l) => (
            <button key={l} className="g-btn !px-3" aria-pressed={letter === l} onClick={() => setLetter(letter === l ? null : l)}>
              {l}
            </button>
          ))}
        </div>
        {groups.map(([name, list]) => (
          <section key={name} className="mb-8">
            <h3 className="g-display mb-3 flex items-baseline gap-3 border-b border-[var(--g-line)] pb-2 text-2xl text-[var(--g-gold-soft)]">
              {name === "?" ? "Personnes non identifiées" : list[0].last || "Nom inconnu"}
              <span className="g-accent text-base text-[var(--g-cream-dim)]">{list.length}</span>
            </h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => {
                const birth = p.events.find((e) => /naissance|baptême/i.test(e.type));
                return (
                  <button
                    key={p.id}
                    onClick={() => onSelect(p.id)}
                    className={`g-node !h-auto text-left ${p.sex === "M" ? "is-m" : p.sex === "F" ? "is-f" : ""}`}
                  >
                    <Avatar p={p} size={46} />
                    <div className="min-w-0">
                      <div className="g-node-name">{fullName(p)}</div>
                      <div className="g-node-sub">
                        {years(p)}
                        {birth?.place ? ` · ${birth.place}` : ""}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        {!groups.length && <p className="g-accent mt-10 text-center text-xl text-[var(--g-cream-dim)]">Personne ne correspond à cette recherche.</p>}
      </div>
    </div>
  );
}
