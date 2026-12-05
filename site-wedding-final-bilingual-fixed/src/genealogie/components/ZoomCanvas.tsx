import { useEffect, useImperativeHandle, useRef, forwardRef, type ReactNode } from "react";
import { select } from "d3-selection";
import { zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import "d3-transition";
import { Maximize2, Minus, Plus } from "lucide-react";

export interface ZoomHandle {
  fit: () => void;
}

interface Props {
  /** Boîte englobante du contenu, dans le repère du dessin. */
  bounds: { x: number; y: number; width: number; height: number };
  /** Point à centrer à l'ouverture (la personne au centre). */
  focus?: { x: number; y: number };
  children: ReactNode;
  /** Change à chaque nouveau dessin : recadre la vue. */
  resetKey: string;
}

const ZoomCanvas = forwardRef<ZoomHandle, Props>(({ bounds, focus, children, resetKey }, ref) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown>>();

  const fit = () => {
    const svg = svgRef.current;
    if (!svg || !zoomRef.current) return;
    const { width, height } = svg.getBoundingClientRect();
    const pad = 40;
    const k = Math.min(1.1, (width - pad * 2) / bounds.width, (height - pad * 2) / bounds.height);
    const scale = Math.max(0.15, k);
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    select(svg)
      .transition()
      .duration(450)
      .call(zoomRef.current.transform, zoomIdentity.translate(width / 2 - cx * scale, height / 2 - cy * scale).scale(scale));
  };

  useImperativeHandle(ref, () => ({ fit }));

  useEffect(() => {
    const svg = svgRef.current!;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.08, 3])
      .on("zoom", (e) => gRef.current?.setAttribute("transform", e.transform.toString()));
    zoomRef.current = z;
    select(svg).call(z).on("dblclick.zoom", null);
    return () => {
      select(svg).on(".zoom", null);
    };
  }, []);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !zoomRef.current) return;
    const { width, height } = svg.getBoundingClientRect();
    const fitScale = Math.min(1, (width - 80) / bounds.width, (height - 80) / bounds.height);
    // Grand arbre : on garde une échelle lisible centrée sur la personne plutôt que tout montrer en minuscule.
    if (focus && fitScale < 0.55) {
      const k = 0.8;
      select(svg).call(zoomRef.current.transform, zoomIdentity.translate(width / 2 - focus.x * k, height / 2 - focus.y * k).scale(k));
    } else fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  const step = (k: number) => {
    const svg = svgRef.current;
    if (svg && zoomRef.current) select(svg).transition().duration(250).call(zoomRef.current.scaleBy, k);
  };

  return (
    <div className="relative h-full w-full">
      <svg ref={svgRef} className="h-full w-full touch-none select-none" role="img" aria-label="Arbre généalogique">
        <g ref={gRef}>{children}</g>
      </svg>
      <div className="absolute bottom-4 right-4 flex flex-col gap-2">
        <button className="g-icon-btn" onClick={() => step(1.3)} aria-label="Zoomer">
          <Plus size={16} />
        </button>
        <button className="g-icon-btn" onClick={() => step(1 / 1.3)} aria-label="Dézoomer">
          <Minus size={16} />
        </button>
        <button className="g-icon-btn" onClick={fit} aria-label="Tout voir">
          <Maximize2 size={15} />
        </button>
      </div>
    </div>
  );
});

ZoomCanvas.displayName = "ZoomCanvas";
export default ZoomCanvas;
