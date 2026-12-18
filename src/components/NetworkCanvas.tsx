/**
 * Canvas graph with semantic zoom.
 *
 * Everything is drawn on a 2D canvas rather than as DOM or SVG nodes, so the
 * frame cost stays flat as the dataset grows: 240 nodes and a few thousand
 * edges redraw in one pass. Zooming past set thresholds opens tier 2 and then
 * tier 3 clusters.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import HoverTooltip from './HoverTooltip.tsx';
import { interpolatePlasma } from 'd3-scale-chromatic';
import { Minus, Plus, Maximize2 } from 'lucide-react';
import {
  COMPONENT_META,
  LINEAGE_COLORS,
  ANCESTRY_LAYERS,
  lineageOf,
} from '../data/index.ts';
import { bounds, computeEdges, placementOf, ADMIXTURE_ALL } from '../utils/layout.ts';
import { isOpen, representativeOf, useAtlas, visibleEntities } from '../store/useAtlas.ts';
import type { AtlasState } from '../store/useAtlas.ts';
import type { Component, GraphEntity } from '../types/genetics.ts';

interface View {
  k: number;
  x: number;
  y: number;
}

/** Zoom levels at which the next tier of clusters opens. */
const TIER2_AT = 0.85;
const TIER3_AT = 1.5;

const layerShare = (e: GraphEntity, active: Set<string>): number => {
  if (!active.size) return 0;
  let total = 0;
  for (const layer of ANCESTRY_LAYERS) {
    if (!active.has(layer.name)) continue;
    for (const [k, f] of Object.entries(layer.weights)) {
      total += (f as number) * (e.mix[k as Component] ?? 0);
    }
  }
  return Math.min(100, total);
};

