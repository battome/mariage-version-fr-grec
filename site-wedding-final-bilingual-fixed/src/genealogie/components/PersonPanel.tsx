import { useMemo, useState, type ReactNode } from "react";
import { Crosshair, GitMerge, Image as ImageIcon, X } from "lucide-react";
import type { GMedia, GPerson } from "../types";
import { fullName, mediaUrl, thumbUrl, years, type Family } from "../model";
import { Avatar } from "./PersonNode";
import ProposalBox from "./ProposalBox";
import KinshipView from "./KinshipView";
import { namesakes, type Kinship } from "../kinship";

interface Props {
  fam: Family;
  p: GPerson;
  onSelect: (id: number) => void;
  onCenter: (id: number) => void;
  onClose: () => void;
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-7">
    <h3 className="g-accent mb-3 text-sm uppercase tracking-[0.22em] text-[var(--g-gold)]">{title}</h3>
    {children}
  </section>
);

function Chip({ fam, id, onSelect }: { fam: Family; id: number; onSelect: (id: number) => void }) {
  const q = fam.get(id);
  if (!q) return null;
  return (
    <button className="g-chip" onClick={() => onSelect(id)}>
      <Avatar p={q} size={22} />
      <span>{fullName(q)}</span>
      {years(q) && <span className="opacity-60">{years(q)}</span>}
    </button>
  );
}

const ICONS: Record<string, string> = {
  naissance: "✦",
  baptême: "✧",
  communion: "✟",
  confirmation: "✟",
  mariage: "∞",
  "mariage religieux": "∞",
  fiançailles: "◇",
  divorce: "⌁",
  décès: "†",
  inhumation: "⚘",
  crémation: "⚘",
  profession: "⚒",
  "service militaire": "✪",
};

