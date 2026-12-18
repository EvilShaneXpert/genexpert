/**
 * Research mode: qpAdm against real genotypes, or the R script to run it.
 *
 * Two states, always labelled. When backend/api.R answers, every number here
 * comes from blocked-jackknife statistics over AADR genotypes and carries its
 * SE, SNP count and p-value. When it does not, this computes nothing: it hands
 * over the exact R script instead. The one thing it will not do is show a
 * modelled estimate dressed as a measurement, which is what separates this
 * panel from the Admixture Lab.
 */
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Activity, Copy, FlaskConical, Play, X, AlertTriangle, Check } from 'lucide-react';
import { useAtlas } from '../store/useAtlas.ts';
import { BY_ID, POPULATIONS } from '../data/index.ts';
import { NO_LOCATION } from '../data/geography.ts';
import {
  ApiError, health, qpAdm, rScript, verdictOf,
  type Health, type QpAdmResult, type Verdict,
} from '../api/client.ts';

/**
 * A right (outgroup) set in the usual shape for Eurasian models.
 *
 * These are AADR Group IDs, not this app's internal ids: the script is meant
 * to run against a real release, so it has to name populations the way that
 * release does.
 */
const DEFAULT_RIGHT = [
  'Mbuti.DG', 'Russia_Ust_Ishim.DG', 'Russia_MA1_HG.SG',
  'Czech_Vestonice16', 'Israel_Natufian', 'Onge.DG', 'Papuan.DG', 'Han.DG',
];

/**
 * Ghost lineages cannot be a qpAdm source: there is no genotype to compute
 * from. Where a sampled population is conventionally used in their place, it
 * is named here and shown on the chip, so nobody reads the proxy as the thing
 * itself.
 */
/**
 * South Asian preset: the tuned Narasimhan-style right set, verified against the
 * real AADR v66 .ind labels and benchmarked with admixtools (see pipeline/CONSUMER_DNA.md).
 * Result on open data: AASI share and total West-Eurasian are robust; the
 * Iran_N-vs-Steppe split is the loose part (CHG collinearity, small n).
 */
const SOUTH_ASIA_LEFT = ['Iran_GanjDareh_N', 'India_100BP', 'Russia_Chelyabinsk_MLBA_Sintashta'];
const SOUTH_ASIA_RIGHT = [
  'Mbuti', 'Russia_UstIshim_IUP', 'Russia_Kostenki_UP', 'Papuan', 'Han', 'Russia_Malta_UP',
  'Israel_Natufian', 'Ethiopia_MotaCave_4500BP', 'Spain_Magdalenian', 'Czechia_Gravettian',
  'Belgium_UP', 'Karitiana',
];

const PROXIES: Record<string, string> = {
  // Onge is not in AADR v66; the ~100 BP Great Andamanese is the near-pure AASI proxy there.
  anc_AASI: 'India_100BP',
  anc_BEU: '',
};