export default function NetworkCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ k: 0.55, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** True while a camera move came from fitTo rather than the user's wheel. */
  const programmaticRef = useRef(false);
  const [tip, setTip] = useState<{ x: number; y: number; e: GraphEntity } | null>(null);

  const state = useAtlas();
  const {
    selectedId, hoverId, comparisonA, comparisonB, path, activeLayers,
    maxFst, showFstEdges, showAdmixtureEdges, pickingSecond,
  } = state;

  const visible = useMemo(() => visibleEntities(state), [
    state.tier, state.expanded, state.collapsed, state.eras, state.regions,
  ]);

  /**
   * Clock for the admixture flow particles. Idles unless a node is focused,
   * so a resting graph does not repaint continuously.
   */
  const [flowPhase, setFlowPhase] = useState(0);
  const flowing = Boolean(selectedId ?? hoverId) && showAdmixtureEdges;
  useEffect(() => {
    if (!flowing) return;
    let raf = 0;
    const tick = () => {
      setFlowPhase((t) => t + 0.006);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [flowing]);

  const edges = useMemo(
    () => computeEdges(visible, {
      showFst: showFstEdges,
      showAdmixture: showAdmixtureEdges,
      maxFst,
      perNode: 3,
      focusId: selectedId ?? hoverId,
    }),
    [visible, showFstEdges, showAdmixtureEdges, maxFst, selectedId, hoverId],
  );

  const maxLayerShare = useMemo(() => {
    if (!activeLayers.size) return 1;
    return Math.max(1, ...visible.map((e) => layerShare(e, activeLayers)));
  }, [visible, activeLayers]);

  // Zoom drives the detail tier -- but only when the user did the zooming.
  // Fitting the view is a camera move, not a request for less detail: letting it
  // set the tier would undo Expand all the instant it was applied.
  useEffect(() => {
    if (programmaticRef.current) {
      programmaticRef.current = false;
      return;
    }
    const t = view.k >= TIER3_AT ? 3 : view.k >= TIER2_AT ? 2 : 1;
    state.setTier(t);
  }, [view.k]);

  const fitTo = useCallback(
    (list: GraphEntity[], pad = 120) => {
      const el = wrapRef.current;
      if (!el || !list.length) return;
      const w = el.clientWidth;
      const h = el.clientHeight;
      const b = bounds(list);
      const k = Math.min(3, Math.max(0.12, 0.92 / Math.max((b.x1 - b.x0 + pad) / w, (b.y1 - b.y0 + pad) / h)));
      programmaticRef.current = true;
      setView({ k, x: w / 2 - k * (b.x0 + b.x1) / 2, y: h / 2 - k * (b.y0 + b.y1) / 2 });
    },
    [],
  );

  // Initial fit, and again whenever Expand all / Collapse changes the whole view.
  useEffect(() => {
    const id = requestAnimationFrame(() => fitTo(visibleEntities(useAtlas.getState())));
    return () => cancelAnimationFrame(id);
  }, [state.fitNonce]);

  // Fly to the selection or the comparison path.
  useEffect(() => {
    const focus = path?.nodes.length
      ? (path.nodes.map((n) => representativeOf(useAtlas.getState(), n.id)).filter(Boolean) as GraphEntity[])
      : selectedId
        ? ([representativeOf(useAtlas.getState(), selectedId)].filter(Boolean) as GraphEntity[])
        : [];
    if (!focus.length) return;
    const el = wrapRef.current;
    if (!el) return;
    if (focus.length === 1) {
      const p = placementOf(focus[0]);
      const k = Math.max(viewRef.current.k, TIER3_AT);
      setView({ k, x: (el.clientWidth - 440) / 2 - k * p.x, y: el.clientHeight / 2 - k * p.y });
    } else {
      fitTo(focus, 260);
    }
  }, [selectedId, comparisonA, comparisonB]);

  // ----------------------------------------------------------------- drawing
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frame = 0;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = wrap.clientWidth;
      const h = wrap.clientHeight;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(view.x, view.y);
      ctx.scale(view.k, view.k);

      const st = useAtlas.getState();
      const focusId = hoverId ?? selectedId;
      const focus = focusId ? representativeOf(st, focusId) : null;
      const pathSet = new Set(
        (path?.nodes ?? []).map((n) => representativeOf(st, n.id)?.id).filter(Boolean) as string[],
      );
      const comparing = Boolean(comparisonA && comparisonB && !hoverId);

      const connected = new Set<string>();
      if (focus) {
        connected.add(focus.id);
        for (const e of edges) {
          if (e.a.id === focus.id) connected.add(e.b.id);
          else if (e.b.id === focus.id) connected.add(e.a.id);
        }
      }
      const lit = (e: GraphEntity) =>
        comparing ? pathSet.has(e.id) : !focus || connected.has(e.id);

      // --- edges
      for (const edge of edges) {
        const on = focus ? connected.has(edge.a.id) && connected.has(edge.b.id) &&
          (edge.a.id === focus.id || edge.b.id === focus.id) : false;
        const alpha = comparing ? 0.05 : focus ? (on ? 0.95 : 0.05) : edge.kind === 'fst' ? 0.3 : 0.4;
        if (alpha < 0.02) continue;
        const pa = placementOf(edge.a);
        const pb = placementOf(edge.b);
        ctx.globalAlpha = alpha;
        if (edge.kind === 'fst') {
          ctx.strokeStyle = '#7dd3fc';
          ctx.lineWidth = Math.max(0.5, (4.2 - edge.v * 45)) / view.k ** 0.25;
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        } else {
          const colour = LINEAGE_COLORS[lineageOf(edge.a.mix)] ?? '#f97316';
          const dx = pb.x - pa.x;
          const dy = pb.y - pa.y;
          const len = Math.hypot(dx, dy) || 1;
          const ex = pb.x - (dx / len) * (pb.r + 3);
          const ey = pb.y - (dy / len) * (pb.r + 3);
          const cx = (pa.x + ex) / 2 - dy * 0.14;
          const cy = (pa.y + ey) / 2 + dx * 0.14;
          ctx.strokeStyle = colour;
          ctx.lineWidth = 1.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.quadraticCurveTo(cx, cy, ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);

          // Beads riding the same curve, so the ancestry visibly flows from the
          // source into the population rather than just being joined to it.
          if (flowing && alpha > 0.5) {
            const beads = 5;
            ctx.save();
            ctx.shadowColor = colour;
            ctx.shadowBlur = 6;
            for (let bi = 0; bi < beads; bi++) {
              const t = (flowPhase + bi / beads) % 1;
              const mt = 1 - t;
              // Quadratic Bezier at t, matching the curve drawn just above.
              const bx = mt * mt * pa.x + 2 * mt * t * cx + t * t * ex;
              const by = mt * mt * pa.y + 2 * mt * t * cy + t * t * ey;
              ctx.globalAlpha = alpha * Math.min(1, Math.min(t, 1 - t) * 6);
              ctx.beginPath();
              ctx.arc(bx, by, 2.1, 0, Math.PI * 2);
              ctx.fillStyle = '#fed7aa';
              ctx.fill();
            }
            ctx.restore();
          }

          // arrow head, pointing along the curve's final tangent
          const ang = Math.atan2(ey - cy, ex - cx);
          ctx.fillStyle = colour;
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - 7 * Math.cos(ang - 0.4), ey - 7 * Math.sin(ang - 0.4));
          ctx.lineTo(ex - 7 * Math.cos(ang + 0.4), ey - 7 * Math.sin(ang + 0.4));
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      // --- comparison path ribbon
      if (path && path.nodes.length > 1) {
        const pts = path.nodes
          .map((n) => representativeOf(st, n.id))
          .filter(Boolean)
          .map((e) => placementOf(e as GraphEntity));
        ctx.strokeStyle = '#f0abfc';
        ctx.lineWidth = 3.5 / view.k ** 0.3;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.shadowColor = '#e879f9';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // --- nodes
      for (const e of visible) {
        const p = placementOf(e);
        const on = lit(e);
        const share = layerShare(e, activeLayers);
        const dimmed = !on || (activeLayers.size > 0 && share < 1);
        ctx.globalAlpha = on ? (activeLayers.size && share < 1 ? 0.35 : 1) : 0.12;

        const isSel = e.id === selectedId || e.id === comparisonA || e.id === comparisonB;
        const r = p.r + (isSel ? 4 : 0);

        if (e.kind === 'cluster') {
          ctx.fillStyle = activeLayers.size
            ? interpolatePlasma(share / maxLayerShare)
            : 'rgba(15,23,42,.88)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.22)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
          if (!activeLayers.size) drawPie(ctx, e, p.x, p.y, r - 1, r - 6);
          ctx.fillStyle = '#fff';
          ctx.font = `700 ${Math.max(10, r * 0.72)}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(e.memberIds.length), p.x, p.y);
        } else if (e.kind === 'ancient') {
          ctx.fillStyle = '#0b1220';
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = activeLayers.size
            ? interpolatePlasma(share / maxLayerShare)
            : LINEAGE_COLORS[lineageOf(e.mix)] ?? '#94a3b8';
          ctx.lineWidth = 2.6;
          ctx.stroke();
        } else {
          if (activeLayers.size) {
            ctx.fillStyle = share < 1 ? '#1e293b' : interpolatePlasma(share / maxLayerShare);
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          } else if (view.k > 1.1) {
            drawPie(ctx, e, p.x, p.y, r, 0);
          } else {
            ctx.fillStyle = LINEAGE_COLORS[lineageOf(e.mix)] ?? '#94a3b8';
            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(255,255,255,.35)';
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }

        if (isSel) {
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r + 5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Clusters always keep their label: they are how you navigate. Smaller
        // nodes drop theirs when zoomed far out, where they would only collide.
        const showLabel = e.kind === 'cluster' ? true : view.k > 0.45;
        if (showLabel && !dimmed) {
          const size = e.kind === 'cluster' ? 13 / Math.max(0.6, Math.min(1, view.k)) : 11;
          ctx.font = `${e.kind === 'modern' ? 600 : 400} ${size}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = '#020617';
          ctx.lineJoin = 'round';
          ctx.strokeText(e.name, p.x, p.y + r + 4);
          ctx.fillStyle = e.kind === 'ancient' ? '#cbd5e1' : '#f1f5f9';
          ctx.fillText(e.name, p.x, p.y + r + 4);
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    };

    const loop = () => {
      draw();
      frame = 0;
    };
    frame = requestAnimationFrame(loop);
    const ro = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(loop);
    });
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [view, visible, edges, selectedId, hoverId, comparisonA, comparisonB, path, activeLayers, maxLayerShare, flowing, flowPhase]);

  // ------------------------------------------------------------ interaction
  const hitTest = useCallback(
    (clientX: number, clientY: number): GraphEntity | null => {
      const el = wrapRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = (clientX - rect.left - view.x) / view.k;
      const y = (clientY - rect.top - view.y) / view.k;
      let best: GraphEntity | null = null;
      let bestD = Infinity;
      for (const e of visible) {
        const p = placementOf(e);
        const d = Math.hypot(p.x - x, p.y - y);
        if (d <= p.r + 6 && d < bestD) {
          bestD = d;
          best = e;
        }
      }
      return best;
    },
    [visible, view],
  );

  const onPointerDown = (ev: React.PointerEvent) => {
    dragRef.current = { x: ev.clientX, y: ev.clientY, moved: false };
    (ev.target as Element).setPointerCapture?.(ev.pointerId);
  };

  const onPointerMove = (ev: React.PointerEvent) => {
    const d = dragRef.current;
    if (d) {
      const dx = ev.clientX - d.x;
      const dy = ev.clientY - d.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        d.moved = true;
        d.x = ev.clientX;
        d.y = ev.clientY;
        setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
      }
      return;
    }
    const hit = hitTest(ev.clientX, ev.clientY);
    state.hover(hit?.id ?? null);
    const rect = wrapRef.current!.getBoundingClientRect();
    setTip(hit ? { x: ev.clientX - rect.left, y: ev.clientY - rect.top, e: hit } : null);
  };

  const onPointerUp = (ev: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (d?.moved) return;
    const hit = hitTest(ev.clientX, ev.clientY);
    if (!hit) {
      if (!pickingSecond) state.select(null);
      return;
    }
    if (hit.kind === 'cluster') {
      state.toggleExpand(hit.id);
      if (!isOpen(useAtlas.getState(), hit)) state.select(hit.id);
      return;
    }
    if ((pickingSecond || ev.shiftKey) && comparisonA && comparisonA !== hit.id) {
      state.compare(comparisonA, hit.id);
      return;
    }
    if (ev.shiftKey && selectedId && selectedId !== hit.id) {
      state.compare(selectedId, hit.id);
      return;
    }
    state.select(hit.id);
  };

  const onWheel = (ev: React.WheelEvent) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    setView((v) => {
      const k = Math.min(6, Math.max(0.12, v.k * Math.exp(-ev.deltaY * 0.0016)));
      return { k, x: mx - (mx - v.x) * (k / v.k), y: my - (my - v.y) * (k / v.k) };
    });
  };

  const zoomBy = (f: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const mx = el.clientWidth / 2;
    const my = el.clientHeight / 2;
    setView((v) => {
      const k = Math.min(6, Math.max(0.12, v.k * f));
      return { k, x: mx - (mx - v.x) * (k / v.k), y: my - (my - v.y) * (k / v.k) };
    });
  };

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        style={{ cursor: dragRef.current?.moved ? 'grabbing' : hoverId ? 'pointer' : 'grab' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => { dragRef.current = null; state.hover(null); setTip(null); }}
        onWheel={onWheel}
      />

      <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 text-xs">
        <span className="rounded-lg border border-white/10 bg-slate-900/70 px-3 py-2 backdrop-blur">
          {state.tier === 1
            ? 'Regions — click or zoom in to open'
            : state.tier === 2
              ? 'Sub-regions — zoom in for populations'
              : `${visible.length} populations shown`}
          {showAdmixtureEdges && visible.length > ADMIXTURE_ALL && (
            <span className="text-slate-400">
              {' · '}hover a node for its ancestry arrows
            </span>
          )}
        </span>
      </div>

      <div className="absolute bottom-4 left-4 flex flex-col overflow-hidden rounded-lg border border-white/10 bg-slate-900/70 backdrop-blur">
        <button onClick={() => zoomBy(1.4)} aria-label="Zoom in" className="grid h-11 w-11 place-items-center hover:bg-white/10"><Plus size={16} /></button>
        <button onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out" className="grid h-11 w-11 place-items-center border-t border-white/10 hover:bg-white/10"><Minus size={16} /></button>
        <button onClick={() => fitTo(visible)} aria-label="Fit to screen" className="grid h-11 w-11 place-items-center border-t border-white/10 hover:bg-white/10"><Maximize2 size={15} /></button>
      </div>

      {tip && (
        <HoverTooltip
          tip={{ x: tip.x, y: tip.y, entity: tip.e }}
          hostWidth={wrapRef.current?.clientWidth ?? 0}
          hostHeight={wrapRef.current?.clientHeight ?? 0}
          selectedId={selectedId}
        />
      )}
    </div>
  );
}

/** Draw a node's ancestry as a pie (or a ring, when inner > 0). */
function drawPie(
  ctx: CanvasRenderingContext2D,
  e: GraphEntity,
  cx: number,
  cy: number,
  outer: number,
  inner: number,
) {
  const parts = Object.entries(e.mix)
    .filter(([, v]) => (v ?? 0) > 0)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0));
  let angle = -Math.PI / 2;
  for (const [k, v] of parts) {
    const span = ((v ?? 0) / 100) * Math.PI * 2;
    ctx.fillStyle = COMPONENT_META[k as Component]?.color ?? '#64748b';
    ctx.beginPath();
    if (inner > 0) {
      ctx.arc(cx, cy, outer, angle, angle + span);
      ctx.arc(cx, cy, inner, angle + span, angle, true);
    } else {
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, outer, angle, angle + span);
    }
    ctx.closePath();
    ctx.fill();
    angle += span;
  }
}

export type { AtlasState };
