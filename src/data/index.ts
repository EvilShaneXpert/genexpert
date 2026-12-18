/**
 * Assembles the dataset: validates it, derives the three-tier cluster
 * hierarchy, and precomputes distances, neighbours and the k-NN graph.
 */
import { ANCIENT_POPULATIONS } from './ancientPopulations.ts';
import { MODERN_POPULATIONS } from './modernPopulations.ts';
import { COMPONENT_META } from './components.ts';
import {
  assertValidMix,
  buildKnnGraph,
  meanMix,
  modelFst,
} from '../utils/geneticsMath.ts';
import { COMPONENTS } from '../types/genetics.ts';
import type {
  AncestryVector,
  ClusterNode,
  Component,
  GraphEntity,
  MacroRegion,
  Population,
} from '../types/genetics.ts';

export const POPULATIONS: Population[] = [...ANCIENT_POPULATIONS, ...MODERN_POPULATIONS];

/** Fail loudly at startup rather than drawing a wrong chart. */
for (const p of POPULATIONS) assertValidMix(p.mix, p.name);

export const MACRO_REGIONS: MacroRegion[] = [
  'Europe',
  'West Asia & Caucasus',
  'North Africa',
  'Sub-Saharan Africa',
  'South Asia',
  'Central Asia & Siberia',
  'East & Southeast Asia',
  'Americas',
  'Oceania',
];

/** Where each macro region's cluster sits before the force layout runs. */
export const REGION_ANCHORS: Record<MacroRegion, [number, number]> = {
  Europe: [-360, -420],
  'West Asia & Caucasus': [40, -40],
  'North Africa': [-460, 170],
  'Sub-Saharan Africa': [-280, 560],
  'South Asia': [470, 230],
  'Central Asia & Siberia': [420, -470],
  'East & Southeast Asia': [930, 40],
  Americas: [1290, -470],
  Oceania: [1080, 540],
};

// ------------------------------------------------------------ cluster tiers

const modernByRegion = new Map<MacroRegion, typeof MODERN_POPULATIONS>();
for (const p of MODERN_POPULATIONS) {
  const list = modernByRegion.get(p.macroRegion) ?? [];
  list.push(p);
  modernByRegion.set(p.macroRegion, list);
}

export const TIER2_CLUSTERS: ClusterNode[] = [];
export const TIER1_CLUSTERS: ClusterNode[] = [];

for (const region of MACRO_REGIONS) {
  const members = modernByRegion.get(region) ?? [];
  if (!members.length) continue;
  const tier1Id = 't1_' + region.replace(/\W+/g, '_');

  const bySub = new Map<string, typeof members>();
  for (const m of members) {
    const list = bySub.get(m.subRegion) ?? [];
    list.push(m);
    bySub.set(m.subRegion, list);
  }
  for (const [subName, subMembers] of bySub) {
    TIER2_CLUSTERS.push({
      id: 't2_' + region.replace(/\W+/g, '_') + '_' + subName.replace(/\W+/g, '_'),
      kind: 'cluster',
      tier: 2,
      name: subName,
      macroRegion: region,
      subRegion: subName,
      mix: meanMix(subMembers),
      drift: 0.004,
      memberIds: subMembers.map((m) => m.id),
      parentId: tier1Id,
    });
  }
  TIER1_CLUSTERS.push({
    id: tier1Id,
    kind: 'cluster',
    tier: 1,
    name: region,
    macroRegion: region,
    mix: meanMix(members),
    drift: 0.003,
    memberIds: members.map((m) => m.id),
  });
}

for (const c of [...TIER1_CLUSTERS, ...TIER2_CLUSTERS]) assertValidMix(c.mix, c.name);

export const ENTITIES: GraphEntity[] = [...POPULATIONS, ...TIER1_CLUSTERS, ...TIER2_CLUSTERS];
export const BY_ID = new Map<string, GraphEntity>(ENTITIES.map((e) => [e.id, e]));

