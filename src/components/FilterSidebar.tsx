/** Collapsible left sidebar: search, filters, ancestry layers, legend. */
import { useMemo, useState, useEffect } from 'react';
import type { Component } from '../types/genetics.ts';
import { motion } from 'framer-motion';
import { ChevronsDownUp, ChevronsUpDown, FlaskConical, RotateCcw, Search, Baby } from 'lucide-react';
import { interpolatePlasma } from 'd3-scale-chromatic';
import {
  ANCESTRY_LAYERS, ANCIENT_POPULATIONS, COMPONENT_META, DATASET_STATS,
  LINEAGE_COLORS, MACRO_REGIONS, MODERN_POPULATIONS, TIER1_CLUSTERS,
} from '../data/index.ts';
import { useAtlas } from '../store/useAtlas.ts';
import DataImport from './DataImport.tsx';

/** Sampled from the colormap the canvas actually draws with, rather than a
 *  five-stop approximation of it: the legend has to match the nodes. */
const PLASMA_CSS = `linear-gradient(90deg, ${Array.from({ length: 12 }, (_, i) =>
  interpolatePlasma(i / 11),
).join(', ')})`;
import type { Era, MacroRegion } from '../types/genetics.ts';

const ERAS: Era[] = ['Paleolithic', 'Neolithic', 'Bronze Age', 'Modern'];
const ERA_COLOR: Record<string, string> = {
  Paleolithic: '#a78bfa', Neolithic: '#34d399', 'Bronze Age': '#fbbf24', Modern: '#38bdf8',
};

/** Log scale so the close end of the FST slider has real resolution. */
const MIN_FST = 0.005;
const MAX_FST = 0.15;
const toSlider = (v: number) => Math.log(v / MIN_FST) / Math.log(MAX_FST / MIN_FST);
const fromSlider = (t: number) => MIN_FST * (MAX_FST / MIN_FST) ** t;

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 mt-6 text-xs font-semibold uppercase tracking-wide text-slate-400">{children}</h2>;
}

/** A layer paints by its heaviest component, so that is the dot's colour. */
function layerColour(l: { weights: Partial<Record<Component, number>> }): string {
  let best: [Component | null, number] = [null, -1];
  for (const [c, w] of Object.entries(l.weights) as Array<[Component, number]>)
    if (w > best[1]) best = [c, w];
  return (best[0] && COMPONENT_META[best[0]]?.color) || '#64748b';
}