export default function PersonPanel({ fam, p, onSelect, onCenter, onClose }: Props) {
  const [lightbox, setLightbox] = useState<GMedia | null>(null);
  const portrait = mediaUrl(p.portrait);
  const family = useMemo(() => namesakes(fam, p), [fam, p]);
  const [shown, setShown] = useState<{ id: number; link: Kinship } | null>(null);
  const [all, setAll] = useState(false);
  const others = p.facts.filter((f) => !/^Sosa\s*:/.test(f));

  return (
    <aside className="g-panel g-scroll fixed bottom-0 right-0 top-0 z-40 w-full overflow-y-auto shadow-2xl sm:top-[64px] sm:w-[440px]">
      <div className="relative">
        <div className="h-36 bg-[radial-gradient(circle_at_30%_20%,rgba(214,184,120,0.35),transparent_60%),linear-gradient(135deg,#1b2542,#0b1020)]" />
        <button onClick={onClose} className="g-icon-btn absolute right-4 top-4" aria-label="Fermer">
          <X size={16} />
        </button>
        <div className="-mt-16 px-6">
          {portrait ? (
            <img src={portrait} alt="" className="h-28 w-28 rounded-full border-4 border-[#0e1528] object-cover shadow-xl" />
          ) : (
            <div className="g-avatar !h-28 !w-28 border-4 border-[#0e1528] !text-3xl shadow-xl">
              {(p.first[0] ?? "") + (p.last[0] ?? "")}
            </div>
          )}
          <h2 className="g-display mt-4 text-3xl leading-tight">
            {p.first} <span className="text-[var(--g-gold-soft)]">{p.last}</span>
          </h2>
          <p className="g-accent mt-1 text-lg text-[var(--g-cream-dim)]">
            {years(p)}
            {p.sosa ? ` · Sosa ${p.sosa}` : ""}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="g-btn" onClick={() => onCenter(p.id)}>
              <Crosshair size={14} /> Centrer l'arbre ici
            </button>
          </div>
        </div>
      </div>

      <div className="px-6 pb-16">
        {p.proposal && <ProposalBox p={p.proposal} />}
        {family.length > 0 && (
          <Section title="Même famille">
            <ul className="space-y-3">
              {family.slice(0, all ? undefined : 3).map(({ person, link }) => (
                <li key={person.id} className="rounded-xl border border-[var(--g-gold)] bg-white/[0.04] p-3">
                  <p className="g-display text-base">
                    {fullName(person)} <span className="g-accent text-sm text-[var(--g-cream-dim)]">{years(person)}</span>
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--g-cream-dim)]">
                    Descend aussi de {link.couple.map((id) => fullName(fam.get(id)!)).join(" et ")}
                  </p>
                  <button className="g-btn mt-2 !py-1" onClick={() => setShown({ id: person.id, link })}>
                    <GitMerge size={13} /> Voir le lien
                  </button>
                </li>
              ))}
            </ul>
            {!all && family.length > 3 && (
              <button className="g-btn mt-3 !py-1" onClick={() => setAll(true)}>
                Voir les {family.length - 3} autres
              </button>
            )}
          </Section>
        )}
        {shown && <KinshipView fam={fam} ends={[p.id, shown.id]} link={shown.link} onSelect={onSelect} onClose={() => setShown(null)} />}
        {p.events.length > 0 && (
          <Section title="Événements">
            <ol className="relative ml-3 border-l border-[var(--g-line)]">
              {p.events.map((e, i) => (
                <li key={i} className="mb-5 ml-5">
                  <span className="absolute -left-[11px] grid h-[22px] w-[22px] place-items-center rounded-full border border-[var(--g-line)] bg-[#0e1528] text-xs text-[var(--g-gold)]">
                    {ICONS[e.type.toLowerCase()] ?? "•"}
                  </span>
                  <div className="g-display text-base">
                    {e.type}
                    {e.with && <span className="g-accent text-[var(--g-cream-dim)]"> avec {e.with}</span>}
                  </div>
                  {e.date && <div className="text-sm text-[var(--g-gold-soft)]">{e.date}</div>}
                  {e.place && <div className="text-sm text-[var(--g-cream-dim)]">{e.place}</div>}
                  {e.note && <div className="mt-1 whitespace-pre-line rounded-lg bg-white/5 px-3 py-2 text-sm text-[var(--g-cream-dim)]">{e.note}</div>}
                </li>
              ))}
            </ol>
          </Section>
        )}

        {(p.occupations.length > 0 || others.length > 0) && (
          <Section title="Sur la fiche">
            <ul className="space-y-1.5 text-sm text-[var(--g-cream-dim)]">
              {others.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          </Section>
        )}

        {p.parents.length > 0 && (
          <Section title="Parents">
            <div className="flex flex-wrap gap-2">
              {p.parents.map((id) => (
                <Chip key={id} fam={fam} id={id} onSelect={onSelect} />
              ))}
            </div>
          </Section>
        )}

        {p.unions.length > 0 && (
          <Section title={p.unions.length > 1 ? "Unions et enfants" : "Union et enfants"}>
            <div className="space-y-4">
              {p.unions.map((u, i) => (
                <div key={i} className="rounded-xl border border-[var(--g-line)] bg-white/[0.03] p-3">
                  <p className="mb-2 text-sm text-[var(--g-cream-dim)]">{u.text}</p>
                  {u.note && <p className="mb-2 whitespace-pre-line rounded-lg bg-white/5 px-3 py-2 text-sm text-[var(--g-cream-dim)]">{u.note}</p>}
                  {u.spouse != null && <Chip fam={fam} id={u.spouse} onSelect={onSelect} />}
                  {u.children.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[var(--g-line)] pt-3">
                      {u.children.map((id) => (
                        <Chip key={id} fam={fam} id={id} onSelect={onSelect} />
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </Section>
        )}

        {p.siblings.length > 0 && (
          <Section title="Frères et sœurs">
            <div className="flex flex-wrap gap-2">
              {p.siblings.map((id) => (
                <Chip key={id} fam={fam} id={id} onSelect={onSelect} />
              ))}
            </div>
          </Section>
        )}

        {p.media.length > 0 && (
          <Section title={`Photos et documents · ${p.media.length}`}>
            <div className="grid grid-cols-3 gap-2">
              {p.media.map((m) => (
                <button key={m.id} onClick={() => setLightbox(m)} className="group relative aspect-square overflow-hidden rounded-lg bg-white/5">
                  {/\.pdf$/i.test(m.file) ? (
                    <span className="grid h-full place-items-center text-[var(--g-cream-dim)]">
                      <ImageIcon />
                    </span>
                  ) : (
                    <img src={thumbUrl(m.file)} alt={m.title ?? ""} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                  )}
                </button>
              ))}
            </div>
          </Section>
        )}

        {p.notes.length > 0 && (
          <Section title="Notes">
            {p.notes.map((n, i) => (
              <p key={i} className="mb-3 whitespace-pre-line text-sm leading-relaxed text-[var(--g-cream-dim)]">
                {n}
              </p>
            ))}
          </Section>
        )}

        {p.extra.map((x, i) => (
          <Section key={i} title={x.title}>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--g-cream-dim)]">{x.text}</p>
          </Section>
        ))}

        {p.sources.length > 0 && (
          <Section title="Sources">
            <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--g-cream-dim)]">
              {p.sources.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      {lightbox && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          <button className="g-icon-btn absolute right-5 top-5" aria-label="Fermer">
            <X size={16} />
          </button>
          <figure className="max-h-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
            {/\.pdf$/i.test(lightbox.file) ? (
              <iframe src={mediaUrl(lightbox.file)} className="h-[80vh] w-[80vw] rounded-lg bg-white" title={lightbox.title ?? "document"} />
            ) : (
              <img src={mediaUrl(lightbox.file)} alt={lightbox.title ?? ""} className="max-h-[80vh] rounded-lg object-contain shadow-2xl" />
            )}
            {(lightbox.title || lightbox.date) && (
              <figcaption className="g-accent mt-3 text-center text-lg text-[var(--g-cream-dim)]">
                {[lightbox.title, lightbox.date].filter(Boolean).join(" · ")}
              </figcaption>
            )}
          </figure>
        </div>
      )}
    </aside>
  );
}
