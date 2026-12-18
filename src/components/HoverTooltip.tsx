/**
 * The hover card used by every view, so a node reads the same wherever you
 * meet it. Takes a position in the host's own pixels and clamps itself inside.
 */
import { BY_ID, COMPONENT_META, fst } from '../data/index.ts';
import type { Component, GraphEntity, Population } from '../types/genetics.ts';

export interface TipState {
  x: number;
  y: number;
  entity: GraphEntity;
}

const W = 232;

export default function HoverTooltip({
  tip,
  hostWidth,
  hostHeight,
  selectedId,
}: {
  tip: TipState;
  hostWidth: number;
  hostHeight: number;
  selectedId?: string | null;
}) {
  const e = tip.entity;
  const isCluster = e.kind === 'cluster';
  const pop = isCluster ? null : (e as Population);

  const top3 = pop
    ? (Object.entries(pop.mix) as Array<[Component, number]>)
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];

  // Distance to whatever is selected, which is the number you actually want
  // while sweeping the pointer around a chosen population.
  const selected = selectedId && selectedId !== e.id ? BY_ID.get(selectedId) : null;
  const d = selected ? fst(e, selected) : null;

  // Flip to the other side of the cursor rather than running off the edge.
  const left = Math.max(6, Math.min(tip.x + 14, hostWidth - W - 6));
  const top = Math.min(tip.y + 14, Math.max(6, hostHeight - 150));

  return (
    <div
      className="pointer-events-none absolute z-30 rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2.5 shadow-2xl ring-1 ring-black/40 backdrop-blur-md"
      style={{ left, top, width: W }}
    >
      <p className="text-sm font-semibold leading-tight text-white">{e.name}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-500">
        {isCluster
          ? 'Region — click to open'
          : `${pop!.era} · ${pop!.kind === 'ancient' ? pop!.age ?? 'ancient' : pop!.subRegion ?? pop!.macroRegion}`}
      </p>

      {top3.length > 0 && (
        <div className="mt-2 space-y-1">
          {top3.map(([c, v]) => (
            <div key={c} className="flex items-center gap-1.5 text-[11px]">
              <span
                className="h-2 w-2 shrink-0 rounded-sm"
                style={{ background: COMPONENT_META[c]?.color ?? '#475569' }}
              />
              <span className="truncate text-slate-400">{COMPONENT_META[c]?.label ?? c}</span>
              <span className="ml-auto tabular-nums text-slate-200">{v}%</span>
            </div>
          ))}
        </div>
      )}

      {d !== null && selected && (
        <div className="mt-2 border-t border-white/10 pt-1.5">
          <p className="text-[10px] text-slate-500">
            F<sub>ST</sub> to {selected.name}
          </p>
          <p className="text-sm font-semibold tabular-nums text-sky-300">{d.toFixed(4)}</p>
        </div>
      )}
    </div>
  );
}