export default function FilterSidebar() {
  const s = useAtlas();
  const [open, setOpen] = useState(false);

  // Which result the keyboard is on. Reset on every new set of hits, so a
  // stale index can never point at a different population than the one lit up.
  const [cursor, setCursor] = useState(0);

  const hits = useMemo(() => {
    const q = s.search.trim().toLowerCase();
    if (!q) return [];
    const all = [...TIER1_CLUSTERS, ...ANCIENT_POPULATIONS, ...MODERN_POPULATIONS];
    return all
      .filter((p) =>
        p.name.toLowerCase().includes(q) ||
        ('subRegion' in p && String(p.subRegion ?? '').toLowerCase().includes(q)) ||
        ('language' in p && String(p.language ?? '').toLowerCase().includes(q)),
      )
      .slice(0, 10);
  }, [s.search]);

  useEffect(() => setCursor(0), [hits]);

  const go = (id: string) => {
    s.setSearch('');
    setOpen(false);
    s.select(id);
  };

  return (
    <motion.aside
      animate={{ marginLeft: s.sidebarOpen ? 0 : -336 }}
      transition={{ type: 'spring', stiffness: 300, damping: 34 }}
      className="z-30 h-full w-84 shrink-0 overflow-y-auto border-r border-white/10 bg-slate-950/70 p-5 backdrop-blur-xl"
      style={{ width: 336 }}
    >
      <h1 className="text-xl font-semibold leading-tight text-white">GeneXpert</h1>
      <p className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-slate-400">
        <span className="whitespace-nowrap">{DATASET_STATS.total} populations</span>
        <span className="whitespace-nowrap">· {DATASET_STATS.ancient} ancient</span>
        <span className="whitespace-nowrap">· {DATASET_STATS.regions} regions</span>
        <span className="whitespace-nowrap">· {DATASET_STATS.subRegions} sub-regions</span>
      </p>

      <div className="relative mt-4">
        <Search size={15} className="pointer-events-none absolute left-3 top-3.5 text-slate-500" />
        <input
          id="atlas-search"
          type="search"
          value={s.search}
          onChange={(e) => { s.setSearch(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            // Arrow keys walk the results; Enter takes the highlighted one,
            // which is the first hit until you move off it.
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setCursor((c) => Math.min(hits.length - 1, c + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (e.key === 'Enter') {
              const pick = hits[cursor] ?? hits[0];
              if (pick) go(pick.id);
            }
          }}
          placeholder="Search Telugu, Basque, Yamnaya…"
          className="w-full rounded-lg border border-white/10 bg-slate-800/70 py-2.5 pl-9 pr-3 text-base text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
        />
        {open && hits.length > 0 && (
          <ul className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-white/10 bg-slate-900/95 backdrop-blur">
            {hits.map((p, i) => (
              <li key={p.id}>
                <button
                  onClick={() => go(p.id)}
                  onMouseEnter={() => setCursor(i)}
                  ref={(el) => {
                    if (i === cursor) el?.scrollIntoView({ block: 'nearest' });
                  }}
                  className={`w-full px-3 py-2 text-left ${
                    i === cursor ? 'bg-sky-500/20' : 'hover:bg-white/10'
                  }`}
                >
                  <span className="text-sm text-white">{p.name}</span>
                  <span className="block text-xs text-slate-400">
                    {p.kind === 'cluster' ? 'Region' : p.kind === 'ancient' ? p.age : p.subRegion}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button onClick={s.expandAll} className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 py-2 text-xs hover:bg-white/5">
          <ChevronsUpDown size={13} /> Expand all
        </button>
        <button onClick={s.collapseAll} className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 py-2 text-xs hover:bg-white/5">
          <ChevronsDownUp size={13} /> Collapse
        </button>
      </div>
      <button onClick={() => s.openLab()}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/15 py-2.5 text-sm text-fuchsia-200 hover:bg-fuchsia-500/25">
        <FlaskConical size={15} /> Open Admixture Lab
      </button>

      <button onClick={() => s.openOffspring()}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/15 py-2.5 text-sm text-sky-200 hover:bg-sky-500/25">
        <Baby size={15} /> Offspring simulator
      </button>

      <Heading>Genetic distance</Heading>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input type="checkbox" checked={s.showFstEdges} onChange={() => s.toggleEdge('fst')} className="h-4 w-4 accent-sky-400" />
        F<sub>ST</sub> links (3 nearest each)
      </label>
      <label className="flex items-center gap-2 py-1 text-sm">
        <input type="checkbox" checked={s.showAdmixtureEdges} onChange={() => s.toggleEdge('admixture')} className="h-4 w-4 accent-sky-400" />
        Admixture pathways
      </label>
      <label className="mt-2 block text-sm">
        Max F<sub>ST</sub>: <b className="tabular-nums text-sky-300">{s.maxFst.toFixed(3)}</b>
        <input
          type="range" min={0} max={1} step={0.001}
          value={toSlider(s.maxFst)}
          onChange={(e) => s.setMaxFst(fromSlider(Number(e.target.value)))}
          className="mt-1 w-full accent-sky-400"
        />
      </label>
      <div className="flex justify-between text-[11px] text-slate-500">
        <span>0.005 ultra-close</span><span>0.15 distant</span>
      </div>

      <Heading>Highlight ancestry layers</Heading>
      {/* Two columns with a colour dot: same information, about half the
          vertical space, and the dot ties each layer to what it paints. */}
      <div className="grid grid-cols-2 gap-1">
        {ANCESTRY_LAYERS.map((l) => {
          const on = s.activeLayers.has(l.name);
          return (
            <button key={l.name} onClick={() => s.toggleLayer(l.name)} aria-pressed={on}
              title={l.name}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-left text-[11px] ${
                on ? 'border-sky-400/60 bg-sky-500/20 text-sky-100' : 'border-white/15 hover:bg-white/5'
              }`}>
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40"
                style={{ background: layerColour(l) }}
              />
              <span className="truncate">{l.name}</span>
            </button>
          );
        })}
      </div>
      {s.activeLayers.size > 0 && (
        <div className="mt-3 text-[11px] text-slate-400">
          <div className="h-2 rounded-full" style={{ background: PLASMA_CSS }} />
          <div className="mt-1 flex justify-between"><span>none</span><span>highest in view</span></div>
          <p className="mt-2">Nodes are recoloured by how much of the selected ancestry they carry. Several layers add together.</p>
        </div>
      )}

      <Heading>Era</Heading>
      <div className="flex flex-wrap gap-1.5">
        {ERAS.map((e) => {
          const on = s.eras.has(e);
          return (
            <button key={e} onClick={() => s.toggleEra(e)} aria-pressed={on}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                on ? 'border-sky-400/60 bg-sky-500/20 text-sky-100' : 'border-white/15 hover:bg-white/5'
              }`}>
              <i className="h-2 w-2 rounded-full" style={{ background: ERA_COLOR[e] }} />{e}
            </button>
          );
        })}
      </div>

      <Heading>Macro-region</Heading>
      <div className="space-y-0.5 text-sm">
        {MACRO_REGIONS.map((r: MacroRegion) => {
          const count = MODERN_POPULATIONS.filter((p) => p.macroRegion === r).length;
          return (
            <label key={r} className="flex items-center gap-2 py-1">
              <input type="checkbox" checked={s.regions.has(r)} onChange={() => s.toggleRegion(r)} className="h-4 w-4 accent-sky-400" />
              <span className="flex-1">{r}</span>
              <span className="text-xs text-slate-500">{count}</span>
            </label>
          );
        })}
      </div>

      <Heading>Node colour</Heading>
      <div className="space-y-1 text-xs">
        {Object.entries(LINEAGE_COLORS).map(([k, c]) => (
          <div key={k} className="flex items-center gap-2">
            <i className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{k}
          </div>
        ))}
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
        Large rings are regions and sub-regions; the ring shows their average ancestry. Node size is
        genetic centrality. Zoom in past the thresholds and groups open on their own, or click one.
      </p>

      <Heading>Ancestry components</Heading>
      <div className="space-y-1 text-[11px]">
        {Object.values(COMPONENT_META).map((m) => (
          <div key={m.key} className="flex items-start gap-2">
            <i className="mt-1 h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.color }} />
            <span><b className="text-slate-300">{m.label}.</b> <span className="text-slate-500">{m.blurb}</span></span>
          </div>
        ))}
      </div>

      <DataImport />

      <button onClick={s.reset} className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg border border-white/10 py-2 text-sm hover:bg-white/5">
        <RotateCcw size={14} /> Reset filters
      </button>

      <p className="mb-2 mt-6 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-slate-500">
        Ancestry shares are rounded from published qpAdm-style models and simplified to 18 components.
        F<sub>ST</sub> is estimated from those shares on a calibrated drift tree, not measured from
        genotypes: expect about ±20% against published values, and more for small, heavily drifted
        groups. Every group averages over real internal variation.
        <br /><br />
        This dataset covers ethnic, linguistic, national and tribal populations that exist as published
        reference groups. It deliberately holds no per-caste or per-sect ancestry figures, because
        published models cover too few of them for the rest to be anything but invented.
      </p>
    </motion.aside>
  );
}
