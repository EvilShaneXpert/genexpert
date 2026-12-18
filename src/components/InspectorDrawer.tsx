/** Right-hand slide-over: ancestry, closest neighbours, sources, context. */
import { AnimatePresence, motion } from 'framer-motion';
import { TRAIT_META, traitsOf } from '../data/traits.ts';
import Karyogram from './Karyogram.tsx';
import { X, GitCompare, FlaskConical, ChevronRight } from 'lucide-react';
import {
  BY_ID,
  CENTRALITY,
  DESCENDANTS,
  LINEAGE_COLORS,
  SHARED_MIX,
  TIER2_OF,
  fst,
  lineageOf,
  neighbours,
  sourceCoverage,
} from '../data/index.ts';
import { isOpen, useAtlas } from '../store/useAtlas.ts';
import { Donut, MixLegend, StackedBar, Meter, labelOf } from './charts.tsx';
import { haplogroupsOf, bottleneckOf } from '../data/haplogroups.ts';
import { MODERN_POPULATIONS } from '../data/modernPopulations.ts';
import type { Confidence, GraphEntity, Population } from '../types/genetics.ts';

/** Every modern drift value, for ranking one population against the rest. */
const ALL_DRIFT = MODERN_POPULATIONS.map((p) => p.drift);

const BAND_COLOR: Record<string, string> = {
  minimal: 'text-emerald-300 border-emerald-400/30 bg-emerald-400/10',
  moderate: 'text-sky-300 border-sky-400/30 bg-sky-400/10',
  marked: 'text-amber-300 border-amber-400/30 bg-amber-400/10',
  strong: 'text-orange-300 border-orange-400/30 bg-orange-400/10',
  extreme: 'text-rose-300 border-rose-400/30 bg-rose-400/10',
};

const ERA_COLOR: Record<string, string> = {
  Paleolithic: '#a78bfa', Neolithic: '#34d399', 'Bronze Age': '#fbbf24',
  'Iron Age': '#fb923c', Modern: '#38bdf8',
};

const CONFIDENCE_TEXT: Record<Confidence, string> = {
  high: 'Several published models agree on this breakdown.',
  medium: 'Published, but from fewer studies or with wide error bars.',
  low: 'Thin published data. Treat this one as illustrative.',
};
const CONFIDENCE_COLOR: Record<Confidence, string> = {
  high: '#4ade80', medium: '#fbbf24', low: '#f87171',
};

function Chip({ label, colour }: { label: string; colour: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-2.5 py-1 text-xs">
      <i className="h-2 w-2 rounded-full" style={{ background: colour }} />
      {label}
    </span>
  );
}

/**
 * Published frequencies of the best-understood adaptive alleles.
 *
 * Shows nothing but a plain statement where the population has not been typed:
 * a blank is honest, a regional guess dressed as a measurement is not.
 */
