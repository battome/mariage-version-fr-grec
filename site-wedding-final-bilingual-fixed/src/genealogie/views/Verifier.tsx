import { useContext, useMemo, useState } from "react";
import type { GPerson, GVerifier } from "../types";
import { fullName, years, type Family } from "../model";
import Markdown from "../components/Markdown";
import { Conf } from "../components/ProposalBox";
import ItemList from "../components/ItemList";
import { ValidationContext, type Item } from "../validation";
import { BADGE } from "../components/PersonNode";
import FreeTree from "./FreeTree";
import VerticalTree from "./VerticalTree";

interface Props {
  v: GVerifier;
  /** Toutes les propositions, validées ou non. */
  items: Item[];
  /** L'arbre avec les propositions restantes posées dessus. */
  fam: Family;
  focus: GPerson;
  onFocus: (id: number) => void;
  onSelect: (id: number) => void;
  /** Ferme la fiche ouverte (elle recouvrirait le texte des rapports). */
  onClosePanel: () => void;
}

const RANK = ["acte", "fort", "moyen", "conteste", "faible"];

type Tab = "rapport" | "historique" | "valider" | "confirme" | "arbre";
const TABS: { id: Tab; label: string }[] = [
  { id: "rapport", label: "Rapport" },
  { id: "historique", label: "Historique et sources" },
  { id: "valider", label: "À valider" },
  { id: "confirme", label: "Confirmé" },
  { id: "arbre", label: "Arbre proposé" },
];

const Legend = ({ kind, label }: { kind: keyof typeof BADGE; label: string }) => (
  <span className="inline-flex items-center gap-1.5 text-xs text-[var(--g-cream-dim)]">
    <span className={`is-prop-${kind} inline-flex`}>
      <span className="g-node-badge !static">{BADGE[kind]}</span>
    </span>
    {label}
  </span>
);

