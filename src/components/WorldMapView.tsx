/**
 * Geographic view: every population on a real world map.
 *
 * Canvas rather than SVG, for the same reason the network view is: 245 pie
 * markers plus their arcs is more nodes than the DOM wants to re-layout on
 * every pan, and all of it redraws at once anyway.
 *
 * Coastlines are Natural Earth data shipped inside the bundle, so this works
 * with no network and no API key -- which is the point of an app that has to
 * open by double-clicking a file.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ViewNote from './ViewNote.tsx';
import { geoNaturalEarth1, geoPath, geoGraticule10 } from 'd3-geo';
import type { GeoProjection } from 'd3-geo';
import { interpolateInferno } from 'd3-scale-chromatic';
import { feature, mesh } from 'topojson-client';
import landTopo from 'world-atlas/land-50m.json';
import countryTopo from 'world-atlas/countries-110m.json';
import { Layers, Crosshair, Mountain, Hexagon, Sparkles } from 'lucide-react';
import { useAtlas, visiblePopulations } from '../store/useAtlas.ts';
import { LOCATIONS, NO_LOCATION } from '../data/geography.ts';
import { ANCESTRY_LAYERS, COMPONENT_META, neighbours } from '../data/index.ts';
import { greatCircle, spiderfy } from '../utils/mapGeo.ts';
import { BARRIERS, RIVERS } from '../data/barriers.ts';
import HoverTooltip from './HoverTooltip.tsx';
import { Delaunay } from 'd3-delaunay';
import type { Marker } from '../utils/mapGeo.ts';
import type { Component, Population } from '../types/genetics.ts';

const OCEAN = '#0B0F19';
const LAND_FILL = '#161E2E';
const BORDER = '#263248';

/** Arcs drawn per focused population, matching the network view's `perNode`. */
const PER_NODE = 3;

/** Width of the inspector overlay, matching its `sm:w-[440px]` class. */
const DRAWER_WIDTH = 440;

/**
 * How much of the map's right edge the inspector is covering.
 *
 * Below the drawer's own breakpoint it covers the pane completely, and there
 * is no uncovered strip to aim at, so treat it as covering nothing and centre
 * normally.
 */
function coveredWidth(paneWidth: number): number {
  return paneWidth >= 640 ? DRAWER_WIDTH : 0;
}

/* The topology ships as plain JSON; these two casts are the only place the
 * shape is asserted, and the shape is fixed by the package. */
const LAND = feature(landTopo as never, (landTopo as never as { objects: { land: never } }).objects.land);
const BORDERS = mesh(
  countryTopo as never,
  (countryTopo as never as { objects: { countries: never } }).objects.countries,
  (a: unknown, b: unknown) => a !== b,
);
const GRATICULE = geoGraticule10();

interface Pt {
  pop: Population;
  /** Drawn position, after fanning. */
  x: number;
  y: number;
  /** True position, for the leader line. */
  ax: number;
  ay: number;
  fanned: boolean;
  lonLat: [number, number];
}

