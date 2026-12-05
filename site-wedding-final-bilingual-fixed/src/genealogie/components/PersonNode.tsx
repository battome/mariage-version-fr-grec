import type { GPerson } from "../types";
import { CONFIDENCE, KIND, fullName, thumbUrl, years } from "../model";

export const BADGE = { ajout: "+", modif: "✎", suppr: "✕", lien: "⇄" } as const;

export const NODE_W = 210;
export const NODE_H = 62;

export function Avatar({ p, size = 40 }: { p: GPerson; size?: number }) {
  const src = thumbUrl(p.portrait);
  const initials = `${p.first[0] ?? ""}${p.last[0] ?? ""}`.toUpperCase();
  return src ? (
    <img src={src} alt="" loading="lazy" className="g-avatar" style={{ width: size, height: size }} />
  ) : (
    <span className="g-avatar" style={{ width: size, height: size }}>
      {initials}
    </span>
  );
}

interface Props {
  p: GPerson;
  x: number;
  y: number;
  focus?: boolean;
  sub?: string;
  onSelect: (id: number) => void;
}

/** Carte d'une personne, posée au centre (x, y) dans un dessin SVG. */
export default function PersonNode({ p, x, y, focus, sub, onSelect }: Props) {
  const prop = p.proposal;
  const cls = `g-node ${p.sex === "M" ? "is-m" : p.sex === "F" ? "is-f" : ""} ${focus ? "is-focus" : ""} ${prop ? `is-prop is-prop-${prop.kind} is-conf-${prop.confidence}` : ""}`;
  return (
    <foreignObject x={x - NODE_W / 2} y={y - NODE_H / 2} width={NODE_W} height={NODE_H} style={{ overflow: "visible" }}>
      <div
        className={cls}
        role="button"
        tabIndex={0}
        title={fullName(p)}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(p.id);
        }}
        onKeyDown={(e) => e.key === "Enter" && onSelect(p.id)}
      >
        <Avatar p={p} />
        <div className="min-w-0">
          <div className="g-node-name">{fullName(p)}</div>
          <div className="g-node-sub">{sub ?? years(p)}</div>
        </div>
        {prop && (
          <span className="g-node-badge" title={`${KIND[prop.kind]} · ${CONFIDENCE[prop.confidence]}`}>
            {BADGE[prop.kind]}
          </span>
        )}
      </div>
    </foreignObject>
  );
}
