/** Side-by-side comparison of two populations, with the shortest genetic bridge. */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeftRight, X } from 'lucide-react';
import { BY_ID, fst } from '../data/index.ts';
import { useAtlas } from '../store/useAtlas.ts';
import { StackedBar, colourOf, labelOf, sortedMix } from './charts.tsx';
import { cosine, euclidean } from '../utils/geneticsMath.ts';
import type { Component, Population } from '../types/genetics.ts';

const verdict = (v: number) =>
  v < 0.005 ? 'Nearly identical' : v < 0.015 ? 'Very close' : v < 0.035 ? 'Close'
    : v < 0.07 ? 'Moderate' : v < 0.12 ? 'Distant' : 'Very distant';

export function PickBanner() {
  const pickingSecond = useAtlas((s) => s.pickingSecond);
  const comparisonA = useAtlas((s) => s.comparisonA);
  const cancelPick = useAtlas((s) => s.cancelPick);
  const a = comparisonA ? BY_ID.get(comparisonA) : null;
  return (
    <AnimatePresence>
      {pickingSecond && a && (
        <motion.div
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}
          className="absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-lg border border-sky-400/50 bg-slate-900/90 px-4 py-2.5 text-sm backdrop-blur"
        >
          Pick a second population to compare with <b className="text-sky-300">{a.name}</b>
          <button onClick={cancelPick} className="ml-3 underline hover:text-sky-300">cancel</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function ComparisonBar() {
  const { comparisonA, comparisonB, path, clearComparison, swapComparison, select } = useAtlas();
  const a = comparisonA ? (BY_ID.get(comparisonA) as Population | undefined) : undefined;
  const b = comparisonB ? (BY_ID.get(comparisonB) as Population | undefined) : undefined;
  const open = Boolean(a && b);

  return (
    <AnimatePresence>
      {open && a && b && (
        <motion.aside
          initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          className="absolute right-0 top-0 z-20 h-full w-full overflow-y-auto border-l border-white/10 bg-slate-950/80 p-6 backdrop-blur-xl sm:w-[440px]"
        >
          <Body a={a} b={b} path={path} onClose={clearComparison} onSwap={swapComparison} onSelect={select} />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function Body({
  a, b, path, onClose, onSwap, onSelect,
}: {
  a: Population; b: Population;
  path: ReturnType<typeof useAtlas.getState>['path'];
  onClose: () => void; onSwap: () => void; onSelect: (id: string) => void;
}) {
  const v = fst(a, b);
  const keys = [...new Set([...sortedMix(a.mix), ...sortedMix(b.mix)].map(([k]) => k))] as Component[];
  keys.sort((x, y) => Math.max(b.mix[y] ?? 0, a.mix[y] ?? 0) - Math.max(b.mix[x] ?? 0, a.mix[x] ?? 0));
  const shared = keys.reduce((s, k) => s + Math.min(a.mix[k] ?? 0, b.mix[k] ?? 0), 0);
  const maxBar = Math.max(...keys.map((k) => Math.max(a.mix[k] ?? 0, b.mix[k] ?? 0)), 1);

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-xl font-semibold leading-tight text-white">
          {a.name} <span className="font-normal text-slate-500">vs</span> {b.name}
        </h2>
        <button onClick={onClose} aria-label="Close comparison"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-white/10"><X size={18} /></button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Model FST" value={v.toFixed(4)} sub={verdict(v)} tone="text-sky-300" />
        <Stat label="Shared ancestry" value={`${shared.toFixed(0)}%`} sub="Overlap of the two breakdowns" tone="text-fuchsia-300" />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-3 text-[11px] text-slate-500">
        <div>Euclidean {euclidean(a.mix, b.mix).toFixed(3)}</div>
        <div>Cosine {cosine(a.mix, b.mix).toFixed(3)}</div>
      </div>

      <h3 className="mb-2 mt-7 text-sm font-semibold text-slate-300">Admixture side by side</h3>
      <div className="space-y-2 text-xs">
        <div><div className="mb-1 text-slate-400">{a.name}</div><StackedBar mix={a.mix} /></div>
        <div><div className="mb-1 text-slate-400">{b.name}</div><StackedBar mix={b.mix} /></div>
      </div>

      <div className="mt-5 grid gap-y-2 text-xs" style={{ gridTemplateColumns: 'minmax(0,1fr) 9.5em minmax(0,1fr)' }}>
        {keys.map((k) => {
          const x = a.mix[k] ?? 0;
          const y = b.mix[k] ?? 0;
          const s = Math.min(x, y);
          return (
            <div key={k} className="contents">
              <div className="flex items-center justify-end gap-1.5">
                <span className="tabular-nums text-slate-300">{x ? `${x}%` : ''}</span>
                <div className="h-3 rounded-l-sm" style={{ width: `${(x / maxBar) * 100}%`, background: colourOf(k), opacity: s ? 1 : 0.45 }} />
              </div>
              <div className={`px-1 text-center leading-tight ${s ? 'text-white' : 'text-slate-500'}`}>
                {labelOf(k).split(' (')[0]}
                {s > 0 && <div className="tabular-nums text-fuchsia-300">{s.toFixed(0)}% shared</div>}
              </div>
              <div className="flex items-center gap-1.5">
                <div className="h-3 rounded-r-sm" style={{ width: `${(y / maxBar) * 100}%`, background: colourOf(k), opacity: s ? 1 : 0.45 }} />
                <span className="tabular-nums text-slate-300">{y ? `${y}%` : ''}</span>
              </div>
            </div>
          );
        })}
      </div>

      <h3 className="mb-1 mt-7 text-sm font-semibold text-slate-300">Shortest genetic bridge</h3>
      <p className="mb-3 text-[11px] text-slate-500">
        The chain of near-neighbour steps with the lowest total F<sub>ST</sub>, found by Dijkstra over
        each population's six closest relatives. It is drawn in pink on the graph.
      </p>
      {path && path.nodes.length > 1 ? (
        <>
          <ol className="ml-2 space-y-3 border-l border-fuchsia-400/40">
            {path.nodes.map((n, i) => (
              <li key={n.id + i} className="relative pl-4 text-sm">
                <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-fuchsia-400" />
                <button onClick={() => onSelect(n.id)} className="underline decoration-white/20 underline-offset-4 hover:text-sky-300">
                  {n.name}
                </button>
                {i > 0 && <span className="ml-2 tabular-nums text-xs text-slate-400">+{n.step.toFixed(4)}</span>}
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
            Path total {path.total.toFixed(4)} across {path.nodes.length - 1} steps; direct distance{' '}
            {path.direct.toFixed(4)}.{' '}
            {path.total < path.direct * 0.9
              ? 'The steps add up to less than the direct distance. That is expected: Fâ€‰ST here grows faster than linearly with ancestry difference, so a chain of small hops through populations that really exist costs less than one large jump.'
              : path.total > path.direct * 1.15
                ? 'The chain costs more than going straight, so there is no smooth run of intermediate populations between these two.'
                : 'The chain and the direct distance are close, so these two sit on one continuous cline.'}
          </p>
        </>
      ) : (
        <p className="text-sm text-slate-400">No neighbour chain links these two.</p>
      )}

      <div className="mt-6 grid grid-cols-2 gap-2">
        <button onClick={onSwap} className="flex items-center justify-center gap-2 rounded-lg border border-white/10 py-2 text-sm hover:bg-white/5">
          <ArrowLeftRight size={14} /> Swap
        </button>
        <button onClick={onClose} className="rounded-lg border border-white/10 py-2 text-sm hover:bg-white/5">Clear</button>
      </div>
    </>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`text-2xl font-semibold tabular-nums ${tone}`}>{value}</div>
      <div className="mt-1 text-[11px] text-slate-500">{sub}</div>
    </div>
  );
}
