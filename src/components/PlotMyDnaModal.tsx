/**
 * Plot my DNA: place the user's own sample alongside the built-in populations.
 *
 * THE SPACE PROBLEM, AND WHAT THIS DOES ABOUT IT. Real Global25 coordinates and
 * this app's model coordinates are different spaces. A distance between a G25
 * vector and a model vector is not a small error, it is meaningless -- so the
 * app never computes one. Two inputs are accepted instead, and each is handled
 * entirely inside one space:
 *
 *   Ancestry percentages -> projected through the same linear map the built-in
 *   populations use, so every distance and ranking is exact.
 *
 *   G25 coordinates -> fitted against the reference rows pasted WITH them, in
 *   their own space, which is what Vahaduo does. Where those reference labels
 *   name populations this app also has, the fitted weights carry over to model
 *   space and the sample can be drawn on the graph. Where they do not, the fit
 *   still stands on its own and the app says the sample cannot be placed.
 *
 * Nothing is uploaded: the paste is parsed in the page and never leaves it.
 */
import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Dna, X, Trash2, AlertTriangle, Check } from 'lucide-react';
import { useAtlas } from '../store/useAtlas.ts';
import type { UserSample } from '../store/useAtlas.ts';
import { parseImport } from './DataImport.tsx';
import { COORD_BY_ID, coordsForMix } from '../data/coordinates.ts';
import { DIMS, blend, distance, fitSources, parseCoordBlock, verdictFor } from '../utils/coords.ts';
import type { CoordSample } from '../utils/coords.ts';
import { POPULATIONS, nameOf } from '../data/index.ts';
import { sumPercent } from '../utils/geneticsMath.ts';
import type { AncestryVector } from '../types/genetics.ts';

const VERDICT_STYLE: Record<string, string> = {
  close: 'text-emerald-300 border-emerald-400/40 bg-emerald-400/10',
  reasonable: 'text-sky-300 border-sky-400/40 bg-sky-400/10',
  loose: 'text-amber-300 border-amber-400/40 bg-amber-400/10',
  rejected: 'text-rose-300 border-rose-400/40 bg-rose-400/10',
};

const VERDICT_TEXT: Record<string, string> = {
  close: 'close fit (under 0.02)',
  reasonable: 'reasonable fit',
  loose: 'loose fit — treat with caution',
  rejected: 'no usable fit — the sources are wrong for this sample',
};

/** Fold a label to something comparable: "Italian_Bergamo" vs "Italian (Bergamo)". */
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Match a pasted reference label to a built-in population. */
function matchPopulation(label: string): string | null {
  const n = norm(label);
  if (!n) return null;
  for (const p of POPULATIONS) if (norm(p.name) === n || norm(p.id) === n) return p.id;
  // Then a containment match, longest name first so "Han" cannot beat "Northern Han".
  const sorted = [...POPULATIONS].sort((a, b) => norm(b.name).length - norm(a.name).length);
  for (const p of sorted) {
    const pn = norm(p.name);
    if (pn.length >= 4 && (n.includes(pn) || pn.includes(n))) return p.id;
  }
  return null;
}

type Outcome =
  | { kind: 'empty' }
  | { kind: 'error'; messages: string[] }
  | {
      kind: 'ancestry';
      samples: UserSample[];
      warnings: string[];
    }
  | {
      kind: 'coords';
      targetLabel: string;
      rows: Array<{ label: string; coords: number[] }>;
      matched: Array<{ label: string; popId: string }>;
      unmatched: string[];
      warnings: string[];
    };

