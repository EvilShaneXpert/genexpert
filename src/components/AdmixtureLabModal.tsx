/**
 * Admixture Lab: a qpAdm-style workbench.
 * Pick a target and 2 or 3 sources and the NNLS solver fits weights in real
 * time, or sweep every combination from a source pool to find the best models.
 */
import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FlaskConical, Search, X } from 'lucide-react';
import { ANCIENT_POPULATIONS, BY_ID, MODERN_POPULATIONS, POPULATIONS } from '../data/index.ts';
import { fitAdmixture, searchModels } from '../utils/geneticsMath.ts';
import { useAtlas } from '../store/useAtlas.ts';
import { StackedBar, colourOf, labelOf } from './charts.tsx';
import type { AdmixtureFit, Component, Population } from '../types/genetics.ts';

const VERDICT_STYLE: Record<AdmixtureFit['verdict'], string> = {
  excellent: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
  good: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  poor: 'bg-amber-500/15 text-amber-300 border-amber-400/40',
  rejected: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
};

export default function AdmixtureLabModal() {
  const { labOpen, labTargetId, closeLab, setLabTarget, select } = useAtlas();
  const [ways, setWays] = useState<2 | 3>(3);
  const [manual, setManual] = useState<string[]>([]);
  const [poolKind, setPoolKind] = useState<'ancient' | 'all'>('ancient');
  const [query, setQuery] = useState('');

  const target = (labTargetId ? BY_ID.get(labTargetId) : null) as Population | null;

  const pool = useMemo(
    () => (poolKind === 'ancient' ? ANCIENT_POPULATIONS : POPULATIONS).filter((p) => p.id !== target?.id),
    [poolKind, target],
  );

  const manualFit = useMemo(() => {
    if (!target || manual.length < 2) return null;
    const sources = manual.map((id) => BY_ID.get(id)).filter(Boolean) as Population[];
    return fitAdmixture(target, sources);
  }, [target, manual]);

  const best = useMemo(() => {
    if (!target) return [];
    return searchModels(target, pool, ways, 10);
  }, [target, pool, ways]);

  const choices = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [...ANCIENT_POPULATIONS, ...MODERN_POPULATIONS];
    return (q ? all.filter((p) => p.name.toLowerCase().includes(q)) : all).slice(0, 60);
  }, [query]);

  return (
    <AnimatePresence>
      {labOpen && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="absolute inset-0 z-40 grid place-items-center bg-slate-950/70 p-4 backdrop-blur-sm"
          onClick={closeLab}
        >
          <motion.div
            initial={{ scale: 0.96, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 12 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 shadow-2xl"
          >
            <header className="flex items-center gap-3 border-b border-white/10 px-6 py-4">
              <FlaskConical size={20} className="text-fuchsia-300" />
              <div className="flex-1">
                <h2 className="text-lg font-semibold text-white">Admixture Lab</h2>
                <p className="text-xs text-slate-400">
                  Non-negative least squares over ancestry vectors, in the spirit of qpAdm and G25 modelling.
                </p>
              </div>
              <button onClick={closeLab} aria-label="Close lab"
                className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10"><X size={18} /></button>
            </header>

            <div className="grid flex-1 gap-0 overflow-hidden md:grid-cols-[300px_minmax(0,1fr)]">
              {/* ---------------- left: target + sources */}
              <div className="overflow-y-auto border-r border-white/10 p-5">
                <label className="text-xs font-semibold text-slate-300">Target population</label>
                <select
                  value={labTargetId ?? ''}
                  onChange={(e) => { setLabTarget(e.target.value); setManual([]); }}
                  className="mt-1.5 w-full rounded-lg border border-white/10 bg-slate-800 px-3 py-2.5 text-sm text-white"
                >
                  <optgroup label="Ancient">
                    {ANCIENT_POPULATIONS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </optgroup>
                  <optgroup label="Modern">
                    {MODERN_POPULATIONS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </optgroup>
                </select>

                {target && (
                  <div className="mt-4">
                    <div className="mb-1 text-xs text-slate-400">Its actual ancestry</div>
                    <StackedBar mix={target.mix} />
                  </div>
                )}

                <div className="mt-6 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-300">Sources ({manual.length})</label>
                  {manual.length > 0 && (
                    <button onClick={() => setManual([])} className="text-xs text-slate-400 underline hover:text-white">clear</button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Search size={14} className="pointer-events-none absolute left-2.5 top-3 text-slate-500" />
                  <input
                    value={query} onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filter sources…"
                    className="w-full rounded-lg border border-white/10 bg-slate-800 py-2 pl-8 pr-3 text-sm text-white placeholder-slate-500"
                  />
                </div>
                <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-white/10">
                  {choices.map((p) => {
                    const on = manual.includes(p.id);
                    const disabled = !on && manual.length >= 4;
                    return (
                      <button
                        key={p.id}
                        disabled={disabled || p.id === target?.id}
                        onClick={() => setManual((m) => (on ? m.filter((x) => x !== p.id) : [...m, p.id]))}
                        className={`flex w-full items-center gap-2 px-3 py-2 text-left text-xs ${
                          on ? 'bg-fuchsia-500/20 text-fuchsia-100' : 'hover:bg-white/5'
                        } ${disabled || p.id === target?.id ? 'opacity-30' : ''}`}
                      >
                        <span className={`h-2 w-2 rounded-full ${on ? 'bg-fuchsia-400' : 'bg-slate-600'}`} />
                        <span className="flex-1">{p.name}</span>
                        <span className="text-slate-500">{p.kind === 'ancient' ? 'anc' : 'mod'}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] text-slate-500">Pick 2 to 4 sources to fit a model by hand.</p>
              </div>

              {/* ---------------- right: results */}
              <div className="overflow-y-auto p-5">
                {manualFit && target && (
                  <>
                    <h3 className="mb-2 text-sm font-semibold text-slate-300">Your model</h3>
                    <FitCard fit={manualFit} onOpen={select} target={target} highlight />
                  </>
                )}

                <div className="mt-6 flex items-center gap-3">
                  <h3 className="flex-1 text-sm font-semibold text-slate-300">Best fitting models</h3>
                  <div className="flex overflow-hidden rounded-lg border border-white/10 text-xs">
                    {([2, 3] as const).map((n) => (
                      <button key={n} onClick={() => setWays(n)}
                        className={`px-3 py-1.5 ${ways === n ? 'bg-sky-500/25 text-sky-200' : 'hover:bg-white/5'}`}>
                        {n}-way
                      </button>
                    ))}
                  </div>
                  <div className="flex overflow-hidden rounded-lg border border-white/10 text-xs">
                    {(['ancient', 'all'] as const).map((k) => (
                      <button key={k} onClick={() => setPoolKind(k)}
                        className={`px-3 py-1.5 ${poolKind === k ? 'bg-sky-500/25 text-sky-200' : 'hover:bg-white/5'}`}>
                        {k === 'ancient' ? 'Ancient only' : 'All'}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="mb-3 mt-1 text-[11px] text-slate-500">
                  Every combination of {ways} sources from {pool.length} candidates, ranked by residual distance.
                </p>

                <div className="space-y-2">
                  {target && best.map((fit, i) => (
                    <FitCard key={i} fit={fit} onOpen={select} target={target} />
                  ))}
                </div>

                <p className="mt-6 border-t border-white/10 pt-4 text-[11px] leading-relaxed text-slate-500">
                  This is a geometric fit over 18 ancestry components, not real qpAdm. It has no f-statistics,
                  no right-population set and no p-value, so it cannot reject a model on statistical grounds
                  the way qpAdm does. It also cannot tell apart sources that look alike in these components,
                  which is why several models often score almost the same. Use it to explore, then check any
                  result against the published literature.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function FitCard({
  fit, target, onOpen, highlight,
}: { fit: AdmixtureFit; target: Population; onOpen: (id: string) => void; highlight?: boolean }) {
  const residuals = (Object.entries(fit.residuals) as Array<[Component, number]>)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 3);
  return (
    <div className={`rounded-xl border p-4 ${highlight ? 'border-fuchsia-400/40 bg-fuchsia-500/[.07]' : 'border-white/10 bg-white/[.03]'}`}>
      <div className="flex flex-wrap items-center gap-2">
        {fit.terms.map((t) => (
          <button key={t.id} onClick={() => onOpen(t.id)}
            className="rounded-full border border-white/15 px-2.5 py-1 text-xs hover:border-sky-400/60 hover:text-sky-200">
            <b className="tabular-nums">{(t.weight * 100).toFixed(1)}%</b> {t.name}
          </button>
        ))}
        <span className={`ml-auto rounded-full border px-2 py-0.5 text-[11px] ${VERDICT_STYLE[fit.verdict]}`}>
          {fit.verdict}
        </span>
      </div>
      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-400">
        <span>distance <b className="tabular-nums text-slate-200">{fit.distance.toFixed(4)}</b></span>
        <span>fit <b className="tabular-nums text-slate-200">{(fit.fitQuality * 100).toFixed(1)}%</b></span>
        {residuals.length > 0 && (
          <span className="flex items-center gap-1.5">
            off by
            {residuals.map(([k, r]) => (
              <span key={k} className="inline-flex items-center gap-1 tabular-nums">
                <i className="h-2 w-2 rounded-sm" style={{ background: colourOf(k) }} />
                {r > 0 ? '+' : ''}{r.toFixed(1)}pp {labelOf(k).split(' (')[0]}
              </span>
            ))}
          </span>
        )}
      </div>
      {highlight && (
        <div className="mt-3 space-y-1.5">
          <div className="text-[11px] text-slate-400">Target</div>
          <StackedBar mix={target.mix} height={10} />
        </div>
      )}
    </div>
  );
}