/** Onglet « À vérifier » : le rapport, l'historique des recherches et l'arbre avec les propositions. */
export default function Verifier({ v, items, fam, focus, onFocus, onSelect, onClosePanel }: Props) {
  const [tab, setTab] = useState<Tab>("rapport");
  const { valides } = useContext(ValidationContext);
  const done = items.filter((i) => valides[i.key]).length;
  const [docId, setDocId] = useState("historique");
  const [mode, setMode] = useState<"libre" | "vertical">("libre");

  const rapport = v.docs.find((d) => d.group === "rapport");
  const histo = v.docs.filter((d) => d.group === "historique");
  const doc = histo.find((d) => d.id === docId) ?? histo[0];

  // Ajouts regroupés par ancêtre déjà présent dans l'arbre, celui d'où part la branche.
  const groups = useMemo(() => {
    const isNew = new Set(v.additions.map((a) => a.person.id));
    const childOf = new Map(v.additions.map((a) => [a.person.id, a.child]));
    const m = new Map<number, number>();
    for (const a of v.additions) {
      let c = a.child;
      while (isNew.has(c)) c = childOf.get(c)!;
      m.set(c, (m.get(c) ?? 0) + 1);
    }
    return [...m].map(([id, n]) => ({ p: fam.get(id), n })).filter((g) => g.p).sort((a, b) => b.n - a.n) as { p: GPerson; n: number }[];
  }, [v, fam]);

  // Les corrections les mieux prouvées d'abord.
  const changed = useMemo(
    () =>
      fam
        .all()
        .filter((p) => p.proposal && p.proposal.kind !== "ajout")
        .sort((a, b) => RANK.indexOf(a.proposal!.confidence) - RANK.indexOf(b.proposal!.confidence)),
    [fam],
  );

  const go = (id: number, open = true) => {
    onFocus(id);
    if (open) onSelect(id);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--g-line)] px-4 py-2 md:px-6">
        {TABS.map((t) => (
          <button key={t.id} className="g-btn !py-1" aria-pressed={tab === t.id} onClick={() => {
              onClosePanel();
              setTab(t.id);
            }}>
            {t.label}
            {t.id === "confirme" && ` · ${done}`}
          </button>
        ))}
        <span className="ml-auto text-xs text-[var(--g-cream-dim)]">
          {v.additions.length} ajouts · {v.changes.length} corrections · {v.removals.length} suppression{v.removals.length > 1 ? "s" : ""} restantes · {done} validée{done > 1 ? "s" : ""}
        </span>
      </div>

      {tab === "rapport" && rapport && (
        <div className="g-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-10">
          <div className="mx-auto max-w-3xl">
            <Markdown text={rapport.md} />
          </div>
        </div>
      )}

      {tab === "historique" && doc && (
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="g-scroll flex flex-none gap-1.5 overflow-x-auto border-b border-[var(--g-line)] p-3 md:w-64 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r">
            {histo.map((d) => (
              <button key={d.id} className="g-btn !justify-start whitespace-nowrap !rounded-xl !py-1.5 text-left md:whitespace-normal" aria-pressed={doc.id === d.id} onClick={() => setDocId(d.id)}>
                {d.title}
              </button>
            ))}
          </nav>
          <div className="g-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-10">
            <div className="mx-auto max-w-3xl">
              <Markdown key={doc.id} text={doc.md} />
            </div>
          </div>
        </div>
      )}

      {(tab === "valider" || tab === "confirme") && <ItemList key={tab} items={items} confirmed={tab === "confirme"} onOpen={onSelect} />}

      {tab === "arbre" && (
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <aside className="g-scroll max-h-[38%] flex-none overflow-y-auto border-b border-[var(--g-line)] p-4 md:max-h-none md:w-80 md:border-b-0 md:border-r">
            <div className="flex flex-wrap gap-x-4 gap-y-2">
              <Legend kind="ajout" label="Ajout" />
              <Legend kind="modif" label="Correction" />
              <Legend kind="suppr" label="Suppression" />
            </div>
            <p className="mt-2 text-xs text-[var(--g-cream-dim)]">Les fiches pâles viennent d'arbres tiers non vérifiés. Cliquez sur une fiche pour voir la preuve et les liens.</p>
            <div className="mt-3 flex gap-1.5">
              <button className="g-btn !py-1" aria-pressed={mode === "libre"} onClick={() => setMode("libre")}>
                Ascendance
              </button>
              <button className="g-btn !py-1" aria-pressed={mode === "vertical"} onClick={() => setMode("vertical")}>
                Vertical
              </button>
            </div>

            <h3 className="g-accent mb-2 mt-5 text-sm uppercase tracking-[0.2em] text-[var(--g-gold)]">Corrections · {changed.length}</h3>
            <ul className="space-y-1.5">
              {changed.map((p) => (
                <li key={p.id}>
                  <button className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-white/5" onClick={() => go(p.id)}>
                    <span className="block text-sm">{fullName(p)}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--g-cream-dim)]">
                      {p.proposal!.kind === "suppr" ? "Fiche à supprimer" : p.proposal!.kind === "lien" ? "Parents déjà dans l'arbre" : p.proposal!.changes!.map((c) => c.field).join(", ")}
                      <Conf c={p.proposal!.confidence} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            <h3 className="g-accent mb-2 mt-5 text-sm uppercase tracking-[0.2em] text-[var(--g-gold)]">Ajouts par branche · {v.additions.length}</h3>
            <ul className="space-y-1.5">
              {groups.map(({ p, n }) => (
                <li key={p.id}>
                  <button className="flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-left hover:bg-white/5" onClick={() => go(p.id, false)}>
                    <span className="text-sm">
                      {fullName(p)} <span className="text-xs text-[var(--g-cream-dim)]">{years(p)}</span>
                    </span>
                    <span className="text-xs text-[var(--g-add)]">+{n}</span>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
          <div className="relative min-h-0 flex-1">
            <div className="absolute left-4 top-3 z-10 rounded-full border border-[var(--g-line)] bg-[rgba(11,16,32,0.78)] px-3 py-1 text-xs text-[var(--g-cream-dim)] backdrop-blur">
              Centré sur {fullName(focus)}
            </div>
            {mode === "libre" ? <FreeTree fam={fam} focus={focus} mode="ancestors" onSelect={onSelect} /> : <VerticalTree fam={fam} focus={focus} up={4} down={1} onSelect={onSelect} />}
          </div>
        </div>
      )}
    </div>
  );
}
