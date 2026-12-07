import { useContext, useMemo, useState } from "react";
import { ValidationContext, type Item } from "../validation";
import { CONFIDENCE } from "../model";
import type { GConfidence } from "../types";
import { Conf, Links } from "./ProposalBox";
import ValidateButton from "./ValidateButton";

const RANK: GConfidence[] = ["acte", "fort", "moyen", "conteste", "faible"];

/** Les propositions en liste : à valider, ou déjà confirmées. */
export default function ItemList({ items, confirmed, onOpen }: { items: Item[]; confirmed: boolean; onOpen: (id: number) => void }) {
  const { valides, error } = useContext(ValidationContext);
  const [filter, setFilter] = useState<GConfidence | null>(null);
  const [query, setQuery] = useState("");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => Boolean(valides[i.key]) === confirmed)
      .filter((i) => !filter || i.confidence === filter)
      .filter((i) => !q || `${i.name} ${i.what} ${i.source}`.toLowerCase().includes(q))
      .sort((a, b) =>
        confirmed ? valides[b.key].localeCompare(valides[a.key]) : RANK.indexOf(a.confidence) - RANK.indexOf(b.confidence),
      );
  }, [items, valides, confirmed, filter, query]);

  return (
    <div className="g-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5 md:px-10">
      <div className="mx-auto max-w-3xl">
        <p className="text-sm text-[var(--g-cream-dim)]">
          {confirmed
            ? "Ce que vous avez validé : c'est ajouté à votre arbre. Annuler le retire."
            : "Ouvrez le lien, lisez l'acte, puis validez : la proposition rejoint votre arbre et l'onglet « Confirmé »."}
        </p>
        {error && <p className="mt-2 text-sm text-[var(--g-del)]">{error}</p>}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <input className="g-input !w-56 !pl-3" placeholder="Chercher un nom" value={query} onChange={(e) => setQuery(e.target.value)} />
          {RANK.map((c) => (
            <button key={c} className="g-btn !py-1" aria-pressed={filter === c} onClick={() => setFilter(filter === c ? null : c)}>
              {CONFIDENCE[c]}
            </button>
          ))}
          <span className="ml-auto text-xs text-[var(--g-cream-dim)]">{shown.length}</span>
        </div>
        <ul className="mt-4 space-y-3">
          {shown.map((i) => (
            <li key={i.key} className="rounded-xl border border-[var(--g-line)] bg-white/[0.03] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button className="g-display text-left text-base underline-offset-2 hover:underline" onClick={() => onOpen(i.personId)}>
                  {i.name}
                </button>
                <Conf c={i.confidence} />
                {confirmed && <span className="text-xs text-[var(--g-cream-dim)]">validé le {new Date(valides[i.key]).toLocaleDateString("fr-FR")}</span>}
              </div>
              <p className="mt-1 text-sm">{i.what}</p>
              <p className="mt-1 text-xs text-[var(--g-cream-dim)]">Preuve : {i.source}</p>
              <Links links={i.links} />
              <ValidateButton item={i} />
            </li>
          ))}
        </ul>
        {!shown.length && <p className="mt-6 text-sm italic text-[var(--g-cream-dim)]">{confirmed ? "Rien de confirmé pour l'instant." : "Rien à afficher."}</p>}
      </div>
    </div>
  );
}
