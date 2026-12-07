import { Fragment } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { fullName, years, type Family } from "../model";
import type { Kinship } from "../kinship";
import { Avatar } from "./PersonNode";

interface Props {
  fam: Family;
  /** Les deux personnes comparées. */
  ends: [number, number];
  link: Kinship;
  onSelect: (id: number) => void;
  onClose: () => void;
}

const Line = () => <span className="mx-auto block h-4 w-px bg-[var(--g-gold)] opacity-60" />;

/** Le schéma du lien : les ancêtres communs en haut, les deux descendances, et leur réunion. */
export default function KinshipView({ fam, ends, link, onSelect, onClose }: Props) {
  const card = (id: number, marked = false) => {
    const p = fam.get(id)!;
    return (
      <button
        className={`flex w-full items-center gap-2 rounded-xl border bg-white/[0.05] p-2 text-left hover:bg-white/10 ${marked ? "border-[var(--g-gold)]" : "border-[var(--g-line)]"}`}
        onClick={() => {
          onClose();
          onSelect(id);
        }}
      >
        <Avatar p={p} size={28} />
        <span className="min-w-0">
          <span className="g-display block text-sm leading-tight">{fullName(p)}</span>
          <span className="block text-xs text-[var(--g-cream-dim)]">{years(p)}</span>
        </span>
      </button>
    );
  };

  // Le conjoint par lequel passe la génération suivante.
  const partner = (id: number, child: number | undefined) => {
    const spouse = child == null ? undefined : fam.get(child)?.parents.find((x) => x !== id);
    const s = spouse == null ? undefined : fam.get(spouse);
    return s ? <p className="mt-0.5 text-center text-xs text-[var(--g-cream-dim)]">× {fullName(s)}</p> : null;
  };

  const column = (ids: number[], after: number | undefined, mark?: number) => (
    <div className="flex flex-col">
      {ids.map((id, i) => (
        <Fragment key={id}>
          <Line />
          {card(id, id === mark)}
          {partner(id, ids[i + 1] ?? after)}
        </Fragment>
      ))}
    </div>
  );

  const { couple, chains, reunion } = link;
  const [left, right] = chains;
  return createPortal(
    <div className="g-scroll fixed inset-0 z-50 overflow-y-auto bg-[#0b1020] p-4 md:p-8">
      <button className="g-icon-btn fixed right-5 top-5" aria-label="Fermer" onClick={onClose}>
        <X size={16} />
      </button>
      <div className="mx-auto max-w-2xl">
        <p className="g-accent text-center text-sm uppercase tracking-[0.25em] text-[var(--g-gold)]">Même famille</p>
        <p className="mt-1 text-center text-sm text-[var(--g-cream-dim)]">
          {couple.length > 1 ? "Ancêtres communs" : "Ancêtre commun"}
        </p>
        <div className="mx-auto mt-3 grid max-w-md gap-2" style={{ gridTemplateColumns: `repeat(${couple.length}, minmax(0, 1fr))` }}>
          {couple.map((id) => (
            <Fragment key={id}>{card(id, true)}</Fragment>
          ))}
        </div>
        <Line />
        <span className="mx-auto block h-px w-1/2 bg-[var(--g-gold)] opacity-60" />
        <div className="grid grid-cols-2 gap-4 md:gap-10">
          {([0, 1] as const).map((side) => (
            <div key={side} className="flex flex-col">
              {column(side ? right : left, reunion?.chains[side][0] ?? reunion?.child, ends[side])}
              {reunion && (
                <>
                  {/* Le trait continue quand une branche compte moins de générations que l'autre. */}
                  <span className="mx-auto mt-1 block w-px flex-1 bg-[var(--g-gold)] opacity-60" />
                  {column(reunion.chains[side], reunion.child)}
                </>
              )}
            </div>
          ))}
        </div>
        {reunion && (
          <>
            <span className="mx-auto mt-3 block h-px w-1/2 bg-[var(--g-gold)] opacity-60" />
            <p className="mt-1 text-center text-xs text-[var(--g-cream-dim)]">Les deux branches se rejoignent</p>
            <Line />
            <div className="mx-auto max-w-xs">{card(reunion.child, true)}</div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
