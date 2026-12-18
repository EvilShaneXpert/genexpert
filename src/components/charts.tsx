/** Small shared chart pieces: donut, stacked bar, labelled rows. */
import { arc as d3arc, pie as d3pie } from 'd3-shape';
import { COMPONENT_META } from '../data/index.ts';
import type { AncestryVector, Component } from '../types/genetics.ts';

export const sortedMix = (mix: AncestryVector): Array<[Component, number]> =>
  (Object.entries(mix) as Array<[Component, number]>)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

export const colourOf = (c: Component) => COMPONENT_META[c]?.color ?? '#64748b';
export const labelOf = (c: Component) => COMPONENT_META[c]?.label ?? c;

export function Donut({ mix, size = 148 }: { mix: AncestryVector; size?: number }) {
  const data = sortedMix(mix);
  const r = size / 2;
  const slices = d3pie<[Component, number]>().sort(null).value((d) => d[1])(data);
  const path = d3arc<{ startAngle: number; endAngle: number }>()
    .innerRadius(r * 0.63)
    .outerRadius(r * 0.97)
    .padAngle(0.014)
    .cornerRadius(1);
  const top = data[0];
  return (
    <svg width={size} height={size} viewBox={`${-r} ${-r} ${size} ${size}`} className="shrink-0" role="img"
      aria-label={`Ancestry: ${data.map(([k, v]) => `${labelOf(k)} ${v}%`).join(', ')}`}>
      {slices.map((s, i) => (
        <path key={i} d={path(s) ?? undefined} fill={colourOf(s.data[0])} />
      ))}
      {top && (
        <>
          <text textAnchor="middle" y={1} fontSize={r * 0.3} fontWeight={600} fill="#fff">
            {Math.round(top[1])}%
          </text>
          <text textAnchor="middle" y={r * 0.26} fontSize={r * 0.14} fill="#94a3b8">
            {labelOf(top[0]).split(' (')[0]}
          </text>
        </>
      )}
    </svg>
  );
}

export function StackedBar({ mix, height = 12 }: { mix: AncestryVector; height?: number }) {
  return (
    <div className="flex overflow-hidden rounded-full" style={{ height }}>
      {sortedMix(mix).map(([k, v]) => (
        <i key={k} title={`${labelOf(k)} ${v}%`} style={{ width: `${v}%`, background: colourOf(k) }} />
      ))}
    </div>
  );
}

export function MixLegend({ mix }: { mix: AncestryVector }) {
  return (
    <div className="flex-1 space-y-1 text-xs">
      {sortedMix(mix).map(([k, v]) => (
        <div key={k} className="flex items-center gap-2">
          <i className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colourOf(k) }} />
          <span className="flex-1 text-slate-300">{labelOf(k)}</span>
          <b className="tabular-nums text-white">{v % 1 ? v.toFixed(1) : v}%</b>
        </div>
      ))}
    </div>
  );
}

export function Meter({ value, max, colour }: { value: number; max: number; colour: string }) {
  return (
    <div className="h-1.5 rounded-full bg-white/5">
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.max(5, Math.min(100, (1 - value / (max * 1.3)) * 100))}%`, background: colour }}
      />
    </div>
  );
}