/** Tier 2 cluster a modern population belongs to. */
export const TIER2_OF = new Map<string, ClusterNode>();
for (const c of TIER2_CLUSTERS) for (const id of c.memberIds) TIER2_OF.set(id, c);
/** Tier 1 cluster a modern population belongs to. */
export const TIER1_OF = new Map<string, ClusterNode>();
for (const c of TIER1_CLUSTERS) for (const id of c.memberIds) TIER1_OF.set(id, c);

// ------------------------------------- proximate ancient sources (admixture arrows)

/** Which ancient population best stands in for a component in a given region. */
function proximateSource(component: Component, region: MacroRegion): string | null {
  switch (component) {
    case 'STP':
      return region === 'Europe'
        ? 'anc_CWC'
        : region === 'South Asia' || region === 'Central Asia & Siberia'
          ? 'anc_SIN'
          : 'anc_YAM';
    case 'ANF':
      return region === 'Europe' ? 'anc_EEF' : 'anc_ANF';
    case 'NAT':
      return region === 'North Africa' ? 'anc_TAF' : 'anc_LVN';
    case 'IRN':
      return region === 'South Asia' ? 'anc_IVC' : 'anc_IRN';
    case 'CHG':
      return 'anc_CHG';
    case 'WHG':
      return 'anc_WHG';
    case 'EHG':
      return 'anc_EHG';
    case 'ANE':
      return 'anc_ANE';
    case 'AASI':
      return 'anc_AASI';
    case 'EAF':
      return 'anc_MOT';
    case 'JOM':
      return 'anc_JOM';
    case 'NEA':
      return region === 'Americas'
        ? 'anc_USR'
        : region === 'East & Southeast Asia'
          ? 'anc_YRN'
          : 'anc_ANA';
    case 'SEA':
      return region === 'Oceania'
        ? 'anc_LAP'
        : region === 'East & Southeast Asia' || region === 'South Asia'
          ? 'anc_MNB'
          : null;
    case 'KHO':
      return 'anc_BBA';
    case 'CAF':
      return 'anc_SHU';
    default:
      return null;
  }
}

/** A component must reach this share before it earns an admixture arrow. */
const ARROW_THRESHOLD = 8;

/**
 * Components with no ancient proxy anywhere in this dataset. There is no
 * ancient West African, Khoe-San, Papuan or mainland Southeast Asian genome
 * here, so a population built mostly from one of them gets no arrow for its
 * largest component. That is a gap in the data, and the inspector says so
 * rather than presenting the remaining sources as the whole story.
 */
export const UNPROXIED: Partial<Record<Component, string>> = {
  WAF: 'no ancient genome exists on this lineage \u2014 Shum Laka, the one ancient sample from the region, turned out not to be ancestral to modern West Africans',
  PAP: 'ancient DNA does not survive in the New Guinea highlands',
  BEU: 'Basal Eurasian is inferred, never sampled directly',
  EAF: 'no ancient East African genome for this share',
};

/** What share of a population's ancestry its listed sources actually explain. */
export interface Coverage {
  explained: number;
  missing: Array<{ component: Component; percent: number; why: string }>;
}
const coverageCache = new Map<string, Coverage>();

export function sourceCoverage(p: GraphEntity): Coverage {
  const hit = coverageCache.get(p.id);
  if (hit) return hit;
  const missing: Coverage['missing'] = [];
  let explained = 0;
  for (const c of COMPONENTS) {
    const v = p.mix[c] ?? 0;
    if (!v) continue;
    const src = p.kind === 'modern' ? proximateSource(c, p.macroRegion) : null;
    if (src && BY_ID.has(src)) explained += v;
    else if (v >= ARROW_THRESHOLD) {
      missing.push({ component: c, percent: v, why: UNPROXIED[c] ?? 'no proxy for this component' });
    }
  }
  const out = { explained, missing: missing.sort((a, b) => b.percent - a.percent) };
  coverageCache.set(p.id, out);
  return out;
}

