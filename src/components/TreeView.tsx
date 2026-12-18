/**
 * Neighbour-joining tree over whatever populations the filters leave visible.
 *
 * Rectangular cladogram rather than a radial one: with 245 tips the labels have
 * to be readable, and a rectangular layout gives every tip its own horizontal
 * line. Horizontal distance is real FST; vertical position is only ordering.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { useAtlas, visiblePopulations } from '../store/useAtlas.ts';
import ViewNote from './ViewNote.tsx';
import { COMPONENT_META, fst } from '../data/index.ts';
import { leaves, maxDepth, neighbourJoin } from '../utils/nj.ts';
import type { NjNode } from '../utils/nj.ts';
import type { Component, Population } from '../types/genetics.ts';

interface Row {
  node: NjNode;
  pop?: Population;
  x: number;
  y: number;
}

export default function TreeView() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 900, h: 600 });
  const [scroll, setScroll] = useState(0);
  const [zoom, setZoom] = useState(1);

  const regions = useAtlas((s) => s.regions);
  const eras = useAtlas((s) => s.eras);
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

  const pops = useMemo(
    () => visiblePopulations({ regions, eras } as Parameters<typeof visiblePopulations>[0]),
    [regions, eras],
  );
  const byId = useMemo(() => new Map(pops.map((p) => [p.id, p])), [pops]);

  /**
   * The tree is rebuilt whenever the filters change, which is the point: it is
   * a tree of what you are looking at, not a fixed one with branches hidden.
   * O(n^3) on 245 tips is a few hundred ms, so it is memoised and nothing else
   * in the view depends on it.
   */
  const tree = useMemo(() => {
    if (pops.length < 2) return null;
    const taxa = pops.map((p) => ({ id: p.id, name: p.name }));
    const index = new Map(pops.map((p) => [p.id, p]));
    return neighbourJoin(taxa, (a, b) => fst(index.get(a)!, index.get(b)!));
  }, [pops]);

  const layout = useMemo(() => {
    if (!tree) return null;
    const tips = leaves(tree);
    const height = maxDepth(tree) || 1;
    const rowH = 15;
    const rows: Row[] = [];
    let order = 0;

    // Post-order: a tip takes the next slot, an internal node the mean of its
    // children, which is what makes the branches meet cleanly.
    const place = (n: NjNode, depth: number): Row => {
      const x = depth + n.length;
      if (!n.children.length) {
        const row: Row = { node: n, pop: byId.get(n.popId!), x, y: order++ * rowH };
        rows.push(row);
        return row;
      }
      const kids = n.children.map((c) => place(c, x));
      const row: Row = {
        node: n,
        x,
        y: kids.reduce((a, k) => a + k.y, 0) / kids.length,
      };
      rows.push(row);
      return row;
    };
    place(tree, 0);
    return { rows, tips, height, rowH, total: tips.length * rowH + 40 };
  }, [tree, byId]);

  const maxScroll = Math.max(0, (layout?.total ?? 0) - size.h + 120);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !layout) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size.w * dpr;
    cv.height = size.h * dpr;
    cv.style.width = `${size.w}px`;
    cv.style.height = `${size.h}px`;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0B0F19';
    ctx.fillRect(0, 0, size.w, size.h);

    const labelW = 190;
    const padL = 16;
    const plotW = Math.max(120, size.w - labelW - padL - 20);
    const sx = (x: number) => padL + (x / layout.height) * plotW * zoom;
    const topPad = 64;
    const sy = (y: number) => y - scroll + topPad;
    // Tip names live in their own column at the right, the way tree viewers draw
    // them. Drawn at the tip's own x they collided with every branch to their
    // right, and the column the layout already reserves sat empty.
    const labelX = size.w - labelW + 10;

    const rowOf = new Map(layout.rows.map((r) => [r.node, r]));
    const focusId = selectedId ?? hoverId;

    // Highlight the path from the root down to the focused tip.
    const onPath = new Set<NjNode>();
    if (focusId) {
      const mark = (n: NjNode, trail: NjNode[]): boolean => {
        const here = [...trail, n];
        if (n.popId === focusId) {
          here.forEach((t) => onPath.add(t));
          return true;
        }
        return n.children.some((c) => mark(c, here));
      };
      if (tree) mark(tree, []);
    }

    // --- axis ---
    ctx.strokeStyle = 'rgba(148,163,184,0.18)';
    ctx.fillStyle = '#64748b';
    ctx.font = '10px ui-sans-serif, system-ui, sans-serif';
    ctx.lineWidth = 1;
    const ticks = 5;
    for (let i = 0; i <= ticks; i++) {
      const v = (layout.height * i) / ticks;
      const x = sx(v);
      if (x > size.w - labelW) continue;
      ctx.beginPath();
      ctx.moveTo(x, topPad - 14);
      ctx.lineTo(x, size.h);
      ctx.strokeStyle = i === 0 ? 'rgba(148,163,184,0.25)' : 'rgba(148,163,184,0.07)';
      ctx.stroke();
      ctx.fillText(v.toFixed(3), x + 3, topPad - 18);
    }
    ctx.fillStyle = '#64748b';
    ctx.fillText('branch length = FST', padL, topPad - 34);

    // --- branches ---
    for (const r of layout.rows) {
      if (!r.node.children.length) continue;
      const kids = r.node.children.map((c) => rowOf.get(c)!);
      const hot = onPath.has(r.node);
      ctx.strokeStyle = hot ? 'rgba(56,189,248,0.95)' : 'rgba(148,163,184,0.5)';
      ctx.lineWidth = hot ? 2 : 1;
      // Vertical connector joining the children.
      const ys = kids.map((k) => sy(k.y));
      ctx.beginPath();
      ctx.moveTo(sx(r.x), Math.min(...ys));
      ctx.lineTo(sx(r.x), Math.max(...ys));
      ctx.stroke();
      // Horizontal arm out to each child.
      for (const k of kids) {
        const kHot = onPath.has(k.node);
        ctx.strokeStyle = kHot ? 'rgba(56,189,248,0.95)' : 'rgba(148,163,184,0.5)';
        ctx.lineWidth = kHot ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(sx(r.x), sy(k.y));
        ctx.lineTo(sx(k.x), sy(k.y));
        ctx.stroke();
      }
    }

    // --- tips ---
    ctx.textBaseline = 'middle';
    for (const r of layout.rows) {
      if (r.node.children.length) continue;
      const y = sy(r.y);
      if (y < topPad - 10 || y > size.h + 10) continue;
      const isFocus = r.node.popId === focusId;
      const x = sx(r.x);

      if (isFocus) {
        ctx.fillStyle = 'rgba(56,189,248,0.10)';
        ctx.fillRect(0, y - layout.rowH / 2, size.w, layout.rowH);
      }

      // A dot in the population's dominant ancestry colour.
      if (r.pop) {
        let best: [string, number] = ['', -1];
        for (const [c, v] of Object.entries(r.pop.mix))
          if ((v as number) > best[1]) best = [c, v as number];
        ctx.beginPath();
        ctx.arc(x + 4, y, isFocus ? 4 : 2.6, 0, Math.PI * 2);
        ctx.fillStyle = COMPONENT_META[best[0] as Component]?.color ?? '#94a3b8';
        ctx.fill();
      }

      // A faint leader line, so a name far from its tip is still traceable.
      if (labelX - x > 14) {
        ctx.save();
        ctx.setLineDash([1, 3]);
        ctx.strokeStyle = isFocus ? 'rgba(56,189,248,0.5)' : 'rgba(148,163,184,0.2)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 9, y);
        ctx.lineTo(labelX - 5, y);
        ctx.stroke();
        ctx.restore();
      }

      ctx.font = `${isFocus ? '600 ' : ''}11px ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = isFocus
        ? '#fff'
        : r.pop?.kind === 'ancient'
          ? '#fde68a'
          : '#cbd5e1';
      // Trim to the column's real width rather than a fixed character count,
      // which cut short names and let wide ones overflow.
      let name = r.pop?.name ?? r.node.name;
      const room = labelW - 16;
      if (ctx.measureText(name).width > room) {
        while (name.length > 1 && ctx.measureText(`${name}…`).width > room) name = name.slice(0, -1);
        name = `${name}…`;
      }
      ctx.fillText(name, labelX, y);
    }
  }, [layout, size, scroll, zoom, selectedId, hoverId, tree]);

  /** Which tip is under the pointer. */
  const tipAt = (my: number): string | null => {
    if (!layout) return null;
    const y = my - 64 + scroll;
    const i = Math.round(y / layout.rowH);
    const tip = layout.tips[i];
    if (!tip) return null;
    return Math.abs(i * layout.rowH - y) < layout.rowH ? (tip.popId ?? null) : null;
  };

  const exportTree = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const a = document.createElement('a');
    a.download = 'phyloatlas-tree.png';
    a.href = cv.toDataURL('image/png');
    a.click();
  };

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-pointer"
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            setZoom((z) => Math.min(8, Math.max(0.5, z * (e.deltaY < 0 ? 1.12 : 1 / 1.12))));
            return;
          }
          setScroll((s) => Math.min(maxScroll, Math.max(0, s + e.deltaY)));
        }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          hover(tipAt(e.clientY - r.top));
        }}
        onMouseLeave={() => hover(null)}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const id = tipAt(e.clientY - r.top);
          if (id) select(id);
        }}
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
        <ViewNote id="tree" title="Neighbour-joining tree">
          of the {layout?.tips.length ?? 0} populations your filters leave visible, rebuilt
          whenever you change them. Horizontal distance is F<sub>ST</sub>; vertical order is only
          spacing and carries no meaning. A long branch means a drifted population, not an early
          split &mdash; this is a picture of genetic distance, <b className="text-slate-300">not a
          dated family tree</b>, and nothing here converts branch length to years. Scroll to pan,
          Ctrl-scroll to stretch.
        </ViewNote>
        <button
          onClick={exportTree}
          className="pointer-events-auto flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-300 backdrop-blur hover:bg-white/10"
        >
          <Download size={13} />
          Save PNG
        </button>
      </div>
    </div>
  );
}
