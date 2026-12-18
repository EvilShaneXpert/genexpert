/**
 * The plotting core shared by the PCA scatter and the world map.
 *
 * Both draw the same thing -- every visible population as a dot at a position
 * the caller supplies -- so only the projection differs. Keeping one canvas,
 * one hit test and one label-collision pass means the two views cannot drift
 * apart in behaviour, and a fix to either is a fix to both.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LINEAGE_COLORS, lineageOf } from '../data/index.ts';
import { useAtlas, visiblePopulations } from '../store/useAtlas.ts';
import type { GraphEntity } from '../types/genetics.ts';

export interface PlotPoint {
  id: string;
  name: string;
  /** Position in data units; the caller decides what those mean. */
  x: number;
  y: number;
  entity: GraphEntity | null;
  ancient: boolean;
  /** Set for the user's own samples, which are drawn with a glowing ring. */
  user?: boolean;
  /** Ids this point was bred from; drawn as dashed lines back to them. */
  parents?: [string, string];
  colour: string;
}

interface Props {
  points: PlotPoint[];
  /** Data-unit bounds to fit into the canvas. */
  domain: { x0: number; x1: number; y0: number; y1: number };
  /** Draw beneath the points, in screen space. */
  backdrop?: (ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => [number, number], w: number, h: number) => void;
  /** Flip the vertical axis (latitude goes up, PCA does not care). */
  flipY?: boolean;
  padding?: number;
}

export function colourFor(e: GraphEntity | null): string {
  if (!e) return '#e879f9';
  if (e.kind === 'cluster') return '#94a3b8';
  return LINEAGE_COLORS[lineageOf(e.mix)] ?? '#94a3b8';
}

