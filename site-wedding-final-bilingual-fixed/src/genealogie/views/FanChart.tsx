import { useMemo } from "react";
import type { GPerson } from "../types";
import { fullName, thumbUrl, years, type Family } from "../model";
import ZoomCanvas from "../components/ZoomCanvas";

interface Props {
  fam: Family;
  focus: GPerson;
  generations: number;
  onSelect: (id: number) => void;
}

const SPAN = (240 * Math.PI) / 180;
const START = -SPAN / 2;
const R0 = 92;

const ring = (g: number) => (g <= 3 ? 78 : g <= 5 ? 96 : 120);
const inner = (g: number) => {
  let r = R0;
  for (let i = 1; i < g; i++) r += ring(i);
  return r;
};

const pt = (r: number, a: number) => [r * Math.sin(a), -r * Math.cos(a)] as const;

const arc = (r0: number, r1: number, a0: number, a1: number) => {
  const [x0, y0] = pt(r1, a0);
  const [x1, y1] = pt(r1, a1);
  const [x2, y2] = pt(r0, a1);
  const [x3, y3] = pt(r0, a0);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0},${y0}A${r1},${r1} 0 ${large} 1 ${x1},${y1}L${x2},${y2}A${r0},${r0} 0 ${large} 0 ${x3},${y3}Z`;
};

// Côté paternel en bleu mer, côté maternel en terre cuite ; plus pâle à chaque génération.
const fill = (paternal: boolean, g: number) => {
  const l = 30 + g * 6.5;
  return paternal ? `hsl(200 32% ${l}%)` : `hsl(18 42% ${l}%)`;
};

/** Éventail des ancêtres (240°), la personne choisie au centre. */
export default function FanChart({ fam, focus, generations, onSelect }: Props) {
  const cells = useMemo(() => {
    const out: { p: GPerson; g: number; k: number; a0: number; a1: number; r0: number; r1: number; paternal: boolean }[] = [];
    let level: (GPerson | undefined)[] = [focus];
    for (let g = 1; g <= generations; g++) {
      const next: (GPerson | undefined)[] = [];
      for (const p of level) next.push(p ? fam.father(p) : undefined, p ? fam.mother(p) : undefined);
      const n = next.length;
      next.forEach((p, k) => {
        if (!p) return;
        const a0 = START + (k * SPAN) / n;
        out.push({ p, g, k, a0, a1: a0 + SPAN / n, r0: inner(g), r1: inner(g) + ring(g), paternal: k < n / 2 });
      });
      level = next;
      if (!next.some(Boolean)) break;
    }
    return out;
  }, [fam, focus, generations]);

  const R = inner(generations + 1);
  const bounds = { x: -R - 20, y: -R - 20, width: 2 * R + 40, height: R - R * Math.cos(SPAN / 2) + 40 };
  const photo = thumbUrl(focus.portrait);

  return (
    <ZoomCanvas bounds={bounds} resetKey={`f-${focus.id}-${generations}`}>
      <g className="g-fan">
        {Array.from({ length: generations }, (_, i) => i + 1).map((g) => {
          const n = 2 ** g;
          return Array.from({ length: n }, (_, k) => {
            const a0 = START + (k * SPAN) / n;
            return <path key={`e-${g}-${k}`} d={arc(inner(g), inner(g) + ring(g), a0, a0 + SPAN / n)} fill="rgba(255,255,255,0.025)" stroke="rgba(214,184,120,0.16)" />;
          });
        })}
        {cells.map((c) => {
          const mid = (c.a0 + c.a1) / 2;
          const rm = (c.r0 + c.r1) / 2;
          const [tx, ty] = pt(rm, mid);
          const deg = (mid * 180) / Math.PI;
          const radial = c.g >= 4;
          // Texte radial pour les générations éloignées (cases étroites), tangentiel près du centre.
          let rot = radial ? deg - 90 : deg;
          if (radial && deg < 0) rot = deg + 90;
          const width = radial ? c.r1 - c.r0 - 8 : ((c.a1 - c.a0) * rm) - 10;
          const fs = c.g <= 2 ? 13 : c.g === 3 ? 11 : c.g <= 5 ? 9.5 : 8;
          return (
            <g key={`${c.g}-${c.k}`} onClick={() => onSelect(c.p.id)}>
              <path d={arc(c.r0, c.r1, c.a0, c.a1)} fill={fill(c.paternal, c.g)} stroke="#0b1020" strokeWidth={1.2}>
                <title>{`${fullName(c.p)} ${years(c.p)}`}</title>
              </path>
              <foreignObject
                x={tx - width / 2}
                y={ty - (c.g <= 3 ? 30 : 16)}
                width={width}
                height={c.g <= 3 ? 60 : 32}
                transform={`rotate(${rot} ${tx} ${ty})`}
                style={{ pointerEvents: "none", overflow: "visible" }}
              >
                <div
                  style={{
                    height: "100%",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    alignItems: "center",
                    textAlign: "center",
                    color: "#fbf6ec",
                    fontSize: fs,
                    lineHeight: 1.12,
                    fontFamily: "Lora, serif",
                    overflow: "hidden",
                  }}
                >
                  <span style={{ fontFamily: "Playfair Display, serif", fontWeight: 600 }}>
                    {c.g <= 4 ? c.p.first.split(" ")[0] : c.p.first.split(" ")[0][0] + "."} {c.p.last}
                  </span>
                  {c.g <= 5 && <span style={{ opacity: 0.8, fontSize: fs * 0.85 }}>{years(c.p)}</span>}
                </div>
              </foreignObject>
            </g>
          );
        })}
        <g onClick={() => onSelect(focus.id)} style={{ cursor: "pointer" }}>
          <circle r={R0 - 6} fill="#fbf6ec" stroke="#d6b878" strokeWidth={3} />
          {photo && (
            <>
              <clipPath id="fan-center">
                <circle r={34} cy={-26} />
              </clipPath>
              <image href={photo} x={-34} y={-60} width={68} height={68} clipPath="url(#fan-center)" preserveAspectRatio="xMidYMid slice" />
            </>
          )}
          <text y={photo ? 26 : -4} textAnchor="middle" fill="#2a2118" style={{ fontFamily: "Playfair Display, serif", fontSize: 14, fontWeight: 600 }}>
            {focus.first.split(" ")[0]}
          </text>
          <text y={photo ? 43 : 14} textAnchor="middle" fill="#2a2118" style={{ fontFamily: "Playfair Display, serif", fontSize: 13 }}>
            {focus.last}
          </text>
          <text y={photo ? 58 : 32} textAnchor="middle" fill="#7a6a58" style={{ fontSize: 10.5 }}>
            {years(focus)}
          </text>
        </g>
      </g>
    </ZoomCanvas>
  );
}