for (const p of MODERN_POPULATIONS) {
  if (p.sources?.length) continue;
  const ids = new Set<string>();
  for (const c of COMPONENTS) {
    const v = p.mix[c] ?? 0;
    if (v < ARROW_THRESHOLD) continue;
    const s = proximateSource(c, p.macroRegion);
    if (s && BY_ID.has(s)) ids.add(s);
  }
  p.sources = [...ids];
}

/**
 * Populations modelled with byte-identical ancestry. At 18 components a lot of
 * real distinctions are simply below the resolution of the model: the published
 * work does not separate Yoruba from Esan this way, and inventing a difference
 * would be inventing data. The distance between two such populations therefore
 * comes from drift alone, and the inspector says so instead of implying a
 * precision the model does not have.
 */
const mixSignature = (p: GraphEntity) => COMPONENTS.map((c) => p.mix[c] ?? 0).join(',');
export const SHARED_MIX: ReadonlyMap<string, readonly string[]> = (() => {
  const bySig = new Map<string, string[]>();
  for (const p of POPULATIONS) {
    const k = mixSignature(p);
    if (!bySig.has(k)) bySig.set(k, []);
    bySig.get(k)!.push(p.id);
  }
  const out = new Map<string, readonly string[]>();
  for (const ids of bySig.values()) {
    if (ids.length < 2) continue;
    for (const id of ids) out.set(id, ids.filter((x) => x !== id));
  }
  return out;
})();

// ------------------------------------------------------- distances & graph

const fstCache = new Map<string, number>();

export function fst(a: GraphEntity, b: GraphEntity): number {
  if (a.id === b.id) return 0;
  const key = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
  let v = fstCache.get(key);
  if (v === undefined) {
    v = modelFst(a, b);
    fstCache.set(key, v);
  }
  return v;
}

/** Every population ranked by distance from the given one. */
const neighbourCache = new Map<string, Array<[Population, number]>>();

export function neighbours(e: GraphEntity): Array<[Population, number]> {
  let list = neighbourCache.get(e.id);
  if (!list) {
    list = POPULATIONS.filter((q) => q.id !== e.id)
      .map((q) => [q, fst(e, q)] as [Population, number])
      .sort((x, y) => x[1] - y[1]);
    neighbourCache.set(e.id, list);
  }
  return list;
}

/** Populations this one contributed ancestry to. */
export const DESCENDANTS = new Map<string, Population[]>();
for (const p of POPULATIONS) {
  for (const s of p.sources ?? []) {
    const list = DESCENDANTS.get(s) ?? [];
    list.push(p);
    DESCENDANTS.set(s, list);
  }
}

/** Genetic centrality: how close a population sits to everything else. */
export const CENTRALITY = new Map<string, number>();
for (const p of POPULATIONS) {
  let sum = 0;
  for (const [, v] of neighbours(p)) sum += Math.exp(-v / 0.03);
  CENTRALITY.set(p.id, sum);
}

/** k-NN graph over all populations, for shortest-path search. */
export const KNN_GRAPH = buildKnnGraph(POPULATIONS, 6);

/** Sources offered in the Admixture Lab: ancient populations first. */
export const MODEL_SOURCES = [...ANCIENT_POPULATIONS, ...MODERN_POPULATIONS];

export function nameOf(id: string): string {
  return BY_ID.get(id)?.name ?? id;
}

export function lineageOf(mix: AncestryVector): string {
  const totals: Record<string, number> = {};
  for (const c of COMPONENTS) {
    const v = mix[c];
    if (v) {
      const l = COMPONENT_META[c].lineage;
      totals[l] = (totals[l] ?? 0) + v;
    }
  }
  return Object.entries(totals).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Near Eastern';
}

export const DATASET_STATS = {
  total: POPULATIONS.length,
  ancient: ANCIENT_POPULATIONS.length,
  modern: MODERN_POPULATIONS.length,
  regions: TIER1_CLUSTERS.length,
  subRegions: TIER2_CLUSTERS.length,
};

export { COMPONENT_META, ANCIENT_POPULATIONS, MODERN_POPULATIONS };
export { ANCESTRY_LAYERS, LINEAGE_COLORS } from './components.ts';