export default function ScatterCanvas({ points, domain, backdrop, flipY, padding = 48 }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 900, h: 620 });
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; vx: number; vy: number } | null>(null);

  const selectedId = useAtlas((s) => s.selectedId);
  const hoverId = useAtlas((s) => s.hoverId);
  const select = useAtlas((s) => s.select);
  const hover = useAtlas((s) => s.hover);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(320, r.width), h: Math.max(240, r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** Data units to screen pixels, including pan and zoom. */
  const toScreen = useCallback(
    (x: number, y: number): [number, number] => {
      const sx = (domain.x1 - domain.x0) || 1;
      const sy = (domain.y1 - domain.y0) || 1;
      const w = size.w - padding * 2;
      const h = size.h - padding * 2;
      const scale = Math.min(w / sx, h / sy);
      const cx = padding + w / 2 + ((x - (domain.x0 + domain.x1) / 2) * scale);
      const ry = (y - (domain.y0 + domain.y1) / 2) * scale;
      const cy = padding + h / 2 + (flipY ? -ry : ry);
      return [cx * view.k + view.x, cy * view.k + view.y];
    },
    [domain, size, padding, flipY, view],
  );

  const placed = useMemo(
    () => points.map((p) => ({ p, s: toScreen(p.x, p.y) })),
    [points, toScreen],
  );

  const hitTest = useCallback(
    (mx: number, my: number) => {
      let best: { id: string; d: number } | null = null;
      for (const { p, s } of placed) {
        const d = Math.hypot(s[0] - mx, s[1] - my);
        const r = p.user ? 13 : 9;
        if (d < r && (!best || d < best.d)) best = { id: p.id, d };
      }
      return best?.id ?? null;
    },
    [placed],
  );

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size.w * dpr;
    cv.height = size.h * dpr;
    cv.style.width = `${size.w}px`;
    cv.style.height = `${size.h}px`;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);

    if (backdrop) {
      ctx.save();
      backdrop(ctx, toScreen, size.w, size.h);
      ctx.restore();
    }

    const focus = selectedId ?? hoverId;
    // Labels are placed greedily, biggest dot first, and skipped where they
    // would overlap one already drawn: at 245 points every label collides.
    const taken: Array<[number, number, number, number]> = [];
    const order = [...placed].sort(
      (a, b) => Number(!!b.p.user) - Number(!!a.p.user) || Number(b.p.ancient) - Number(a.p.ancient),
    );

    // Dashed lines from a simulated child back to the two populations it was
    // bred from, drawn first so they pass behind every dot.
    const at = new Map(placed.map((q) => [q.p.id, q.s]));
    for (const { p, s } of placed) {
      if (!p.parents) continue;
      for (const pid of p.parents) {
        const par = at.get(pid);
        if (!par) continue;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(232,121,249,0.6)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(s[0], s[1]);
        ctx.lineTo(par[0], par[1]);
        ctx.stroke();
        ctx.restore();
      }
    }

    for (const { p, s } of placed) {
      const isFocus = p.id === focus;
      const r = p.user ? 7 : p.ancient ? 5.5 : 4;
      ctx.globalAlpha = focus && !isFocus ? 0.45 : 1;

      if (p.user) {
        ctx.beginPath();
        ctx.arc(s[0], s[1], r + 6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(232,121,249,0.18)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(s[0], s[1], r + 3, 0, Math.PI * 2);
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(s[0], s[1], isFocus ? r + 1.5 : r, 0, Math.PI * 2);
      ctx.fillStyle = p.colour;
      ctx.fill();
      if (p.ancient) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (isFocus) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    for (const { p, s } of order) {
      const isFocus = p.id === focus;
      if (!p.user && !p.ancient && !isFocus && placed.length > 60) continue;
      const text = p.name;
      const w = ctx.measureText(text).width;
      const x = s[0] + 9;
      const y = s[1];
      const box: [number, number, number, number] = [x, y - 7, w, 14];
      const clash = taken.some(
        (t) => box[0] < t[0] + t[2] && box[0] + box[2] > t[0] && box[1] < t[1] + t[3] && box[1] + box[3] > t[1],
      );
      if (clash && !isFocus && !p.user) continue;
      taken.push(box);
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      ctx.fillRect(x - 2, y - 7, w + 4, 14);
      ctx.fillStyle = p.user ? '#f5d0fe' : isFocus ? '#fff' : p.ancient ? '#fde68a' : '#cbd5e1';
      ctx.fillText(text, x, y);
    }
  }, [placed, size, backdrop, toScreen, selectedId, hoverId]);

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={ref}
        className="block h-full w-full cursor-crosshair"
        onMouseDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          dragRef.current = { x: e.clientX - r.left, y: e.clientY - r.top, vx: view.x, vy: view.y };
        }}
        onMouseUp={() => { dragRef.current = null; }}
        onMouseLeave={() => { dragRef.current = null; hover(null); }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - r.left;
          const my = e.clientY - r.top;
          const d = dragRef.current;
          if (d && e.buttons === 1) {
            setView((v) => ({ ...v, x: d.vx + (mx - d.x), y: d.vy + (my - d.y) }));
            return;
          }
          hover(hitTest(mx, my));
        }}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const id = hitTest(e.clientX - r.left, e.clientY - r.top);
          if (id) select(id);
        }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - r.left;
          const my = e.clientY - r.top;
          setView((v) => {
            const k = Math.min(8, Math.max(0.6, v.k * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
            const ratio = k / v.k;
            return { k, x: mx - (mx - v.x) * ratio, y: my - (my - v.y) * ratio };
          });
        }}
      />
      {(view.k !== 1 || view.x !== 0 || view.y !== 0) && (
        <button
          onClick={() => setView({ k: 1, x: 0, y: 0 })}
          className="absolute bottom-4 right-4 rounded-lg border border-white/10 bg-slate-900/80 px-3 py-1.5 text-xs backdrop-blur hover:bg-white/10"
        >
          Reset view
        </button>
      )}
    </div>
  );
}

/** The populations both views draw, honouring the sidebar filters. */
export function useVisiblePoints() {
  const regions = useAtlas((s) => s.regions);
  const eras = useAtlas((s) => s.eras);
  // Subscribing to the two filter sets rather than the whole store keeps this
  // from re-running on every hover.
  return useMemo(
    () => visiblePopulations({ regions, eras } as Parameters<typeof visiblePopulations>[0]),
    [regions, eras],
  );
}
