/**
 * Fixed-axis scatter of the model's coordinate space.
 *
 * Unlike the network view, nothing here is laid out for legibility: a point's
 * position is its coordinates on the two chosen axes and nothing else, so the
 * clines are real and two plots of the same axes are always comparable.
 */
import { useMemo } from 'react';
import ViewNote from './ViewNote.tsx';
import { useAtlas } from '../store/useAtlas.ts';
import { AXIS_WEIGHTS, COORD_BY_ID, axisLabel } from '../data/coordinates.ts';
import ScatterCanvas, { colourFor, useVisiblePoints } from './ScatterCanvas.tsx';
import type { PlotPoint } from './ScatterCanvas.tsx';

export default function PcaPlot() {
  const entities = useVisiblePoints();
  const userSamples = useAtlas((s) => s.userSamples);
  const pcaX = useAtlas((s) => s.pcaX);
  const pcaY = useAtlas((s) => s.pcaY);
  const setPcaAxes = useAtlas((s) => s.setPcaAxes);

  const points = useMemo<PlotPoint[]>(() => {
    const out: PlotPoint[] = [];
    for (const e of entities) {
      const c = COORD_BY_ID.get(e.id)?.coords;
      if (!c) continue;
      out.push({
        id: e.id,
        name: e.name,
        x: c[pcaX] ?? 0,
        y: c[pcaY] ?? 0,
        entity: e,
        ancient: e.kind === 'ancient',
        colour: colourFor(e),
      });
    }
    for (const u of userSamples)
      out.push({
        id: u.id,
        name: u.name,
        x: u.coords[pcaX] ?? 0,
        y: u.coords[pcaY] ?? 0,
        entity: null,
        ancient: false,
        user: true,
        parents: u.parents,
        colour: '#e879f9',
      });
    return out;
  }, [entities, userSamples, pcaX, pcaY]);

  const domain = useMemo(() => {
    if (!points.length) return { x0: -1, x1: 1, y0: -1, y1: 1 };
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const pad = 0.06;
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const dx = (x1 - x0) * pad || 0.01;
    const dy = (y1 - y0) * pad || 0.01;
    return { x0: x0 - dx, x1: x1 + dx, y0: y0 - dy, y1: y1 + dy };
  }, [points]);

  const axisOptions = AXIS_WEIGHTS.map((w, i) => ({
    i,
    label: `Axis ${i + 1} — ${(w * 100).toFixed(1)}% (${axisLabel(i)})`,
  }));

  const backdrop = useMemo(
    () =>
      (ctx: CanvasRenderingContext2D, toScreen: (x: number, y: number) => [number, number], w: number, h: number) => {
        // Zero lines, so the sign of a coordinate is readable off the plot.
        const [zx] = toScreen(0, 0);
        const [, zy] = toScreen(0, 0);
        ctx.strokeStyle = 'rgba(148,163,184,0.16)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(zx, 0);
        ctx.lineTo(zx, h);
        ctx.moveTo(0, zy);
        ctx.lineTo(w, zy);
        ctx.stroke();
        ctx.setLineDash([]);
      },
    [],
  );

  return (
    <div className="absolute inset-0">
      <ScatterCanvas points={points} domain={domain} backdrop={backdrop} />

      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center p-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 backdrop-blur">
          <span className="text-[11px] uppercase tracking-wide text-slate-400">Axes</span>
          <select
            value={pcaX}
            onChange={(e) => setPcaAxes(Number(e.target.value), pcaY)}
            className="max-w-[15rem] rounded-md border border-white/10 bg-slate-950/70 px-2 py-1 text-xs outline-none"
          >
            {axisOptions.map((o) => <option key={o.i} value={o.i}>{o.label}</option>)}
          </select>
          <span className="text-slate-500">×</span>
          <select
            value={pcaY}
            onChange={(e) => setPcaAxes(pcaX, Number(e.target.value))}
            className="max-w-[15rem] rounded-md border border-white/10 bg-slate-950/70 px-2 py-1 text-xs outline-none"
          >
            {axisOptions.map((o) => <option key={o.i} value={o.i}>{o.label}</option>)}
          </select>
        </div>
      </div>

      <div className="pointer-events-none absolute bottom-3 left-3">
        <ViewNote id="pca" title="Model coordinates, not Global25">
          Distance here is exactly the ancestry distance the rest of the app uses, so clines and
          clusters are real &mdash; but the numbers are this model&rsquo;s, and will not line up
          with a G25 spreadsheet. Drift is deliberately left out, so an isolated population sits
          with its relatives rather than off on its own.
        </ViewNote>
      </div>
    </div>
  );
}
