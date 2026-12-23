import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior, type ZoomTransform } from 'd3-zoom';
import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { IconButton, type Tone } from 'core/ui';
import { LocateFixed, Minus, Plus } from 'core/ui/icons';
import { HEIGHT, loadShapes, project, SPHERE, WIDTH, type Shapes } from './shapes';

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  label: string;
  tone: Tone;
  /** Only an outline, for sites that are not active. */
  hollow?: boolean;
}

const MAX_ZOOM = 400;
/** From here on the detailed outlines are worth loading. */
const FINE_FROM = 3;

/**
 * Outline map of the world, drawn from files of this site: no outside map service is
 * asked, so nobody else learns where people look. Drag, scroll or pinch to move and zoom.
 */
export function WorldMap({
  points,
  selected,
  onSelect,
  still,
  children,
}: {
  points: MapPoint[];
  selected?: string | null;
  onSelect?: (id: string | null) => void;
  /** A small picture around the first point, which does not move. */
  still?: boolean;
  /** Shown over the bottom of the map: the chosen site. */
  children?: ReactNode;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const behavior = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const first = points[0];
  const [view, setView] = useState<ZoomTransform>(() => {
    if (!still || !first) return zoomIdentity;
    const [x, y] = project(first.latitude, first.longitude);
    return zoomIdentity.translate(WIDTH / 2, HEIGHT / 2).scale(5).translate(-x, -y);
  });
  /** Pixels on screen per unit of the drawing, so that dots keep their size. */
  const [scale, setScale] = useState(1);
  const [shapes, setShapes] = useState<Shapes | null>(null);
  const [failed, setFailed] = useState(false);
  const fine = view.k >= FINE_FROM;

  useEffect(() => {
    let current = true;
    loadShapes(fine ? 'fine' : 'coarse').then(
      (s) => current && (setShapes(s), setFailed(false)),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [fine]);

  useEffect(() => {
    const el = svg.current!;
    const sizes = new ResizeObserver(() => {
      const { width, height } = el.getBoundingClientRect();
      // The still picture fills its frame; the map fits inside it.
      const fit = still ? Math.max : Math.min;
      if (width) setScale(fit(width / WIDTH, height / HEIGHT));
    });
    sizes.observe(el);
    return () => sizes.disconnect();
  }, [still]);

  useEffect(() => {
    if (still) return;
    const el = select(svg.current!);
    const z = zoom<SVGSVGElement, unknown>()
      .extent([[0, 0], [WIDTH, HEIGHT]])
      .translateExtent([[0, 0], [WIDTH, HEIGHT]])
      .scaleExtent([1, MAX_ZOOM])
      .on('zoom', (e: { transform: ZoomTransform }) => setView(e.transform));
    behavior.current = z;
    el.call(z);
    return () => {
      el.on('.zoom', null);
    };
  }, [still]);

  function zoomBy(factor: number) {
    const el = select(svg.current!);
    const at = points.find((p) => p.id === selected);
    // Zooming in goes towards the chosen site, or else the middle.
    if (at && factor > 1) {
      const [x, y] = project(at.latitude, at.longitude);
      const k = Math.min(MAX_ZOOM, view.k * factor);
      behavior.current!.transform(el, zoomIdentity.translate(WIDTH / 2, HEIGHT / 2).scale(k).translate(-x, -y));
    } else behavior.current!.scaleBy(el, factor);
  }

  const unit = 1 / (scale * view.k);
  // The chosen one is drawn last, on top.
  const ordered = [...points].sort((a, b) => Number(a.id === selected) - Number(b.id === selected));

  return (
    <div className={`st-map${still ? ' st-map--still' : ''}`}>
      <svg
        ref={svg}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        preserveAspectRatio={still ? 'xMidYMid slice' : 'xMidYMid meet'}
        role={still ? 'img' : 'group'}
        aria-label={still ? `Map around ${first?.label}` : 'Map of sites'}
        onClick={() => onSelect?.(null)}
      >
        <g transform={view.toString()}>
          <Land shapes={shapes} />
          {ordered.map((p) => {
            const [x, y] = project(p.latitude, p.longitude);
            const on = p.id === selected;
            const act = onSelect && {
              role: 'button',
              tabIndex: 0,
              'aria-label': p.label,
              'aria-pressed': on,
              onClick: (e: { stopPropagation: () => void }) => {
                e.stopPropagation();
                onSelect(p.id);
              },
              onKeyDown: (e: { key: string; preventDefault: () => void }) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onSelect(p.id);
              },
            };
            return (
              <g key={p.id} className="st-dot" data-tone={p.tone} data-on={on || undefined} data-hollow={p.hollow || undefined} {...act}>
                {/* Easier to hit with a finger than the dot itself. */}
                <circle cx={x} cy={y} r={13 * unit} fill="transparent" />
                <circle className="st-dot__mark" cx={x} cy={y} r={(on || still ? 8 : 5.5) * unit} />
                <title>{p.label}</title>
              </g>
            );
          })}
        </g>
      </svg>
      {children && <div className="st-map__card">{children}</div>}
      {failed && !shapes && <p className="st-map__note hh-meta">The outlines could not be loaded.</p>}
      {!still && (
        <div className="st-map__buttons">
          <IconButton icon={Plus} label="Zoom in" small disabled={view.k >= MAX_ZOOM} onClick={() => zoomBy(2)} />
          <IconButton icon={Minus} label="Zoom out" small disabled={view.k <= 1} onClick={() => zoomBy(0.5)} />
          <IconButton
            icon={LocateFixed}
            label="Whole world"
            small
            disabled={view.k <= 1}
            onClick={() => behavior.current!.transform(select(svg.current!), zoomIdentity)}
          />
        </div>
      )}
    </div>
  );
}

/** The outlines are thousands of points: drawn once, not at every movement. */
const Land = memo(function Land({ shapes }: { shapes: Shapes | null }) {
  return (
    <>
      <path className="st-sea" d={SPHERE} />
      {shapes && (
        <>
          <path className="st-land" d={shapes.land} />
          <path className="st-borders" d={shapes.borders} />
        </>
      )}
    </>
  );
});
