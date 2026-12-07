import { ExternalLink } from "lucide-react";
import type { GConfidence, GLink, GProposal } from "../types";
import { CONFIDENCE, KIND } from "../model";
import ValidateButton from "./ValidateButton";

export const Conf = ({ c }: { c: GConfidence }) => <span className={`g-conf is-${c}`}>{CONFIDENCE[c]}</span>;

export const Links = ({ links }: { links?: GLink[] }) =>
  links?.length ? (
    <ul className="mt-1.5 space-y-1">
      {links.map((l, i) => (
        <li key={i}>
          <a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1.5 text-xs text-[var(--g-gold)] underline underline-offset-2">
            <ExternalLink size={12} className="mt-0.5 flex-none" /> {l.label}
          </a>
        </li>
      ))}
    </ul>
  ) : null;

const TONE = { ajout: "var(--g-add)", modif: "var(--g-mod)", lien: "var(--g-mod)", suppr: "var(--g-del)" } as const;

/** Encadré d'une fiche de l'arbre proposé : ce qui est proposé, avec quelle preuve et quels liens. */
export default function ProposalBox({ p }: { p: GProposal }) {
  return (
    <div className="mt-5 rounded-xl border bg-white/[0.04] p-3" style={{ borderColor: TONE[p.kind] }}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="g-accent text-sm uppercase tracking-[0.18em]" style={{ color: TONE[p.kind] }}>
          {KIND[p.kind]}
        </span>
        {!p.changes && <Conf c={p.confidence} />}
      </div>
      {p.what && <p className="g-display mt-2 text-base">{p.what}</p>}
      {p.source && <p className="mt-2 text-sm text-[var(--g-cream-dim)]">Preuve : {p.source}</p>}
      <Links links={p.links} />
      {!p.changes && <ValidateButton item={p} />}
      {p.changes?.map((c, i) => (
        <div key={i} className="mt-3 border-t border-[var(--g-line)] pt-3 first:mt-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="g-display text-sm">{c.field}</span>
            <Conf c={c.confidence} />
          </div>
          <p className="mt-1 text-sm">
            <span className="text-[var(--g-cream-dim)] line-through">{c.old}</span>
            <span className="mx-1.5 text-[var(--g-gold)]">→</span>
            <span>{c.new}</span>
          </p>
          <p className="mt-1 text-xs text-[var(--g-cream-dim)]">Preuve : {c.source}</p>
          <Links links={c.links} />
          <ValidateButton item={c} />
        </div>
      ))}
      <p className="mt-3 text-xs italic text-[var(--g-cream-dim)]">Proposition : rien n'est modifié dans l'arbre tant que vous ne l'avez pas validée.</p>
    </div>
  );
}