const BADGE: Record<Verdict, { label: string; cls: string }> = {
  pass: { label: 'Not rejected', cls: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30' },
  borderline: { label: 'Borderline', cls: 'bg-amber-500/15 text-amber-200 border-amber-400/30' },
  fail: { label: 'Rejected', cls: 'bg-rose-500/15 text-rose-200 border-rose-400/30' },
};

export default function ResearchPanel() {
  const open = useAtlas((s) => s.researchOpen);
  const close = useAtlas((s) => s.closeResearch);
  const selectedId = useAtlas((s) => s.selectedId);

  const [live, setLive] = useState<Health | null>(null);
  const [probing, setProbing] = useState(true);
  const [target, setTarget] = useState<string>(selectedId ?? 'mod_SARDI');
  const [left, setLeft] = useState<string[]>(['anc_YAM', 'anc_EEF']);
  const [right, setRight] = useState<string[]>(DEFAULT_RIGHT);
  const [result, setResult] = useState<QpAdmResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setProbing(true);
    health().then((h) => {
      setLive(h);
      setProbing(false);
    });
  }, [open]);

  useEffect(() => {
    if (selectedId) setTarget(selectedId);
  }, [selectedId]);

  // Sources must be sampled populations. A ghost has no genotypes, so it
  // cannot be a left population at all.
  const sources = useMemo(
    () => POPULATIONS.filter((p) => !(p.id in NO_LOCATION) || PROXIES[p.id]),
    [],
  );

  const nameOf = (id: string) => BY_ID.get(id)?.name ?? id;
  const aadrName = (id: string) => PROXIES[id] || BY_ID.get(id)?.name?.replace(/[^\w.]+/g, '_') || id;

  const script = useMemo(
    () =>
      rScript({
        kind: 'qpadm',
        target: aadrName(target),
        left: left.map(aadrName).filter(Boolean),
        right,
        aadr: live?.aadr,
      }),
    [target, left, right, live],
  );

  if (!open) return null;

  const toggleLeft = (id: string) =>
    setLeft((xs) => (xs.includes(id) ? xs.filter((x) => x !== id) : [...xs, id]));

  const run = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await qpAdm(aadrName(target), left.map(aadrName).filter(Boolean), right));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(script);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const verdict = result ? verdictOf(result.p_value, result.feasible) : null;

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 shadow-2xl"
      >
        <header className="flex items-center gap-3 border-b border-white/10 px-5 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <FlaskConical size={16} className="text-emerald-300" />
              Research mode — qpAdm
            </h2>
            <p className="text-[11px] text-slate-500">
              Real genotype statistics, or the script to compute them
            </p>
          </div>
          <button onClick={close} className="ml-auto rounded-md p-1.5 text-slate-400 hover:bg-white/10">
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {/* Where the numbers come from. */}
          <div
            className={`mb-4 rounded-xl border p-3 text-xs ${
              live
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
            }`}
          >
            <p className="flex items-center gap-2 font-medium">
              <Activity size={13} />
              {probing
                ? 'Looking for the local statistics API…'
                : live
                  ? `Connected — ${live.populations} populations, AADR ${live.aadr}, admixtools ${live.admixtools}`
                  : 'Offline — no local API on 127.0.0.1:8787'}
            </p>
            <p className="mt-1 leading-relaxed opacity-90">
              {live ? (
                'Results below are blocked-jackknife statistics over real genotypes.'
              ) : (
                <>
                  Nothing on this screen is computed while offline. Choose your populations and copy
                  the R script; it runs the model against your own AADR download. The ancestry
                  percentages elsewhere in this app are model estimates, and they are not qpAdm.
                </>
              )}
            </p>
          </div>

          {/* Target */}
          <label className="text-[11px] uppercase tracking-wide text-slate-500">Target</label>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-slate-200"
          >
            {POPULATIONS.filter((p) => !(p.id in NO_LOCATION)).map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          {/* Left / sources */}
          <div className="mt-4">
            <label className="text-[11px] uppercase tracking-wide text-slate-500">
              Left — sources ({left.length})
            </label>
            <div className="mt-1 mb-1.5 flex flex-wrap items-center gap-2">
              <button
                onClick={() => { setLeft(SOUTH_ASIA_LEFT); setRight(SOUTH_ASIA_RIGHT); }}
                className="rounded-md border border-sky-400/40 bg-sky-500/10 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/20"
              >
                Preset: South Asian (Narasimhan-style, verified)
              </button>
              {left.filter((id) => !sources.some((p) => p.id === id)).map((id) => (
                <span key={id} className="rounded-md border border-emerald-400/40 bg-emerald-500/20 px-2 py-1 text-[11px] text-emerald-100">
                  {id}
                </span>
              ))}
            </div>
            <div className="mt-1 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-white/10 bg-slate-900/60 p-2">
              {sources.slice(0, 60).map((p) => {
                const on = left.includes(p.id);
                const proxy = PROXIES[p.id];
                return (
                  <button
                    key={p.id}
                    onClick={() => toggleLeft(p.id)}
                    className={`rounded-md border px-2 py-1 text-[11px] transition ${
                      on
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 text-slate-400 hover:bg-white/5'
                    }`}
                  >
                    {p.name}
                    {proxy && <span className="ml-1 text-sky-300">via {proxy}</span>}
                  </button>
                );
              })}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              Ghost lineages are absent: Basal Eurasian has no genome and no accepted proxy, so it
              cannot be a source. AASI appears only as its conventional proxy, labelled as one.
            </p>
          </div>

          {/* Right / outgroups */}
          <div className="mt-4">
            <label className="text-[11px] uppercase tracking-wide text-slate-500">
              Right — outgroups ({right.length})
            </label>
            <textarea
              value={right.join('\n')}
              onChange={(e) => setRight(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))}
              rows={4}
              spellCheck={false}
              className="mt-1 w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-300"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              AADR Group IDs, one per line. qpAdm needs more right than left populations
              {right.length <= left.length && (
                <span className="text-rose-300"> — you have {right.length} right and {left.length} left.</span>
              )}
            </p>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={run}
              disabled={!live || busy || right.length <= left.length || left.length === 0}
              title={live ? 'Run qpAdm on the local API' : 'Needs the local API running'}
              className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-2 text-xs font-medium text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Play size={13} />
              {busy ? 'Running…' : 'Run qpAdm'}
            </button>
            <button
              onClick={copy}
              className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            >
              {copied ? <Check size={13} className="text-emerald-300" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy R script (admixtools)'}
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-100">
              <p className="flex items-center gap-2 font-medium"><AlertTriangle size={13} /> {error}</p>
            </div>
          )}

          {result && verdict && (
            <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${BADGE[verdict].cls}`}>
                  {BADGE[verdict].label}
                </span>
                <span className="text-xs text-slate-400">
                  p = {result.p_value.toPrecision(3)} · {result.n_snps.toLocaleString()} SNPs
                </span>
                <span className="ml-auto text-[11px] text-slate-500">
                  AADR {result.provenance.aadr} · admixtools {result.provenance.admixtools}
                </span>
              </div>

              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-slate-500">
                    <th className="pb-1 text-left font-medium">Source</th>
                    <th className="pb-1 text-right font-medium">Weight</th>
                    <th className="pb-1 text-right font-medium">± SE</th>
                  </tr>
                </thead>
                <tbody>
                  {result.weights.map((w) => (
                    <tr key={w.left} className="border-t border-white/5">
                      <td className="py-1.5 text-slate-200">{w.left}</td>
                      <td className={`py-1.5 text-right tabular-nums ${w.weight < 0 ? 'text-rose-300' : 'text-slate-100'}`}>
                        {(w.weight * 100).toFixed(1)}%
                      </td>
                      <td className="py-1.5 text-right tabular-nums text-slate-400">
                        {(w.se * 100).toFixed(1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {result.warnings.length > 0 && (
                <ul className="mt-3 space-y-1 border-t border-white/10 pt-2">
                  {result.warnings.map((w) => (
                    <li key={w} className="flex gap-2 text-[11px] leading-relaxed text-amber-200/90">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                      {w}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <details className="mt-4">
            <summary className="cursor-pointer text-xs text-slate-400 hover:text-slate-200">
              Show the R script ({script.split('\n').length} lines)
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-white/10 bg-slate-900/80 p-3 font-mono text-[11px] leading-relaxed text-slate-300">
              {script}
            </pre>
          </details>

          <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-slate-500">
            Setup: download an AADR release, then{' '}
            <code className="text-slate-400">python pipeline/ingest_aadr.py --anno v62.anno --ind v62.ind</code>,{' '}
            <code className="text-slate-400">Rscript pipeline/precompute_f2.R --pref v62 --db genexpert.db</code>,{' '}
            <code className="text-slate-400">Rscript backend/api.R --f2 f2cache --db genexpert.db</code>. The
            {' '}<span className="text-slate-400">{nameOf(target)}</span> model above will then compute here.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