export default function WorldMapView() {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ w: 960, h: 600 });
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const dragRef = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);

  const regions = useAtlas((s) => s.regions);
  const eras = useAtlas((s) => s.eras);
  const selectedId = useAtlas((s) => s.selectedId);
  const hoverId = useAtlas((s) => s.hoverId);
  const select = useAtlas((s) => s.select);
  const hover = useAtlas((s) => s.hover);
  const maxFst = useAtlas((s) => s.maxFst);
  const showFstEdges = useAtlas((s) => s.showFstEdges);
  const showAdmixtureEdges = useAtlas((s) => s.showAdmixtureEdges);
  const activeLayers = useAtlas((s) => s.activeLayers);
  const comparisonA = useAtlas((s) => s.comparisonA);
  const comparisonB = useAtlas((s) => s.comparisonB);
  const path = useAtlas((s) => s.path);
  const userSamples = useAtlas((s) => s.userSamples);

  const [pies, setPies] = useState(true);
  const [terrain, setTerrain] = useState(false);
  const [voronoi, setVoronoi] = useState(false);
  const [flow, setFlow] = useState(true);
  /** Advances only while something is selected, to drive the flow particles. */
  const [phase, setPhase] = useState(0);
  /** Pointer position for the hover card, in pane pixels. */
  const [tip, setTip] = useState<{ x: number; y: number; id: string } | null>(null);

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

  /** Natural Earth, fitted once to the pane and then panned/zoomed by transform. */
  const projection = useMemo<GeoProjection>(
    () => geoNaturalEarth1().fitExtent([[8, 8], [size.w - 8, size.h - 8]], LAND as never),
    [size.w, size.h],
  );

  const toScreen = useCallback(
    (lon: number, lat: number): [number, number] => {
      const p = projection([lon, lat]);
      if (!p) return [NaN, NaN];
      return [p[0] * view.k + view.x, p[1] * view.k + view.y];
    },
    [projection, view],
  );

  const pops = useMemo(
    () => visiblePopulations({ regions, eras } as Parameters<typeof visiblePopulations>[0]),
    [regions, eras],
  );

  /**
   * Drive the migration particles.
   *
   * Only runs while a population is focused and the layer is on, so an idle map
   * costs nothing: there is no point repainting 245 pies sixty times a second
   * to animate dashes that are not on screen.
   */
  const animating = flow && Boolean(selectedId ?? hoverId);
  useEffect(() => {
    if (!animating) return;
    let raf = 0;
    const tick = () => {
      setPhase((t) => t + 0.0055);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animating]);

  /** Project, then fan apart anything that lands on the same spot. */
  const points = useMemo<Pt[]>(() => {
    const placed: Array<{ pop: Population; lonLat: [number, number]; m: Marker }> = [];
    for (const p of pops) {
      const loc = LOCATIONS[p.id];
      if (!loc) continue;
      const s = toScreen(loc[1], loc[0]);
      if (!Number.isFinite(s[0])) continue;
      placed.push({ pop: p, lonLat: [loc[1], loc[0]], m: { id: p.id, sx: s[0], sy: s[1] } });
    }
    // Ring spacing follows the marker size, so a pile stays tight when zoomed
    // out and opens up as the markers grow.
    const r = markerRadius(view.k) * 2.1;
    const fanned = spiderfy(placed.map((x) => x.m), { radius: r, spacing: r * 1.25 });
    const byId = new Map(fanned.map((f) => [f.id, f]));
    return placed.map(({ pop, lonLat }) => {
      const f = byId.get(pop.id)!;
      return { pop, x: f.x, y: f.y, ax: f.ax, ay: f.ay, fanned: f.fanned, lonLat };
    });
  }, [pops, toScreen, view.k]);

  const byId = useMemo(() => new Map(points.map((p) => [p.pop.id, p])), [points]);

  /**
   * Pan the map onto a population when anything selects it -- a map click, a
   * search hit, a neighbour link in the drawer.
   *
   * The inspector is an overlay, not a column: it covers the right of the map
   * rather than shrinking it, so the pane never resizes and the visible map is
   * only the part left of the drawer. Centring on the full width therefore
   * parks the thing you just selected underneath the drawer, which reads as the
   * map having ignored you. Centring on the uncovered strip is the fix.
   */
  const applied = useRef<{ id: string; w: number; h: number } | null>(null);
  useEffect(() => {
    if (!selectedId) {
      applied.current = null;
      return;
    }
    const prev = applied.current;
    const sameTarget = prev?.id === selectedId;
    const sameSize = prev?.w === size.w && prev?.h === size.h;
    // A manual pan leaves both unchanged, and must not be undone.
    if (sameTarget && sameSize) return;

    const loc = LOCATIONS[selectedId];
    if (!loc) return;
    const base = projection([loc[1], loc[0]]);
    if (!base) return;

    applied.current = { id: selectedId, w: size.w, h: size.h };
    setView((v) => {
      // Zoom in only on a new target; a resize keeps whatever zoom is set.
      const k = sameTarget ? v.k : Math.max(v.k, 2.6);
      const cx = (size.w - coveredWidth(size.w)) / 2;
      return { k, x: cx - base[0] * k, y: size.h / 2 - base[1] * k };
    });
  }, [selectedId, projection, size.w, size.h]);

  const hitTest = useCallback(
    (mx: number, my: number) => {
      const r = markerRadius(view.k) + 3;
      let best: { id: string; d: number } | null = null;
      for (const p of points) {
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < r && (!best || d < best.d)) best = { id: p.pop.id, d };
      }
      return best?.id ?? null;
    },
    [points, view.k],
  );

  // ----------------------------------------------------------------- drawing
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = size.w * dpr;
    cv.height = size.h * dpr;
    cv.style.width = `${size.w}px`;
    cv.style.height = `${size.h}px`;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = OCEAN;
    ctx.fillRect(0, 0, size.w, size.h);

    // The basemap is drawn under the pan/zoom transform so the geometry stays
    // in projected space and only the view moves.
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.k, view.k);
    const geo = geoPath(projection, ctx);

    ctx.beginPath();
    geo(GRATICULE as never);
    ctx.strokeStyle = 'rgba(148,163,184,0.07)';
    ctx.lineWidth = 0.6 / view.k;
    ctx.stroke();

    ctx.beginPath();
    geo(LAND as never);
    ctx.fillStyle = LAND_FILL;
    ctx.fill();

    ctx.beginPath();
    geo(BORDERS as never);
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = 0.7 / view.k;
    ctx.stroke();
    ctx.restore();

    // --- physical geography, between the basemap and the data ---
    if (terrain) {
      for (const b of BARRIERS) {
        const pts = b.path.map(([lon, lat]) => toScreen(lon, lat));
        if (pts.some((q) => !Number.isFinite(q[0]))) continue;
        // Width is in degrees, so convert through the projection at this zoom.
        const a0 = toScreen(b.path[0][0], b.path[0][1]);
        const a1 = toScreen(b.path[0][0], b.path[0][1] + b.width);
        const px = Math.abs(a1[1] - a0[1]) || 6;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = b.kind === 'desert' ? 'rgba(234,179,8,0.13)' : 'rgba(203,213,225,0.16)';
        ctx.lineWidth = px * 2;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
        // A brighter spine so a range still reads when the band is faint.
        if (b.kind === 'range') {
          ctx.strokeStyle = 'rgba(226,232,240,0.3)';
          ctx.lineWidth = Math.max(1, px * 0.22);
          ctx.stroke();
        }
        ctx.restore();
      }
      for (const r of RIVERS) {
        const pts = r.path.map(([lon, lat]) => toScreen(lon, lat));
        if (pts.some((q) => !Number.isFinite(q[0]))) continue;
        ctx.save();
        ctx.strokeStyle = 'rgba(56,189,248,0.38)';
        ctx.lineWidth = Math.max(0.8, 1.6 * Math.min(2, view.k));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
        ctx.restore();
      }
      // Labels only once zoomed enough to tell what they point at.
      if (view.k >= 1.6) {
        ctx.font = 'italic 10px ui-sans-serif, system-ui, sans-serif';
        ctx.textBaseline = 'middle';
        for (const b of BARRIERS) {
          const mid = b.path[Math.floor(b.path.length / 2)];
          const [lx, ly] = toScreen(mid[0], mid[1]);
          if (lx < 0 || lx > size.w || ly < 0 || ly > size.h) continue;
          ctx.fillStyle = b.kind === 'desert' ? 'rgba(234,179,8,0.55)' : 'rgba(226,232,240,0.5)';
          ctx.fillText(b.name, lx + 4, ly);
        }
        for (const r of RIVERS) {
          const mid = r.path[Math.floor(r.path.length / 2)];
          const [lx, ly] = toScreen(mid[0], mid[1]);
          if (lx < 0 || lx > size.w || ly < 0 || ly > size.h) continue;
          ctx.fillStyle = 'rgba(56,189,248,0.6)';
          ctx.fillText(r.name, lx + 4, ly);
        }
      }
    }

    const focusId = selectedId ?? hoverId;
    const focus = focusId ? byId.get(focusId) : null;
    const layer = [...activeLayers][0] as string | undefined;
    const layerWeights = layer ? ANCESTRY_LAYERS.find((l) => l.name === layer)?.weights : undefined;

    // --- Voronoi genetic regions ---
    //
    // Each cell is the area closer to that population's homeland than to any
    // other, tinted by its dominant ancestry. It is a reading aid, not a claim:
    // nobody was sampled across a whole cell, and the cells tile the sea and
    // empty desert as readily as inhabited land. Kept translucent and behind
    // everything for that reason.
    if (voronoi && points.length > 2) {
      const flat = new Float64Array(points.length * 2);
      points.forEach((pt, i) => {
        flat[i * 2] = pt.x;
        flat[i * 2 + 1] = pt.y;
      });
      const del = new Delaunay(flat);
      const vor = del.voronoi([-200, -200, size.w + 200, size.h + 200]);
      ctx.save();
      ctx.globalAlpha = 0.17;
      for (let i = 0; i < points.length; i++) {
        const cell = vor.cellPolygon(i);
        if (!cell) continue;
        ctx.beginPath();
        ctx.moveTo(cell[0][0], cell[0][1]);
        for (let k = 1; k < cell.length; k++) ctx.lineTo(cell[k][0], cell[k][1]);
        ctx.closePath();
        ctx.fillStyle = dominantColour(points[i].pop);
        ctx.fill();
      }
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = 'rgba(2,6,23,0.5)';
      ctx.lineWidth = 0.6;
      for (let i = 0; i < points.length; i++) {
        const cell = vor.cellPolygon(i);
        if (!cell) continue;
        ctx.beginPath();
        ctx.moveTo(cell[0][0], cell[0][1]);
        for (let k = 1; k < cell.length; k++) ctx.lineTo(cell[k][0], cell[k][1]);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    // --- arcs, under the markers ---
    if (focus) {
      if (showFstEdges) {
        // The same three-nearest rule the network view uses, so the sidebar's
        // "3 nearest each" stays true here and the map does not turn into a
        // hairball at a loose threshold.
        for (const [other, d] of neighbours(focus.pop).slice(0, PER_NODE)) {
          if (d > maxFst) continue;
          const target = byId.get(other.id);
          if (!target) continue;
          drawArc(ctx, toScreen, focus.lonLat, target.lonLat, {
            colour: `rgba(56,189,248,${0.75 - Math.min(0.5, d * 6)})`,
            width: Math.max(0.8, 2.4 - d * 14),
            glow: true,
          });
        }
      }
      if (showAdmixtureEdges) {
        for (const sid of focus.pop.sources ?? []) {
          const src = byId.get(sid);
          if (!src) continue;
          drawArc(ctx, toScreen, src.lonLat, focus.lonLat, {
            colour: 'rgba(251,146,60,0.85)',
            width: 1.6,
            dashed: true,
            arrow: true,
          });
          if (flow) {
            // Particle count and size follow how much ancestry came this way,
            // so a 40% source visibly outflows a 5% one.
            const share = sourceShare(focus.pop, src.pop);
            drawFlow(ctx, toScreen, src.lonLat, focus.lonLat, phase, share);
          }
        }
      }
    }

    // --- the comparison bridge ---
    //
    // When the app has worked out a chain of real populations between the two,
    // draw that instead of the direct line: on a map the chain is the whole
    // story, because it traces the route the ancestry actually took. The
    // straight bridge is the fallback for when no chain was found.
    if (comparisonA && comparisonB) {
      const hops = (path?.nodes ?? []).map((n) => byId.get(n.id)).filter(Boolean) as Pt[];
      if (hops.length > 1) {
        for (let i = 1; i < hops.length; i++) {
          drawArc(ctx, toScreen, hops[i - 1].lonLat, hops[i].lonLat, {
            colour: 'rgba(232,121,249,0.95)',
            width: 2.4,
            glow: true,
          });
        }
        // Mark the stepping stones so the chain reads as a route, not one line.
        for (const h of hops.slice(1, -1)) {
          ctx.beginPath();
          ctx.arc(h.x, h.y, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = '#f0abfc';
          ctx.fill();
        }
      } else {
        const a = byId.get(comparisonA);
        const b = byId.get(comparisonB);
        if (a && b)
          drawArc(ctx, toScreen, a.lonLat, b.lonLat, {
            colour: 'rgba(232,121,249,0.95)',
            width: 2.6,
            glow: true,
          });
      }
    }

    // --- leader lines for anything that was moved ---
    ctx.strokeStyle = 'rgba(148,163,184,0.33)';
    ctx.lineWidth = 0.8;
    for (const p of points) {
      if (!p.fanned) continue;
      ctx.beginPath();
      ctx.moveTo(p.ax, p.ay);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }

    // --- markers ---
    const r = markerRadius(view.k);
    for (const p of points) {
      const isFocus = p.pop.id === focusId;
      const compared = p.pop.id === comparisonA || p.pop.id === comparisonB;
      ctx.globalAlpha = focusId && !isFocus ? 0.72 : 1;

      if (layerWeights) {
        // Heat mode: one colour, lightness by how much of that ancestry.
        const share = componentShare(p.pop, layerWeights);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = heatColour(share);
        ctx.fill();
        ctx.strokeStyle = 'rgba(2,6,23,0.75)';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (pies && r >= 4.5) {
        drawPie(ctx, p.x, p.y, r, p.pop);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fillStyle = dominantColour(p.pop);
        ctx.fill();
      }

      if (p.pop.kind === 'ancient') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 1.6, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(253,230,138,0.9)';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      if (isFocus || compared) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 3.5, 0, Math.PI * 2);
        ctx.strokeStyle = compared ? '#e879f9' : '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // --- the user's own samples ---
    //
    // Only simulated children get a position here, halfway along the great
    // circle between their parents' homelands, drawn joined to both so the
    // construction is obvious. A pasted sample is a coordinate vector with no
    // place attached, and guessing one would be making up a homeland.
    for (const u of userSamples) {
      if (!u.parents) continue;
      const pa = LOCATIONS[u.parents[0]];
      const pb = LOCATIONS[u.parents[1]];
      if (!pa || !pb) continue;
      const mid = greatCircle([pa[1], pa[0]], [pb[1], pb[0]], 2)[1];
      const [ux, uy] = toScreen(mid[0], mid[1]);
      if (!Number.isFinite(ux)) continue;

      for (const par of [pa, pb]) {
        drawArc(ctx, toScreen, [par[1], par[0]], mid, {
          colour: 'rgba(232,121,249,0.6)',
          width: 1.2,
          dashed: true,
        });
      }

      ctx.beginPath();
      ctx.arc(ux, uy, r + 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(232,121,249,0.22)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(ux, uy, r, 0, Math.PI * 2);
      ctx.fillStyle = '#e879f9';
      ctx.fill();

      ctx.font = '600 11px ui-sans-serif, system-ui, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f5d0fe';
      ctx.fillText(u.name, ux + r + 5, uy);
    }

    // --- labels, biggest first, skipping collisions ---
    ctx.font = '11px ui-sans-serif, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    const taken: Array<[number, number, number, number]> = [];
    const ordered = [...points].sort(
      (a, b) =>
        Number(b.pop.id === focusId) - Number(a.pop.id === focusId) ||
        Number(b.pop.kind === 'ancient') - Number(a.pop.kind === 'ancient'),
    );
    for (const p of ordered) {
      const isFocus = p.pop.id === focusId;
      const ancient = p.pop.kind === 'ancient';
      if (!isFocus && !ancient && view.k < 2.4) continue;
      const text = p.pop.name;
      const w = ctx.measureText(text).width;
      const x = p.x + r + 4;
      const y = p.y;
      const box: [number, number, number, number] = [x - 2, y - 7, w + 4, 14];
      if (x < -40 || x > size.w + 40 || y < -20 || y > size.h + 20) continue;
      const clash = taken.some(
        (t) => box[0] < t[0] + t[2] && box[0] + box[2] > t[0] && box[1] < t[1] + t[3] && box[1] + box[3] > t[1],
      );
      if (clash && !isFocus) continue;
      taken.push(box);
      ctx.fillStyle = 'rgba(2,6,23,0.74)';
      ctx.fillRect(box[0], box[1], box[2], box[3]);
      ctx.fillStyle = isFocus ? '#fff' : ancient ? '#fde68a' : '#cbd5e1';
      ctx.fillText(text, x, y);
    }
  }, [
    points, byId, size, view, projection, toScreen, selectedId, hoverId, maxFst,
    showFstEdges, showAdmixtureEdges, activeLayers, comparisonA, comparisonB, path, pies, userSamples,
    terrain, voronoi, flow, phase,
  ]);

  const missing = useMemo(
    () => pops.filter((p) => !LOCATIONS[p.id] && NO_LOCATION[p.id]).map((p) => p.name),
    [pops],
  );

  const layerName = [...activeLayers][0] as string | undefined;
  const drawerOpen = Boolean(selectedId || (comparisonA && comparisonB));

  return (
    <div ref={wrapRef} className="absolute inset-0">
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-crosshair"
        onMouseDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          dragRef.current = {
            x: e.clientX - r.left, y: e.clientY - r.top,
            vx: view.x, vy: view.y, moved: false,
          };
        }}
        onMouseUp={() => { dragRef.current = null; }}
        onMouseLeave={() => { dragRef.current = null; hover(null); setTip(null); }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - r.left;
          const my = e.clientY - r.top;
          const d = dragRef.current;
          if (d && e.buttons === 1) {
            if (Math.hypot(mx - d.x, my - d.y) > 3) d.moved = true;
            setView((v) => ({ ...v, x: d.vx + (mx - d.x), y: d.vy + (my - d.y) }));
            return;
          }
          const hit = hitTest(mx, my);
          hover(hit);
          setTip(hit ? { x: mx, y: my, id: hit } : null);
        }}
        onClick={(e) => {
          // A click that ended a drag is a pan, not a selection.
          if (dragRef.current?.moved) return;
          const r = e.currentTarget.getBoundingClientRect();
          const id = hitTest(e.clientX - r.left, e.clientY - r.top);
          if (id) select(id);
        }}
        onWheel={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - r.left;
          const my = e.clientY - r.top;
          setView((v) => {
            const k = Math.min(14, Math.max(0.85, v.k * (e.deltaY < 0 ? 1.14 : 1 / 1.14)));
            const ratio = k / v.k;
            return { k, x: mx - (mx - v.x) * ratio, y: my - (my - v.y) * ratio };
          });
        }}
      />

      {tip && byId.get(tip.id) && (
        <HoverTooltip
          tip={{ x: tip.x, y: tip.y, entity: byId.get(tip.id)!.pop }}
          hostWidth={size.w}
          hostHeight={size.h}
          selectedId={selectedId}
        />
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 p-3">
        <ViewNote id="map" title="Approximate homelands">
          <span className="sr-only">Approximate homelands</span>Not where people live today: the
          historical centre of each group, and for an ancient genome its excavation site. Groups from
          one region fan into a ring with a line back to the true spot — zoom in and they settle onto
          it. Hover a marker for its closest links and ancestral sources.
          {userSamples.some((u) => u.parents) && (
            <span className="mt-1 block text-fuchsia-300/80">
              A simulated child is drawn at the halfway point of the great circle between its
              parents&rsquo; homelands, which for distant parents runs nearer the pole than you
              might expect. It is a construction for reading the map, not a place anyone lives
              &mdash; the PCA plot is where its position carries real meaning.
            </span>
          )}
          {voronoi && (
            <span className="mt-1 block text-fuchsia-300/80">
              Cline regions tile the whole map, sea and empty desert included. They show which
              population is nearest, not where anyone was sampled.
            </span>
          )}
          {missing.length > 0 && (
            <span className="mt-1 block text-amber-300/80">
              Not on the map: {missing.join(', ')} — inferred lineages never sampled anywhere.
            </span>
          )}
        </ViewNote>

        <div className="pointer-events-auto flex flex-col gap-1.5">
          <button
            onClick={() => setTerrain((v) => !v)}
            title="Mountain ranges, deserts and river corridors"
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs backdrop-blur transition ${
              terrain ? 'border-slate-300/40 bg-slate-300/15 text-slate-100' : 'border-white/10 bg-slate-900/80 text-slate-400 hover:bg-white/10'
            }`}
          >
            <Mountain size={13} />
            Barriers
          </button>
          <button
            onClick={() => setVoronoi((v) => !v)}
            title="Tint the area nearest each population by its dominant ancestry"
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs backdrop-blur transition ${
              voronoi ? 'border-fuchsia-400/40 bg-fuchsia-400/15 text-fuchsia-200' : 'border-white/10 bg-slate-900/80 text-slate-400 hover:bg-white/10'
            }`}
          >
            <Hexagon size={13} />
            Cline regions
          </button>
          <button
            onClick={() => setFlow((v) => !v)}
            title="Animate ancestry flowing along the source arcs"
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs backdrop-blur transition ${
              flow ? 'border-orange-400/40 bg-orange-400/15 text-orange-200' : 'border-white/10 bg-slate-900/80 text-slate-400 hover:bg-white/10'
            }`}
          >
            <Sparkles size={13} />
            Migration flow
          </button>
          <button
            onClick={() => setPies((v) => !v)}
            title="Draw each marker as its ancestry pie"
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs backdrop-blur transition ${
              pies ? 'border-sky-400/40 bg-sky-400/15 text-sky-200' : 'border-white/10 bg-slate-900/80 text-slate-400 hover:bg-white/10'
            }`}
          >
            <Layers size={13} />
            Ancestry pies
          </button>
          <button
            onClick={() =>
              // The projection fits the world to the whole pane, so shifting by
              // half the covered width recentres it on the visible strip.
              setView({ k: 1, x: -(drawerOpen ? coveredWidth(size.w) : 0) / 2, y: 0 })
            }
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-slate-900/80 px-2.5 py-1.5 text-xs text-slate-300 backdrop-blur hover:bg-white/10"
          >
            <Crosshair size={13} />
            Whole world
          </button>
        </div>
      </div>

      {layerName && (
        <div className="pointer-events-none absolute right-3 top-16 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-2 text-[11px] backdrop-blur">
          <p className="mb-1 font-medium text-slate-200">{layerName} ancestry</p>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500">0%</span>
            <span
              className="h-2 w-28 rounded-full"
              style={{ background: HEAT_CSS }}
            />
            <span className="text-slate-500">100%</span>
          </div>
          <p className="mt-1 text-slate-500">Pies are off while a layer is on.</p>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------- helpers

function markerRadius(k: number): number {
  return Math.max(2.6, Math.min(13, 3.4 * Math.pow(k, 0.55)));
}

/** The arcs are sampled as great circles, then bent by the projection. */
function drawArc(
  ctx: CanvasRenderingContext2D,
  toScreen: (lon: number, lat: number) => [number, number],
  a: [number, number],
  b: [number, number],
  o: { colour: string; width: number; dashed?: boolean; glow?: boolean; arrow?: boolean },
) {
  const pts = greatCircle(a, b, 64).map(([lon, lat]) => toScreen(lon, lat));
  // A geodesic crossing the antimeridian comes back as a huge horizontal jump
  // in projected space; break the line there rather than drawing across the map.
  const runs: Array<Array<[number, number]>> = [[]];
  let prev: [number, number] | null = null;
  for (const p of pts) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    if (prev && Math.abs(p[0] - prev[0]) > 300) runs.push([]);
    runs[runs.length - 1].push(p);
    prev = p;
  }

  ctx.save();
  if (o.dashed) ctx.setLineDash([5, 5]);
  ctx.strokeStyle = o.colour;
  ctx.lineWidth = o.width;
  ctx.lineCap = 'round';
  if (o.glow) {
    ctx.shadowColor = o.colour;
    ctx.shadowBlur = 8;
  }
  for (const run of runs) {
    if (run.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(run[0][0], run[0][1]);
    for (let i = 1; i < run.length; i++) ctx.lineTo(run[i][0], run[i][1]);
    ctx.stroke();
  }
  ctx.restore();

  if (o.arrow) {
    const last = runs[runs.length - 1];
    if (last && last.length >= 2) {
      const p1 = last[last.length - 2];
      const p2 = last[last.length - 1];
      const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
      const h = 7;
      ctx.save();
      ctx.fillStyle = o.colour;
      ctx.beginPath();
      ctx.moveTo(p2[0], p2[1]);
      ctx.lineTo(p2[0] - h * Math.cos(ang - 0.4), p2[1] - h * Math.sin(ang - 0.4));
      ctx.lineTo(p2[0] - h * Math.cos(ang + 0.4), p2[1] - h * Math.sin(ang + 0.4));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

/** Top ancestry components as a pie, biggest first. */
function drawPie(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, p: Population) {
  const parts = Object.entries(p.mix)
    .filter(([, v]) => (v as number) > 0)
    .sort((a, b) => (b[1] as number) - (a[1] as number));
  let angle = -Math.PI / 2;
  for (const [comp, pct] of parts) {
    const slice = ((pct as number) / 100) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, r, angle, angle + slice);
    ctx.closePath();
    ctx.fillStyle = COMPONENT_META[comp as Component]?.color ?? '#94a3b8';
    ctx.fill();
    angle += slice;
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(2,6,23,0.8)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

/**
 * How much of `target`'s ancestry came from `source`.
 *
 * Matched on the source's own dominant component, which is how the dataset
 * links a modern population to an ancient one: Yamnaya carries Steppe_EMBA, so
 * a population's Steppe_EMBA share is what arrived along that arc. Falls back
 * to an even split when the sources overlap on one component.
 */
function sourceShare(target: Population, source: Population): number {
  let best: [Component | null, number] = [null, -1];
  for (const [c, v] of Object.entries(source.mix))
    if ((v as number) > best[1]) best = [c as Component, v as number];
  if (!best[0]) return 0.25;
  return Math.max(0.04, Math.min(1, (target.mix[best[0]] ?? 0) / 100));
}

/**
 * Glowing beads travelling along a source arc.
 *
 * Drawn as discrete dots rather than an animated dash pattern because the arc
 * is already dashed, and two dash phases on one path read as a glitch. The
 * beads advance with `phase`, which only ticks while something is focused.
 */
function drawFlow(
  ctx: CanvasRenderingContext2D,
  toScreen: (lon: number, lat: number) => [number, number],
  from: [number, number],
  to: [number, number],
  phase: number,
  share: number,
) {
  const steps = 72;
  const pts = greatCircle(from, to, steps).map(([lon, lat]) => toScreen(lon, lat));
  const count = Math.max(2, Math.round(2 + share * 7));
  const radius = 1.3 + share * 2.6;
  ctx.save();
  ctx.shadowColor = 'rgba(251,146,60,0.9)';
  ctx.shadowBlur = 7;
  for (let i = 0; i < count; i++) {
    const t = (phase + i / count) % 1;
    const at = t * (pts.length - 1);
    const lo = Math.floor(at);
    const hi = Math.min(pts.length - 1, lo + 1);
    const f = at - lo;
    const x = pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f;
    const y = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f;
    if (!Number.isFinite(x) || Math.abs(pts[hi][0] - pts[lo][0]) > 300) continue;
    // Fade in and out at the ends so beads do not pop into existence.
    const edge = Math.min(1, Math.min(t, 1 - t) * 6);
    ctx.globalAlpha = 0.85 * edge;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#fed7aa';
    ctx.fill();
  }
  ctx.restore();
}

function dominantColour(p: Population): string {
  let best: [string, number] = ['', -1];
  for (const [c, v] of Object.entries(p.mix)) if ((v as number) > best[1]) best = [c, v as number];
  return COMPONENT_META[best[0] as Component]?.color ?? '#94a3b8';
}

function componentShare(p: Population, weights: Partial<Record<Component, number>>): number {
  let total = 0;
  for (const [c, w] of Object.entries(weights)) total += ((p.mix[c as Component] ?? 0) * (w as number)) / 100;
  return Math.max(0, Math.min(1, total));
}

/** Dark to bright as the share rises; matches the legend gradient. */
/**
 * Heat ramp for the ancestry overlay.
 *
 * Inferno rather than a hand-rolled sky-to-amber blend. Two colours on opposite
 * sides of the colour wheel cannot be blended without passing close to grey --
 * measured, the midpoint of the old ramp was a dull olive -- and a grey band in
 * the middle of a scale reads as missing data rather than as a middling value.
 * Inferno is built to climb in perceived brightness with no dead zone, and it
 * starts near black, which suits a dark map.
 */
/** The heat ramp as a CSS gradient, sampled from the same function the canvas
 *  uses so the legend and the map can never disagree. */
const HEAT_CSS = `linear-gradient(90deg, ${Array.from({ length: 12 }, (_, i) =>
  interpolateInferno(i / 11),
).join(', ')})`;

function heatColour(t: number): string {
  return interpolateInferno(Math.max(0, Math.min(1, t)));
}