function TraitSection({ entity }: { entity: Population }) {
  const profile = traitsOf(entity.id);

  if (!profile) {
    return (
      <Section title="Key adaptive traits">
        <p className="text-xs leading-relaxed text-slate-500">
          No published allele frequencies for this population. Only{' '}
          {Object.keys(TRAIT_META).length} traits are covered here, and only for groups a study
          actually typed — nearby populations are not a substitute, because these alleles can
          swing sharply over short distances.
        </p>
      </Section>
    );
  }

  return (
    <Section title="Key adaptive traits">
      <div className="space-y-3">
        {profile.entries.map((t) => (
          <div key={t.meta.key}>
            <div className="flex items-baseline gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm"
                style={{ background: t.meta.colour }}
              />
              <span className="text-sm font-medium text-slate-200">{t.meta.name}</span>
              <span className="ml-auto text-sm font-semibold tabular-nums text-slate-100">
                {t.pct}%
              </span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full"
                style={{ width: `${t.pct}%`, background: t.meta.colour }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{t.meta.gene}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{t.meta.effect}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{t.meta.pressure}</p>
            {t.note && <p className="mt-0.5 text-[11px] text-sky-300/80">{t.note}</p>}
            {t.regional && (
              <p className="mt-0.5 text-[11px] text-amber-300/80">
                Regional figure: this allele is at this frequency across the area, which is the
                published finding rather than a value measured in this group alone.
              </p>
            )}
          </div>
        ))}
      </div>
      {profile.refs && (
        <p className="mt-3 border-t border-white/10 pt-2 text-[11px] text-slate-600">
          {profile.refs}. Frequencies are of the selected allele, rounded to whole percent.
        </p>
      )}
    </Section>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <h3 className="mb-2 mt-7 text-sm font-semibold text-slate-300">{title}</h3>
      {children}
    </>
  );
}

function PopLink({ p, suffix }: { p: GraphEntity; suffix?: string }) {
  const select = useAtlas((s) => s.select);
  return (
    <button
      onClick={() => select(p.id)}
      className="flex w-full items-baseline gap-2 text-left text-sm hover:text-sky-300"
    >
      <span className="flex-1 underline decoration-white/20 underline-offset-4">{p.name}</span>
      {suffix && <span className="tabular-nums text-xs text-slate-400">{suffix}</span>}
    </button>
  );
}

export default function InspectorDrawer() {
  const selectedId = useAtlas((s) => s.selectedId);
  const select = useAtlas((s) => s.select);
  const startPick = useAtlas((s) => s.startPick);
  const openLab = useAtlas((s) => s.openLab);
  const toggleExpand = useAtlas((s) => s.toggleExpand);
  const entity = selectedId ? BY_ID.get(selectedId) : null;

  return (
    <AnimatePresence>
      {entity && (
        <motion.aside
          key={entity.id}
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          className="absolute right-0 top-0 z-20 h-full w-full overflow-y-auto border-l border-white/10 bg-slate-950/80 p-6 backdrop-blur-xl sm:w-[440px]"
          aria-label={`Details for ${entity.name}`}
        >
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-2xl font-semibold leading-tight text-white">{entity.name}</h2>
            <button onClick={() => select(null)} aria-label="Close"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-white/10">
              <X size={18} />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {entity.kind === 'cluster' ? (
              <Chip label={entity.tier === 1 ? 'Region' : 'Sub-region'} colour="#94a3b8" />
            ) : (
              <>
                <Chip label={entity.era} colour={ERA_COLOR[entity.era] ?? '#94a3b8'} />
                {entity.kind === 'modern' && <Chip label={entity.subRegion} colour="#94a3b8" />}
                {entity.kind === 'ancient' && <Chip label={entity.age} colour="#a78bfa" />}
                {entity.kind === 'modern' && entity.language && (
                  <Chip label={entity.language} colour="#818cf8" />
                )}
              </>
            )}
            <Chip label={lineageOf(entity.mix)} colour={LINEAGE_COLORS[lineageOf(entity.mix)] ?? '#94a3b8'} />
          </div>

          {entity.kind !== 'cluster' && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-white/10 bg-white/[.03] p-3 text-xs text-slate-400">
              <i className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: CONFIDENCE_COLOR[entity.confidence] }} />
              <span>
                <b className="text-slate-300">Confidence: {entity.confidence}.</b>{' '}
                {CONFIDENCE_TEXT[entity.confidence]}
                {entity.refs?.length ? ` Sources: ${entity.refs.join('; ')}.` : ''}
              </span>
            </div>
          )}

          <Section title={entity.kind === 'cluster' ? 'Average ancestry of members' : 'Ancestral admixture'}>
            <div className="flex items-center gap-5">
              <Donut mix={entity.mix} />
              <MixLegend mix={entity.mix} />
            </div>
            <div className="mt-4">
              <StackedBar mix={entity.mix} />
            </div>
          </Section>

          {entity.kind === 'cluster' ? (
            <ClusterBody entity={entity} onToggle={() => { toggleExpand(entity.id); select(null); }} />
          ) : (
            <PopulationBody entity={entity} onCompare={() => startPick(entity.id)} onModel={() => openLab(entity.id)} />
          )}
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

function ClusterBody({ entity, onToggle }: { entity: Extract<GraphEntity, { kind: 'cluster' }>; onToggle: () => void }) {
  const open = useAtlas((s) => isOpen(s, entity));
  const members = entity.memberIds.map((id) => BY_ID.get(id)).filter(Boolean) as Population[];
  const ranked = members.map((m) => [m, fst(m, entity)] as [Population, number]).sort((a, b) => a[1] - b[1]);
  return (
    <>
      <button onClick={onToggle}
        className="mt-5 w-full rounded-lg border border-white/10 py-2.5 text-sm hover:bg-white/5">
        {open ? 'Collapse this group' : 'Open this group on the map'}
      </button>
      <Section title={`${members.length} populations`}>
        <div className="space-y-1.5">
          {ranked.map(([m, v]) => <PopLink key={m.id} p={m} suffix={v.toFixed(3)} />)}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Sorted by F<sub>ST</sub> to the group average, so the most typical members come first.
        </p>
      </Section>
    </>
  );
}

function PopulationBody({
  entity, onCompare, onModel,
}: { entity: Population; onCompare: () => void; onModel: () => void }) {
  const all = neighbours(entity);
  const modernTop = all.filter(([q]) => q.kind === 'modern').slice(0, 5);
  const ancientTop = all.filter(([q]) => q.kind === 'ancient').slice(0, 3);
  const maxV = modernTop.at(-1)?.[1] ?? 0.1;
  const sources = (entity.sources ?? []).map((id) => BY_ID.get(id)).filter(Boolean) as Population[];
  const children = DESCENDANTS.get(entity.id) ?? [];
  const sub = TIER2_OF.get(entity.id);
  const centrality = CENTRALITY.get(entity.id) ?? 0;
  const coverage = sourceCoverage(entity);
  const twins = (SHARED_MIX.get(entity.id) ?? []).map((id) => BY_ID.get(id)).filter(Boolean) as Population[];

  return (
    <>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button onClick={onCompare}
          className="flex items-center justify-center gap-2 rounded-lg border border-sky-400/40 bg-sky-500/15 py-2.5 text-sm text-sky-200 hover:bg-sky-500/25">
          <GitCompare size={15} /> Compare
        </button>
        <button onClick={onModel}
          className="flex items-center justify-center gap-2 rounded-lg border border-fuchsia-400/40 bg-fuchsia-500/15 py-2.5 text-sm text-fuchsia-200 hover:bg-fuchsia-500/25">
          <FlaskConical size={15} /> Model it
        </button>
      </div>

      {twins.length > 0 && (
        <p className="mt-5 rounded-lg border border-white/10 bg-white/[.03] p-3 text-[11px] leading-relaxed text-slate-400">
          <b className="text-slate-300">Modelled identically to{' '}
          {twins.map((t) => t.name).join(', ')}.</b>{' '}
          At 18 components these are not separated by the published work this dataset
          follows, so the distance between them here comes from drift alone, not from any
          modelled difference in ancestry. Treat their ordering as unresolved.
        </p>
      )}

      <Section title="Closest modern populations">
        <ol className="space-y-2.5">
          {modernTop.map(([q, v], i) => (
            <li key={q.id}>
              <div className="flex items-baseline gap-2">
                <span className="w-4 tabular-nums text-slate-500">{i + 1}</span>
                <span className="flex-1"><PopLink p={q} /></span>
                <span className="tabular-nums text-sm font-semibold text-sky-300">{v.toFixed(4)}</span>
              </div>
              <div className="ml-6 mt-1">
                <Meter value={v} max={maxV} colour={LINEAGE_COLORS[lineageOf(q.mix)] ?? '#38bdf8'} />
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[11px] text-slate-500">
          Model F<sub>ST</sub>; 0 means identical gene pools. Estimated from ancestry, not measured.
        </p>
      </Section>

      <Section title="Closest ancient populations">
        <div className="space-y-1.5">
          {ancientTop.map(([q, v]) => <PopLink key={q.id} p={q} suffix={v.toFixed(4)} />)}
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Ancient genomes often look closer than living neighbours do: they have had less time to
          accumulate drift of their own, which lowers F<sub>ST</sub> to everyone.
        </p>
      </Section>

      {(sources.length > 0 || coverage.missing.length > 0) && (
        <Section title="Formed from">
          {sources.length > 0 ? (
            <div className="space-y-1.5">{sources.map((s) => <PopLink key={s.id} p={s} />)}</div>
          ) : (
            <p className="text-sm text-slate-400">
              No ancient source is drawn for this population at all.
            </p>
          )}
          {coverage.missing.length > 0 && (
            <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/[.07] p-2.5 text-[11px] leading-relaxed text-amber-200/90">
              {sources.length > 0
                ? `These sources account for ${coverage.explained.toFixed(0)}% of this population's ancestry. No arrow is drawn for `
                : 'No arrow is drawn for '}
              {coverage.missing.map((m, i) => (
                <span key={m.component}>
                  {i > 0 && (i === coverage.missing.length - 1 ? ' and ' : ', ')}
                  <b>{m.percent}% {labelOf(m.component).split(' (')[0]}</b> ({m.why})
                </span>
              ))}
              .
            </p>
          )}
        </Section>
      )}

      {children.length > 0 && (
        <Section title="Contributed ancestry to">
          <div className="space-y-1.5">
            {children.slice(0, 14).map((c) => <PopLink key={c.id} p={c} />)}
            {children.length > 14 && (
              <p className="pt-1 text-xs text-slate-500">+{children.length - 14} more</p>
            )}
          </div>
        </Section>
      )}

      <Section title="Ancestral mosaic">
        <Karyogram pop={entity} />
      </Section>

      <TraitSection entity={entity} />

      <HaplogroupSection entity={entity} />

      <BottleneckSection entity={entity} />

      <Section title={entity.kind === 'ancient' ? 'Archaeological context' : 'Historical context'}>
        <p className="text-sm leading-relaxed text-slate-300">
          {entity.note ?? autoNote(entity)}
        </p>
      </Section>

      {sub && (
        <Section title="Part of">
          <PopLink p={sub} />
        </Section>
      )}

      <div className="mt-6 flex items-center gap-2 border-t border-white/10 pt-4 text-[11px] text-slate-500">
        <ChevronRight size={12} />
        Genetic centrality {centrality.toFixed(1)} — how close this population sits to all others,
        and what sets its size on the graph.
      </div>
    </>
  );
}

/** Y-DNA and mtDNA, where somebody has published a survey for this group. */
function HaplogroupSection({ entity }: { entity: Population }) {
  const h = haplogroupsOf(entity.id);

  if (!h)
    return (
      <Section title="Uniparental haplogroups">
        <p className="text-sm text-slate-400">
          No Y-DNA or mtDNA survey is recorded here for this population. Frequencies only exist
          where somebody sampled the group and published the counts, and carrying a neighbour's
          numbers across would invent a result rather than report one.
        </p>
      </Section>
    );

  const row = (g: { name: string; percent?: number }) => (
    <div key={g.name} className="flex items-baseline gap-2 text-sm">
      <span className="w-11 shrink-0 text-right font-mono text-xs text-slate-300">
        {g.percent === undefined ? '\u2014' : `${g.percent}%`}
      </span>
      <span className="min-w-0 flex-1 truncate text-slate-200">{g.name}</span>
      {g.percent !== undefined && (
        <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-white/10">
          <span
            className="block h-full rounded-full bg-slate-300/70"
            style={{ width: `${Math.min(100, g.percent)}%` }}
          />
        </span>
      )}
    </div>
  );

  return (
    <Section title="Uniparental haplogroups">
      <div className="mb-2.5">
        <span
          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
            h.confidence === 'surveyed'
              ? 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300'
              : 'border-amber-400/30 bg-amber-400/10 text-amber-300'
          }`}
        >
          {h.confidence === 'surveyed' ? 'Surveyed population' : 'Regional pattern'}
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-sky-300/80">
            Y-DNA &middot; father&rsquo;s line
          </p>
          <div className="space-y-1">{h.y.map(row)}</div>
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-rose-300/80">
            mtDNA &middot; mother&rsquo;s line
          </p>
          <div className="space-y-1">{h.mt.map(row)}</div>
        </div>
      </div>

      {h.confidence === 'regional' && (
        <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 p-2.5 text-xs leading-relaxed text-amber-200">
          <b>Regional pattern, not a survey of this group.</b> No haplogroup study has broken out
          this population on its own, so these are the frequencies of the surrounding region. It
          very likely resembles them, but that has not been shown. Treat the numbers as the shape of
          the neighbourhood rather than as a measurement of this group.
        </p>
      )}

      {h.note && (
        <p className="mt-3 rounded-lg border border-white/10 bg-white/5 p-2.5 text-xs leading-relaxed text-slate-300">
          {h.note}
        </p>
      )}

      <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500">
        {h.confidence === 'surveyed'
          ? 'Published counts for this population, rounded: they shift by a few points between studies and between districts. '
          : ''}
        Each haplogroup follows a single line of descent, so it can disagree with the ancestry above
        without either being wrong.
        {h.refs?.length ? ` ${h.refs.join('; ')}.` : ''}
      </p>
    </Section>
  );
}

/** Drift read as a founder-effect indicator, which is what it measures. */
function BottleneckSection({ entity }: { entity: Population }) {
  if (entity.kind !== 'modern') return null;
  const b = bottleneckOf(entity.drift, ALL_DRIFT);
  const pct = Math.round(b.percentile * 100);

  return (
    <Section title="Endogamy and founder effect">
      <div className="flex items-center gap-2">
        <span className={`rounded-md border px-2 py-0.5 text-xs font-medium ${BAND_COLOR[b.band]}`}>
          {b.label}
        </span>
        <span className="font-mono text-xs text-slate-400">drift {entity.drift.toFixed(4)}</span>
      </div>

      <div className="mt-2.5">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-400"
            style={{ width: `${Math.max(2, pct)}%` }}
          />
        </div>
        <p className="mt-1 text-[11px] text-slate-500">
          More drifted than {pct}% of the {ALL_DRIFT.length} modern populations here.
        </p>
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{b.blurb}</p>

      <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
        Drift measures how far a population has moved by chance rather than by admixture, which is
        what a founder effect is. It is not a count of cousin marriages, and a high reading can come
        from a small founding group, from long isolation, or from both at once.
      </p>
    </Section>
  );
}

function autoNote(p: Population): string {
  const parts = (Object.entries(p.mix) as Array<[string, number]>)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([k, v]) => `${v}% ${k}`);
  return `Modelled as ${parts.join(', ')}. No published narrative is recorded for this entry yet.`;
}