export default function PlotMyDnaModal() {
  const open = useAtlas((s) => s.dnaOpen);
  const close = useAtlas((s) => s.closeDna);
  const addUserSamples = useAtlas((s) => s.addUserSamples);
  const userSamples = useAtlas((s) => s.userSamples);
  const removeUserSample = useAtlas((s) => s.removeUserSample);
  const openResearch = useAtlas((s) => s.openResearch);

  const [text, setText] = useState('');
  const [targetIndex, setTargetIndex] = useState(0);

  const parsed = useMemo<Outcome>(() => {
    if (!text.trim()) return { kind: 'empty' };

    /*
     * A coordinate datasheet has no header row -- every line is a sample, the
     * way Vahaduo takes them -- while an ancestry table does. Deciding here
     * rather than inside the shared importer matters: that one always treats
     * line 1 as a header, which silently swallowed the user's own row.
     */
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const numericCells = (l: string) =>
      l.split(/[,\t;]/).slice(1).filter((c) => c.trim() !== '' && Number.isFinite(Number(c))).length;
    const looksLikeCoords =
      lines.length > 0 && lines.every((l) => numericCells(l) >= 8);

    if (looksLikeCoords) {
      const { rows: block, skipped } = parseCoordBlock(text);
      // parseCoordBlock calls the first cell `name`; the rest of this component
      // calls it `label`.
      const parsedRows = block.map((r) => ({ label: r.name, coords: r.coords }));
      if (!parsedRows.length)
        return { kind: 'error', messages: ['No usable coordinate rows found.'] };

      const warnings: string[] = [];
      if (skipped) warnings.push(`Skipped ${skipped} row${skipped === 1 ? '' : 's'} that did not parse.`);
      const idx = Math.min(targetIndex, parsedRows.length - 1);
      const matched: Array<{ label: string; popId: string }> = [];
      const unmatched: string[] = [];
      parsedRows.forEach((r, i) => {
        if (i === idx) return;
        const popId = matchPopulation(r.label);
        if (popId) matched.push({ label: r.label, popId });
        else unmatched.push(r.label);
      });
      return {
        kind: 'coords',
        targetLabel: parsedRows[idx].label,
        rows: parsedRows,
        matched,
        unmatched,
        warnings,
      };
    }

    const res = parseImport(text);
    if (!res.rows.length)
      return {
        kind: 'error',
        messages: res.warnings.length
          ? res.warnings
          : ['Nothing readable in that paste. Check the format examples below.'],
      };

    if (res.kind === 'ancestry') {
      const samples: UserSample[] = [];
      const warnings = [...res.warnings];
      for (const r of res.rows) {
        if (!r.mix) continue;
        const total = sumPercent(r.mix);
        if (total <= 0) continue;
        // Rescale so the vector is a proper mixture before projecting it.
        const mix = Object.fromEntries(
          Object.entries(r.mix).map(([k, v]) => [k, ((v as number) / total) * 100]),
        ) as AncestryVector;
        if (Math.abs(total - 100) > 1)
          warnings.push(`${r.label}: percentages summed to ${total.toFixed(1)}, rescaled to 100.`);
        samples.push({
          id: `me_${norm(r.label) || 'sample'}`,
          name: r.label,
          coords: coordsForMix(mix as unknown as Record<string, number>),
          origin: 'imported',
          isG25: false,
        });
      }
      if (!samples.length) return { kind: 'error', messages: ['No usable ancestry rows found.'] };
      return { kind: 'ancestry', samples, warnings };
    }

    const rows = res.rows
      .filter((r) => r.coords && r.coords.length >= 3)
      .map((r) => {
        const c = r.coords!.slice(0, DIMS);
        while (c.length < DIMS) c.push(0);
        return { label: r.label, coords: c };
      });
    if (!rows.length)
      return {
        kind: 'error',
        messages: [
          'That did not read as ancestry percentages or as coordinates. Coordinate rows need a label and at least 8 numbers each, with no header line.',
        ],
      };

    const idx = Math.min(targetIndex, rows.length - 1);
    const matched: Array<{ label: string; popId: string }> = [];
    const unmatched: string[] = [];
    rows.forEach((r, i) => {
      if (i === idx) return;
      const popId = matchPopulation(r.label);
      if (popId) matched.push({ label: r.label, popId });
      else unmatched.push(r.label);
    });
    return {
      kind: 'coords',
      targetLabel: rows[idx].label,
      rows,
      matched,
      unmatched,
      warnings: res.warnings,
    };
  }, [text, targetIndex]);

  /** For a coordinate paste: fit the target against the pasted references. */
  const coordFit = useMemo(() => {
    if (parsed.kind !== 'coords') return null;
    const idx = Math.min(targetIndex, parsed.rows.length - 1);
    const target = parsed.rows[idx].coords;
    const sources: CoordSample[] = parsed.rows
      .filter((_, i) => i !== idx)
      .map((r) => ({ id: r.label, name: r.label, coords: r.coords, origin: 'imported' as const }));
    if (sources.length < 2) return null;
    return fitSources(target, sources);
  }, [parsed, targetIndex]);

  /**
   * Carry a G25 fit into model space: the weights were solved in the pasted
   * space, and are applied to the model coordinates of the references that name
   * populations this app knows. Only sound when most of the weight matched.
   */
  const transfer = useMemo(() => {
    if (parsed.kind !== 'coords' || !coordFit) return null;
    const byLabel = new Map(parsed.matched.map((m) => [m.label, m.popId]));
    let covered = 0;
    const parts: Array<{ popId: string; weight: number }> = [];
    for (const t of coordFit.terms) {
      const popId = byLabel.get(t.name);
      if (!popId) continue;
      covered += t.weight;
      parts.push({ popId, weight: t.weight });
    }
    if (!parts.length) return { covered: 0, coords: null, parts };
    const total = parts.reduce((s, p) => s + p.weight, 0) || 1;
    const coords = blend(
      parts.map((p) => COORD_BY_ID.get(p.popId)?.coords ?? new Array(DIMS).fill(0)),
      parts.map((p) => p.weight / total),
    );
    return { covered, coords, parts };
  }, [parsed, coordFit]);

  /** Closest built-in populations, only ever computed inside one space. */
  const closest = useMemo(() => {
    let coords: number[] | null = null;
    if (parsed.kind === 'ancestry') coords = parsed.samples[0]?.coords ?? null;
    else if (transfer?.coords) coords = transfer.coords;
    if (!coords) return null;
    return POPULATIONS.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      d: distance(coords!, COORD_BY_ID.get(p.id)?.coords ?? []),
    }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 10);
  }, [parsed, transfer]);

  const plot = () => {
    if (parsed.kind === 'ancestry') {
      addUserSamples(parsed.samples);
      setText('');
      close();
      return;
    }
    if (parsed.kind === 'coords' && transfer?.coords) {
      addUserSamples([
        {
          id: `me_${norm(parsed.targetLabel) || 'sample'}`,
          name: parsed.targetLabel,
          coords: transfer.coords,
          origin: 'imported',
          isG25: true,
        },
      ]);
      setText('');
      close();
    }
  };

  const canPlot =
    parsed.kind === 'ancestry' || (parsed.kind === 'coords' && !!transfer?.coords && transfer.covered > 0.5);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-center bg-slate-950/80 p-4 backdrop-blur-sm"
          onClick={close}
        >
          <motion.div
            initial={{ scale: 0.97, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88svh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-900/95 shadow-2xl"
          >
            <header className="flex items-center gap-3 border-b border-white/10 px-5 py-3.5">
              <Dna size={18} className="text-fuchsia-300" />
              <div className="min-w-0 flex-1">
                <h2 className="text-sm font-semibold">Plot my DNA</h2>
                <p className="text-xs text-slate-400">
                  Paste ancestry percentages or a G25 datasheet. Everything is parsed in this page
                  and never uploaded.
                </p>
              </div>
              <button onClick={close} aria-label="Close" className="rounded-md p-1.5 hover:bg-white/10">
                <X size={16} />
              </button>
            </header>

            <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
              <div className="space-y-3">
                <textarea
                  value={text}
                  onChange={(e) => {
                    setText(e.target.value);
                    setTargetIndex(0);
                  }}
                  spellCheck={false}
                  placeholder={'Target,0.124,-0.045,0.031,...\nYamnaya_RUS,0.118,-0.038,0.028,...\nAnatolia_N,0.095,0.052,-0.014,...\n\nor\n\nLabel,Component,Percent\nMe,STP,47\nMe,ANF,38\nMe,WHG,15'}
                  className="h-56 w-full resize-y rounded-lg border border-white/10 bg-slate-950/70 p-3 font-mono text-[11px] leading-relaxed outline-none placeholder:text-slate-600 focus:border-fuchsia-400/40"
                />

                {parsed.kind === 'coords' && parsed.rows.length > 1 && (
                  <label className="block text-xs text-slate-300">
                    Which row is you?
                    <select
                      value={Math.min(targetIndex, parsed.rows.length - 1)}
                      onChange={(e) => setTargetIndex(Number(e.target.value))}
                      className="mt-1 w-full rounded-md border border-white/10 bg-slate-950/70 px-2 py-1.5 text-xs outline-none"
                    >
                      {parsed.rows.map((r, i) => (
                        <option key={`${r.label}-${i}`} value={i}>{r.label}</option>
                      ))}
                    </select>
                    <span className="mt-1 block text-[11px] text-slate-500">
                      Every other row is used as a source, the way a Vahaduo datasheet works.
                    </span>
                  </label>
                )}

                <div className="rounded-lg border border-white/10 bg-slate-950/40 p-3 text-[11px] leading-relaxed text-slate-400">
                  <p className="mb-1.5 font-medium text-slate-300">Two things you can paste</p>
                  <p className="mb-1.5">
                    <b className="text-slate-200">Ancestry percentages</b> from any admixture
                    calculator, as <code className="text-slate-300">Label,Component,Percent</code> rows
                    or a wide table. These go straight into the model, so every distance below is exact.
                  </p>
                  <p>
                    <b className="text-slate-200">G25 coordinates</b>, your own row plus the source
                    rows you want to model against. The fit runs entirely in G25 space. To draw you on
                    the graph as well, include sources whose names match populations in this atlas.
                  </p>
                </div>

                {userSamples.length > 0 && (
                  <div className="rounded-lg border border-white/10 bg-slate-950/40 p-3">
                    <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Plotted samples
                    </p>
                    <div className="space-y-1.5">
                      {userSamples.map((s) => (
                        <div key={s.id} className="flex items-center gap-2 text-xs">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-fuchsia-400 shadow-[0_0_8px_2px_rgba(232,121,249,0.7)]" />
                          <span className="min-w-0 flex-1 truncate text-slate-200">{s.name}</span>
                          <button
                            onClick={() => removeUserSample(s.id)}
                            aria-label={`Remove ${s.name}`}
                            className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {parsed.kind !== 'empty' && (
                  <div className="rounded-lg border border-white/10 bg-slate-950/40 p-3 text-[11px] leading-relaxed">
                    <p className="mb-2 font-medium uppercase tracking-wide text-slate-400">
                      Three tiers, most rigorous first
                    </p>
                    <div className="rounded-md border border-emerald-400/30 bg-emerald-400/[.07] p-2.5">
                      <p className="font-semibold text-emerald-200">Tier 1 · Formal qpAdm — source of truth</p>
                      <p className="mt-1 text-emerald-100/80">
                        Real f-statistics on AADR genotypes, with standard errors and a p-value that can
                        reject a model. This is the authority; Tiers 2 and 3 below only explore and never
                        override it.
                      </p>
                      <button
                        onClick={() => { close(); openResearch(); }}
                        className="mt-2 rounded-md border border-emerald-400/40 px-2.5 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-400/10"
                      >
                        Open Research mode →
                      </button>
                    </div>
                  </div>
                )}

                {parsed.kind === 'empty' && (
                  <p className="text-xs text-slate-500">Paste something to see the result here.</p>
                )}

                {parsed.kind === 'error' && (
                  <div className="rounded-lg border border-rose-400/30 bg-rose-400/10 p-3 text-xs text-rose-200">
                    {parsed.messages.map((m, i) => <p key={i}>{m}</p>)}
                  </div>
                )}

                {parsed.kind === 'ancestry' && (
                  <div className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3 text-xs text-emerald-200">
                    <p className="flex items-center gap-1.5 font-medium">
                      <Check size={13} /> Read {parsed.samples.length} sample
                      {parsed.samples.length === 1 ? '' : 's'} as ancestry percentages.
                    </p>
                    <p className="mt-1 text-emerald-200/80">
                      These go through the same projection as every built-in population, so the
                      distances below are exact rather than approximate.
                    </p>
                  </div>
                )}

                {closest && (
                  <div className="rounded-lg border border-white/10 bg-slate-950/40 p-3">
                    <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                      Tier 2 · Closest populations
                    </p>
                    <div className="space-y-1">
                      {closest.map((c) => (
                        <div key={c.id} className="flex items-baseline gap-2 text-xs">
                          <span className="w-14 shrink-0 text-right font-mono text-slate-300">
                            {c.d.toFixed(4)}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-slate-200">{c.name}</span>
                          {c.kind === 'ancient' && (
                            <span className="shrink-0 rounded border border-amber-400/30 px-1 text-[10px] text-amber-300">
                              ancient
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-slate-500">
                      Ancestry distance in model space. Ancient genomes carry less drift than living
                      populations, so they often rank above a living sister population.
                    </p>
                  </div>
                )}

                {parsed.kind === 'coords' && coordFit && (
                  <>
                    <div className={`rounded-lg border p-3 text-xs ${VERDICT_STYLE[coordFit.verdict]}`}>
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide opacity-70">
                        Tier 3 · exploratory mixture
                      </p>
                      <p className="font-medium">
                        Fit for {parsed.targetLabel}: {coordFit.distance.toFixed(4)}
                      </p>
                      <p className="mt-0.5 opacity-80">{VERDICT_TEXT[coordFit.verdict]}</p>
                      <div className="mt-2 space-y-1">
                        {coordFit.terms.map((t) => (
                          <div key={t.id} className="flex items-baseline gap-2">
                            <span className="w-12 shrink-0 text-right font-mono">
                              {(t.weight * 100).toFixed(1)}%
                            </span>
                            <span className="min-w-0 truncate opacity-90">{t.name}</span>
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 border-t border-current/20 pt-2 text-[11px] opacity-70">
                        Solved in the space you pasted, against your own source rows. This is distance
                        fitting with no rejection test: it always returns a tidy breakdown, so a clean-looking
                        mix can be an overfit. Treat it as exploration and defer to Tier 1 qpAdm.
                      </p>
                    </div>

                    {parsed.unmatched.length > 0 && (
                      <p className="text-[11px] text-slate-500">
                        Not recognised as atlas populations:{' '}
                        {parsed.unmatched.slice(0, 6).join(', ')}
                        {parsed.unmatched.length > 6 ? `, +${parsed.unmatched.length - 6} more` : ''}.
                        They still count in the fit above.
                      </p>
                    )}

                    {transfer && transfer.covered <= 0.5 && (
                      <div className="flex gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                        <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                        <p>
                          Only {(transfer.covered * 100).toFixed(0)}% of the fitted weight comes from
                          sources this atlas also has, so your sample cannot be placed on the graph.
                          The fit above still stands on its own. Add sources with matching names — the
                          ancient genomes work well — to place yourself.
                        </p>
                      </div>
                    )}
                  </>
                )}

                {parsed.kind === 'coords' && !coordFit && (
                  <div className="flex gap-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">
                    <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                    <p>
                      Coordinates on their own cannot be compared with this atlas: G25 and the model
                      are different spaces, and a distance between them would be meaningless rather
                      than merely imprecise. Paste at least two source rows alongside yours and the
                      fit runs entirely in your space.
                    </p>
                  </div>
                )}

                {parsed.kind !== 'empty' && 'warnings' in parsed && parsed.warnings.length > 0 && (
                  <ul className="space-y-0.5 text-[11px] text-amber-300/80">
                    {parsed.warnings.slice(0, 5).map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
              </div>
            </div>

            <footer className="flex items-center gap-3 border-t border-white/10 px-5 py-3">
              <p className="min-w-0 flex-1 text-[11px] text-slate-500">
                Your coordinates stay in this page. Nothing is sent anywhere.
              </p>
              <button
                onClick={() => { setText(''); setTargetIndex(0); }}
                className="rounded-lg border border-white/10 px-3 py-1.5 text-xs hover:bg-white/10"
              >
                Clear
              </button>
              <button
                onClick={plot}
                disabled={!canPlot}
                className="rounded-lg bg-fuchsia-500/90 px-4 py-1.5 text-xs font-medium text-white shadow hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-500"
              >
                Plot on the atlas
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Where a user sample sits, for the views that draw it. */
export function userSampleNeighbours(sample: UserSample, limit = 8) {
  return POPULATIONS.map((p) => ({
    id: p.id,
    name: nameOf(p.id),
    kind: p.kind,
    d: distance(sample.coords, COORD_BY_ID.get(p.id)?.coords ?? []),
  }))
    .sort((a, b) => a.d - b.d)
    .slice(0, limit);
}

export { verdictFor };
