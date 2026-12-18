/**
 * Offspring simulator: the expected first-generation child of two populations.
 *
 * The maths lives in utils/offspring.ts; this is the workbench around it. The
 * one thing the UI has to keep straight is that the autosomal result is an
 * *expectation* and the uniparental result is a certainty -- a child really
 * does carry its father's Y and its mother's mtDNA, while its autosomal
 * ancestry only averages to the midpoint.
 */
import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { X, ArrowLeftRight, MapPin, Dna, Search, Users } from 'lucide-react';
import { useAtlas } from '../store/useAtlas.ts';
import { BY_ID, COMPONENT_META, POPULATIONS } from '../data/index.ts';
import { COORD_BY_ID, modelCoords } from '../data/coordinates.ts';
import { haplogroupsOf } from '../data/haplogroups.ts';
import { makeOffspring, makePedigree, nearestTo, simulateSiblings } from '../utils/offspring.ts';
import type { ParentLike } from '../utils/offspring.ts';
import type { Component, Population } from '../types/genetics.ts';

/** A parent can be a real population or one of the user's own samples. */
function PickerColumn({
  title,
  role,
  chosen,
  onChoose,
}: {
  title: string;
  role: string;
  chosen: ParentLike | null;
  onChoose: (p: ParentLike) => void;
}) {
  const [q, setQ] = useState('');
  const userSamples = useAtlas((s) => s.userSamples);

  const hits = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    const out: ParentLike[] = [];
    for (const u of userSamples)
      if (u.name.toLowerCase().includes(term))
        out.push({ id: u.id, name: `${u.name} (your sample)`, mix: {}, coords: u.coords });
    for (const p of POPULATIONS) {
      if (out.length > 40) break;
      if (p.name.toLowerCase().includes(term))
        out.push({ id: p.id, name: p.name, mix: p.mix, coords: modelCoords(p.id) ?? [] });
    }
    return out.slice(0, 40);
  }, [q, userSamples]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p className="mb-1 text-[11px] uppercase tracking-wide text-slate-500">{title}</p>
      <p className="mb-2 text-xs text-slate-400">{role}</p>

      <div className="relative mb-2">
        <Search size={13} className="absolute left-2.5 top-2.5 text-slate-500" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search a population…"
          className="w-full rounded-lg border border-white/10 bg-slate-900/70 py-1.5 pl-8 pr-2 text-xs text-slate-200 outline-none placeholder:text-slate-600 focus:border-sky-400/40"
        />
      </div>

      {chosen && !q && (
        <div className="rounded-lg border border-sky-400/30 bg-sky-400/10 px-2.5 py-2">
          <p className="text-sm font-medium text-sky-100">{chosen.name}</p>
          <div className="mt-1.5 flex h-2 overflow-hidden rounded-full ring-1 ring-black/40">
            {(Object.entries(chosen.mix) as Array<[Component, number]>)
              .filter(([, v]) => v > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([c, v]) => (
                <span key={c} style={{ width: `${v}%`, background: COMPONENT_META[c]?.color }} />
              ))}
          </div>
        </div>
      )}

      {q && (
        <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1">
          {hits.map((h) => (
            <li key={h.id}>
              <button
                onClick={() => {
                  onChoose(h);
                  setQ('');
                }}
                className="w-full rounded-md px-2 py-1.5 text-left text-xs text-slate-300 hover:bg-white/10"
              >
                {h.name}
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-2 py-1.5 text-xs text-slate-600">No match.</li>}
        </ul>
      )}
    </div>
  );
}

export default function OffspringModal() {
  const open = useAtlas((s) => s.offspringOpen);
  const close = useAtlas((s) => s.closeOffspring);
  const addUserSamples = useAtlas((s) => s.addUserSamples);
  const setView = useAtlas((s) => s.setView);

  const asParent = (id: string): ParentLike | null => {
    const p = BY_ID.get(id) as Population | undefined;
    if (!p) return null;
    return { id: p.id, name: p.name, mix: p.mix, coords: modelCoords(p.id) ?? [] };
  };

  const [mode, setMode] = useState<'parents' | 'pedigree'>('parents');

  // The raw picks. In pedigree mode the two parents are derived from the four
  // grandparents instead, so everything below this point works unchanged.
  const [p1, setP1] = useState<ParentLike | null>(() => asParent('mod_ENGLI'));
  const [p2, setP2] = useState<ParentLike | null>(() => asParent('mod_JAPAN'));
  const [gp, setGp] = useState<Array<ParentLike | null>>(() => [
    asParent('mod_ENGLI'),
    asParent('mod_YORUB'),
    asParent('mod_JAPAN'),
    asParent('mod_TELUG'),
  ]);
  const setGrand = (i: number, v: ParentLike | null) =>
    setGp((prev) => prev.map((g, k) => (k === i ? v : g)));

  const ped = useMemo(() => {
    if (mode !== 'pedigree') return null;
    const [a, b, c, d] = gp;
    return a && b && c && d ? makePedigree([a, b], [c, d]) : null;
  }, [mode, gp]);

  const { dad, mum } = useMemo(() => {
    if (mode !== 'pedigree') return { dad: p1, mum: p2 };
    if (!ped) return { dad: null, mum: null };
    const [a, b, c, d] = gp as ParentLike[];
    // Keep the outer grandparents' ids: the Y still comes down the paternal
    // line and mtDNA down the maternal one.
    return {
      dad: { id: a.id, name: `${a.name} \u00d7 ${b.name}`, mix: ped.father.mix, coords: ped.father.coords },
      mum: { id: d.id, name: `${c.name} \u00d7 ${d.name}`, mix: ped.mother.mix, coords: ped.mother.coords },
    };
  }, [mode, p1, p2, ped, gp]);

  const child = useMemo(() => (dad && mum ? makeOffspring(dad, mum) : null), [dad, mum]);

  const nearest = useMemo(() => {
    if (!child) return [];
    return nearestTo(child.coords, POPULATIONS, (id) => COORD_BY_ID.get(id)?.coords, 5);
  }, [child]);

  if (!open) return null;

  const childMix = (Object.entries(child?.mix ?? {}) as Array<[Component, number]>)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  // Donut geometry.
  const R = 54;
  const C = 2 * Math.PI * R;
  let offset = 0;

  const plotChild = () => {
    if (!child || !dad || !mum) return;
    addUserSamples([
      {
        id: `child_${dad.id}_${mum.id}`,
        name: `${dad.name} × ${mum.name}`,
        coords: child.coords,
        origin: 'model',
        isG25: false,
        parents: [dad.id, mum.id],
      },
    ]);
    close();
    setView('pca');
  };

  const plotSiblings = () => {
    const four = gp.filter(Boolean) as ParentLike[];
    if (four.length !== 4) return;
    const sibs = simulateSiblings(four, 3, 1);
    addUserSamples(
      sibs.map((sib, i) => ({
        id: `sib_${four.map((g) => g.id).join('_')}_${i}`,
        name: `Sibling ${i + 1}`,
        coords: sib.coords,
        origin: 'model' as const,
        isG25: false,
        parents: [four[0].id, four[3].id] as [string, string],
      })),
    );
    close();
    setView('pca');
  };

  const yHap = child ? haplogroupsOf(child.yFrom) : null;
  const mtHap = child ? haplogroupsOf(child.mtFrom) : null;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-slate-950/95 shadow-2xl"
      >
        <header className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
              <Dna size={16} className="text-fuchsia-300" />
              Offspring simulator
            </h2>
            <p className="text-[11px] text-slate-500">
              The expected first-generation child of two populations
            </p>
          </div>
          <div className="ml-auto mr-3 flex rounded-lg border border-white/10 bg-white/5 p-0.5 text-[11px]">
            {([['parents', '2 parents'], ['pedigree', '4 grandparents']] as const).map(([m, label]) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`rounded-md px-2.5 py-1 transition ${
                  mode === m ? 'bg-fuchsia-500/25 text-fuchsia-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button onClick={close} className="rounded-md p-1.5 text-slate-400 hover:bg-white/10">
            <X size={16} />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {mode === 'pedigree' ? (
            <div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {[
                  ['Paternal grandfather', 'Passes the Y chromosome down to the child'],
                  ['Paternal grandmother', ''],
                  ['Maternal grandfather', ''],
                  ['Maternal grandmother', 'Passes mitochondrial DNA down to the child'],
                ].map(([title, role], i) => (
                  <PickerColumn
                    key={title}
                    title={title}
                    role={role}
                    chosen={gp[i]}
                    onChoose={(v) => setGrand(i, v)}
                  />
                ))}
              </div>
              {dad && mum && (
                <p className="mt-3 text-center text-[11px] text-slate-500">
                  Parents: <span className="text-slate-300">{dad.name}</span> and{' '}
                  <span className="text-slate-300">{mum.name}</span>
                </p>
              )}
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_auto_1fr]">
            <PickerColumn
              title="Parent 1"
              role="Paternal — passes the Y chromosome"
              chosen={p1}
              onChoose={setP1}
            />

            <div className="flex items-center justify-center">
              <button
                onClick={() => {
                  setP1(p2);
                  setP2(p1);
                }}
                title="Swap the parents, flipping which contributes Y-DNA and which mtDNA"
                className="rounded-full border border-white/10 bg-white/5 p-2.5 text-slate-300 transition hover:bg-white/15"
              >
                <ArrowLeftRight size={16} />
              </button>
            </div>

            <PickerColumn
              title="Parent 2"
              role="Maternal — passes mitochondrial DNA"
              chosen={p2}
              onChoose={setP2}
            />
          </div>
          )}

          {child && dad && mum && (
            <div className="mt-6 rounded-xl border border-fuchsia-400/20 bg-fuchsia-500/5 p-5">
              <div className="grid grid-cols-1 gap-6 md:grid-cols-[auto_1fr]">
                {/* Donut */}
                <div className="flex justify-center">
                  <svg width="140" height="140" viewBox="0 0 140 140">
                    <circle cx="70" cy="70" r={R} fill="none" stroke="#1e293b" strokeWidth="20" />
                    {childMix.map(([c, v]) => {
                      const len = (v / 100) * C;
                      const el = (
                        <motion.circle
                          key={c}
                          cx="70"
                          cy="70"
                          r={R}
                          fill="none"
                          stroke={COMPONENT_META[c]?.color ?? '#475569'}
                          strokeWidth="20"
                          strokeDasharray={`${len} ${C - len}`}
                          strokeDashoffset={-offset}
                          transform="rotate(-90 70 70)"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: 0.35 }}
                        />
                      );
                      offset += len;
                      return el;
                    })}
                    <text
                      x="70"
                      y="66"
                      textAnchor="middle"
                      className="fill-slate-100"
                      style={{ fontSize: 20, fontWeight: 700 }}
                    >
                      {childMix[0]?.[1] ?? 0}%
                    </text>
                    <text
                      x="70"
                      y="82"
                      textAnchor="middle"
                      className="fill-slate-500"
                      style={{ fontSize: 10 }}
                    >
                      {childMix[0] ? COMPONENT_META[childMix[0][0]]?.key : ''}
                    </text>
                  </svg>
                </div>

                <div>
                  <p className="mb-2 text-xs uppercase tracking-wide text-slate-500">
                    Expected admixture
                  </p>

                  {/* Three stacked bars: parent, child, parent. */}
                  {[
                    { label: dad.name, mix: dad.mix, dim: true },
                    { label: 'Child', mix: child.mix, dim: false },
                    { label: mum.name, mix: mum.mix, dim: true },
                  ].map((row) => (
                    <div key={row.label} className="mb-2">
                      <p className={`text-[11px] ${row.dim ? 'text-slate-500' : 'text-fuchsia-200'}`}>
                        {row.label}
                      </p>
                      <div
                        className={`flex overflow-hidden rounded-full ring-1 ring-black/40 ${
                          row.dim ? 'h-2.5 opacity-70' : 'h-4'
                        }`}
                      >
                        {(Object.entries(row.mix) as Array<[Component, number]>)
                          .filter(([, v]) => v > 0)
                          .sort((a, b) => b[1] - a[1])
                          .map(([c, v]) => (
                            <motion.span
                              key={c}
                              layout
                              style={{ background: COMPONENT_META[c]?.color }}
                              animate={{ width: `${v}%` }}
                              transition={{ duration: 0.4 }}
                            />
                          ))}
                      </div>
                    </div>
                  ))}

                  <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
                    {childMix.slice(0, 6).map(([c, v]) => (
                      <div key={c} className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-sm"
                          style={{ background: COMPONENT_META[c]?.color }}
                        />
                        <span className="truncate text-slate-400">
                          {COMPONENT_META[c]?.label ?? c}
                        </span>
                        <span className="ml-auto tabular-nums text-slate-200">{v}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Uniparental */}
              <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/10 pt-4 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">
                    Y-DNA — from {BY_ID.get(child.yFrom)?.name ?? dad.name}
                  </p>
                  <p className="text-sm text-slate-200">
                    {yHap?.y.length
                      ? yHap.y.slice(0, 3).map((h) => h.name).join(', ')
                      : 'No published profile for this parent'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-500">
                    mtDNA — from {BY_ID.get(child.mtFrom)?.name ?? mum.name}
                  </p>
                  <p className="text-sm text-slate-200">
                    {mtHap?.mt.length
                      ? mtHap.mt.slice(0, 3).map((h) => h.name).join(', ')
                      : 'No published profile for this parent'}
                  </p>
                </div>
              </div>

              {/* Midpoint pull */}
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="mb-2 text-[11px] uppercase tracking-wide text-slate-500">
                  Closest real populations to this child
                </p>
                <ol className="space-y-1">
                  {nearest.map((n, i) => (
                    <li key={n.pop.id} className="flex items-center gap-2 text-sm">
                      <span className="w-4 text-right text-xs text-slate-600">{i + 1}</span>
                      <span className="text-slate-200">{n.pop.name}</span>
                      <span className="flex-1 border-b border-dotted border-white/10" />
                      <span className="tabular-nums text-sky-300">{n.distance.toFixed(4)}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-2 text-[11px] text-slate-500">
                  A hybrid of two distant groups usually lands nearest some third population that
                  already lives between them — the midpoint pull.
                </p>
                {mode === 'pedigree' && (
                <p className="mt-2 text-[11px] text-amber-300/80">
                  Siblings are not identical: each inherits a different draw of its grandparents&rsquo;
                  segments. The spread used here matches the measured genome-wide figure (about 3.7%),
                  but it perturbs each grandparent independently rather than simulating recombination,
                  so the scale is right and the fine structure is not.
                </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
                <button
                  onClick={plotChild}
                  className="flex items-center gap-2 rounded-lg border border-fuchsia-400/30 bg-fuchsia-500/15 px-3 py-2 text-xs font-medium text-fuchsia-100 hover:bg-fuchsia-500/25"
                >
                  <MapPin size={13} />
                  Plot child on the views
                </button>

                {mode === 'pedigree' && (
                  <button
                    onClick={plotSiblings}
                    title="Plot three siblings of this child, with the spread recombination actually produces"
                    className="flex items-center gap-2 rounded-lg border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-medium text-sky-100 hover:bg-sky-500/25"
                  >
                    <Users size={13} />
                    Simulate siblings
                  </button>
                )}
                <span className="text-[11px] text-slate-500">
                  Adds it as a glowing node on the PCA plot, network and map.
                </span>
              </div>
            </div>
          )}

          <p className="mt-5 rounded-lg border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-[11px] leading-relaxed text-amber-200/90">
            <b>This is an expectation, not a person.</b> A child inherits one of each chromosome
            pair from each parent, so its <i>average</i> genome-wide ancestry really is the midpoint
            of its parents&rsquo; — that part is exact. But recombination makes any individual
            scatter around that average, and this app has no linkage map to model the spread, so no
            range is shown. The Y and mtDNA lines are different: those pass down whole, which is why
            swapping the parents changes them and nothing else.
          </p>
        </div>
      </motion.div>
    </div>
  );
}
