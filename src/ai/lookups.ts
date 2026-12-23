/**
 * What the AI helper can look up, and what it can do in the app.
 *
 * The model only picks a command. The answer is worked out here, with the same functions the panels
 * use, and the text that comes back is all the model has to go on. So each result is plain English,
 * spells every ancestry out in full (a small model guesses at initials) and carries its own caveats.
 */
import {
  ANCESTRY_LAYERS,
  ANCIENT_POPULATIONS,
  BY_ID,
  DATASET_STATS,
  MACRO_REGIONS,
  MODERN_POPULATIONS,
  POPULATIONS,
  SHARED_MIX,
  TIER2_OF,
  fst,
  nameOf,
  neighbours,
  sourceCoverage,
} from '../data/index.ts';
import { coordsForMix, modelCoords } from '../data/coordinates.ts';
import { HAPLOGROUP_COVERAGE, HAPLOGROUP_SURVEYED, bottleneckOf, haplogroupsOf } from '../data/haplogroups.ts';
import type { Haplogroup } from '../data/haplogroups.ts';
import { TOURS } from '../data/tours.ts';
import { TRAIT_COVERAGE, TRAIT_META, traitsOf } from '../data/traits.ts';
import type { TraitKey } from '../data/traits.ts';
import { ERA_ORDER, useAtlas } from '../store/useAtlas.ts';
import type { ViewMode } from '../store/useAtlas.ts';
import { COMPONENTS } from '../types/genetics.ts';
import type { AncestryVector, Component, GraphEntity, Population } from '../types/genetics.ts';
import { verdictFor } from '../utils/coords.ts';
import { fitAdmixture, fstWords, searchModels } from '../utils/geneticsMath.ts';
import { makeOffspring, nearestTo } from '../utils/offspring.ts';
import { findGroup, similar } from './names.ts';
import type { Match } from './names.ts';

export interface Looked {
  /** Short label for the chat, e.g. "Compared Finnish with Greek". */
  title: string;
  /** What the model reads, and what the visitor sees when they open the label. */
  text: string;
  /** Shows the same thing in the app. */
  open?: () => void;
}

/** The atlas cannot answer, in words the model can pass on. Any other error is a bug and is not caught. */
class Missing extends Error {}

// ------------------------------------------------------------------ wording

const LABEL: Record<Component, string> = {
  STP: 'steppe herder (Yamnaya-like)',
  ANF: 'Anatolian farmer',
  NAT: 'Levant farmer',
  IRN: 'Iranian farmer',
  CHG: 'Caucasus hunter-gatherer',
  WHG: 'Western hunter-gatherer',
  EHG: 'Eastern hunter-gatherer',
  ANE: 'Ancient North Eurasian',
  AASI: 'Ancient South Indian',
  NEA: 'Northern East Asian',
  SEA: 'Southern East Asian',
  JOM: 'Jomon (ancient Japan)',
  PAP: 'Papuan',
  KHO: 'San-related',
  CAF: 'Central African forager',
  WAF: 'West African',
  EAF: 'East African forager',
  BEU: 'Basal Eurasian',
};

/** Ancestries that can be ranked or highlighted: the app's layer for each, narrowed to one component where given. */
export const ANCESTRIES: Record<string, [layer: string, only?: Component]> = {
  steppe: ['Steppe_EMBA'],
  'Anatolian farmer': ['ANF'],
  'Levant farmer': ['Levant_N'],
  'Iranian farmer': ['Iran_N'],
  'Caucasus hunter-gatherer': ['CHG'],
  'Western hunter-gatherer': ['WHG'],
  'Eastern hunter-gatherer': ['EHG'],
  'Ancient North Eurasian': ['ANE'],
  'Ancient South Indian': ['AASI'],
  'East Asian': ['East_Eurasian'],
  'Northern East Asian': ['East_Eurasian', 'NEA'],
  'Southern East Asian': ['East_Eurasian', 'SEA'],
  Jomon: ['East_Eurasian', 'JOM'],
  African: ['Sub-Saharan'],
  'West African': ['Sub-Saharan', 'WAF'],
  'Central African forager': ['Sub-Saharan', 'CAF'],
  'East African forager': ['Sub-Saharan', 'EAF'],
  'San-related': ['Sub-Saharan', 'KHO'],
  Papuan: ['Australasian'],
  'Basal Eurasian': ['Basal_Eurasian'],
};

export const TRAITS: Record<string, TraitKey> = {
  'lactose tolerance': 'LCT',
  'altitude tolerance': 'EPAS1',
  'Duffy-null': 'DUFFY',
  'sickle cell': 'HBS',
  'EDAR variant': 'EDAR',
  'alcohol flush': 'ALDH2',
};

const pct = (v: number) => `${Math.round(v)}%`;
const dist = (v: number) => `${v.toFixed(4)} (${fstWords(v).toLowerCase()})`;
const ranked = (list: Array<[Population, number]>, n: number) =>
  list.slice(0, n).map(([p, v]) => `${p.name} ${dist(v)}`).join('; ');
const mixText = (mix: AncestryVector) =>
  COMPONENTS.filter((c) => (mix[c] ?? 0) >= 1)
    .sort((a, b) => mix[b]! - mix[a]!)
    .map((c) => `${pct(mix[c]!)} ${LABEL[c]}`)
    .join(', ');
const lines = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join('\n');
const haploText = (list: Haplogroup[]) =>
  list.map((h) => h.name + (h.percent === undefined ? '' : ` ${h.percent}%`)).join(', ') || 'no figures';

const YARDSTICK = (() => {
  const from = (id: string) => fst(BY_ID.get('mod_ENGLI')!, BY_ID.get(id)!).toFixed(4);
  return `For scale: English to French is ${from('mod_FRANC')}, to Northern Han ${from('mod_HANNO')}, to Yoruba ${from('mod_YORUB')}.`;
})();

const drifts = MODERN_POPULATIONS.map((p) => p.drift);

// -------------------------------------------------------------------- names

function group(text: string): Match {
  const m = findGroup(text);
  if (m) return m;
  const near = similar(text);
  throw new Missing(
    `The atlas has no entry for "${text}".` +
      (near.length ? ` Similar names: ${near.join('; ')}.` : '') +
      ' It leaves out caste, clan, sect and religious groups and mixed modern nationalities, because there is no published figure to use.',
  );
}

/** Says when the entry used is not quite, or not only, what was asked for. */
function caveat(asked: string, m: Match): string | false {
  const others = m.others.filter((e) => e.kind === m.entity.kind);
  if (!m.exact)
    return `Note: the atlas has no entry called "${asked}". This is ${m.entity.name}, which only shares part of the name, so say so.`;
  if (!others.length) return false;
  const more = others.length > 4 ? ` and ${others.length - 4} more` : '';
  return `"${asked}" covers several entries. This uses ${m.entity.name}; there is also ${others.slice(0, 4).map((e) => e.name).join('; ')}${more}.`;
}

const membersOf = (e: GraphEntity): Population[] =>
  e.kind === 'cluster' ? (e.memberIds.map((id) => BY_ID.get(id)) as Population[]) : [e];

/**
 * Where to look: "world", "ancient", or anything that names a region or a country with several groups.
 * The label is written to follow the word "in".
 */
function place(text = 'world'): { pops: Population[]; label: string; known: boolean } {
  if (/\bancient\b/i.test(text))
    return { pops: ANCIENT_POPULATIONS, label: `the ${ANCIENT_POPULATIONS.length} ancient groups`, known: true };
  const m = findGroup(text);
  const found = m ? [m.entity, ...(m.entity.kind === 'cluster' ? [] : m.others.filter((e) => e.kind === m.entity.kind))] : [];
  const pops = [...new Set(found.flatMap(membersOf))];
  if (pops.length > 1)
    return { pops, label: `${m!.entity.kind === 'cluster' ? m!.entity.name : text} (${pops.length} groups)`, known: true };
  const world = /^(world|anywhere|worldwide|all|modern.*|everyone|everywhere|global)?$/i.test(text.trim());
  return {
    pops: MODERN_POPULATIONS,
    label: `all ${MODERN_POPULATIONS.length} modern groups` + (world ? '' : ` (the atlas has no region called "${text}")`),
    known: world,
  };
}

// ------------------------------------------------------------------ lookups

function profile(name: string): Looked {
  const m = group(name);
  const e = m.entity;
  const near = neighbours(e);
  const open = () => show(e.id);
  if (e.kind === 'cluster') {
    const inside = new Set(e.memberIds);
    return {
      title: `Looked up ${e.name}`,
      open,
      text: lines(
        caveat(name, m),
        `${e.name} is a region with ${e.memberIds.length} modern groups: ${membersOf(e).map((p) => p.name).join(', ')}.`,
        `Average ancestry: ${mixText(e.mix)}.`,
        `Closest groups outside it: ${ranked(near.filter(([p]) => p.kind === 'modern' && !inside.has(p.id)), 4)}.`,
      ),
    };
  }
  const h = haplogroupsOf(e.id);
  const traits = traitsOf(e.id);
  const isolation = bottleneckOf(e.drift, drifts);
  const gaps = e.kind === 'modern' ? sourceCoverage(e).missing : [];
  const twins = SHARED_MIX.get(e.id) ?? [];
  return {
    title: `Looked up ${e.name}`,
    open,
    text: lines(
      caveat(name, m),
      e.kind === 'modern'
        ? `${e.name}: a modern group in ${TIER2_OF.get(e.id)?.name ?? e.macroRegion}, ${e.macroRegion}.`
        : `${e.name}: an ancient group, ${e.era}, ${e.age}, ${e.macroRegion}.`,
      e.note && `Background: ${e.note}`,
      `Ancestry: ${mixText(e.mix)}.`,
      `Closest modern groups by genetic distance: ${ranked(near.filter(([p]) => p.kind === 'modern'), 5)}.`,
      `Closest ancient groups: ${ranked(near.filter(([p]) => p.kind === 'ancient'), 3)}.`,
      twins.length > 0 && `Modelled with exactly the same ancestry as ${twins.map(nameOf).join(', ')}, so the atlas cannot tell them apart.`,
      !!e.sources?.length && `Formed from: ${e.sources.map(nameOf).join(', ')}.`,
      gaps.length > 0 && `No ancient source is known for ${gaps.map((g) => `${g.percent}% ${LABEL[g.component]} (${g.why})`).join('; ')}.`,
      e.kind === 'modern' && `Isolation: ${isolation.label}. ${isolation.blurb}`,
      h && `Y-DNA (father's line): ${haploText(h.y)}. mtDNA (mother's line): ${haploText(h.mt)}.` +
        (h.confidence === 'regional' ? ' These are figures for the surrounding region, not a survey of this group.' : ''),
      h?.note,
      traits && `Traits: ${traits.entries.map((t) => `${t.meta.name} ${t.pct}%${t.regional ? ' (regional figure)' : ''}`).join(', ')}.`,
      e.confidence !== 'high' && `Confidence in this ancestry estimate: ${e.confidence}.`,
      !!e.refs?.length && `Source: ${e.refs.slice(0, 2).join('; ')}.`,
    ),
  };
}

function compare(nameA: string, nameB: string): Looked {
  const [ma, mb] = [group(nameA), group(nameB)];
  const [a, b] = [ma.entity, mb.entity];
  if (a.id === b.id) throw new Missing(`"${nameA}" and "${nameB}" are the same entry in the atlas, ${a.name}.`);
  const share = (c: Component) => [a.mix[c] ?? 0, b.mix[c] ?? 0];
  const shared = COMPONENTS.reduce((sum, c) => sum + Math.min(...share(c)), 0);
  const gaps = COMPONENTS.map((c) => [c, ...share(c)] as [Component, number, number])
    .filter(([, x, y]) => Math.abs(x - y) >= 3)
    .sort((x, y) => Math.abs(y[1] - y[2]) - Math.abs(x[1] - x[2]))
    .slice(0, 4);
  return {
    title: `Compared ${a.name} with ${b.name}`,
    open: () => show(a.id, b.id),
    text: lines(
      caveat(nameA, ma),
      caveat(nameB, mb),
      `Genetic distance between ${a.name} and ${b.name}: ${dist(fst(a, b))}. ${YARDSTICK}`,
      `Overlap of their ancestry mixes: ${pct(shared)}.`,
      `${a.name}: ${mixText(a.mix)}.`,
      `${b.name}: ${mixText(b.mix)}.`,
      gaps.length > 0 &&
        `Biggest differences: ${gaps.map(([c, x, y]) => `${LABEL[c]}, ${a.name} ${pct(x)} and ${b.name} ${pct(y)}`).join('; ')}.`,
      SHARED_MIX.get(a.id)?.includes(b.id) &&
        'The atlas models these two with exactly the same ancestry, so the distance comes only from isolation, not from any known difference.',
    ),
  };
}

function closest(name: string, where?: string): Looked {
  const m = group(name);
  const at = place(where);
  const own = new Set(membersOf(m.entity).map((p) => p.id));
  const near = neighbours(m.entity).filter(([p]) => !own.has(p.id));
  const inPlace = new Set(at.pops.map((p) => p.id));
  const top = near.filter(([p]) => inPlace.has(p.id)).slice(0, 8);
  const twins = (SHARED_MIX.get(m.entity.id) ?? []).filter((id) => top.some(([p]) => p.id === id));
  return {
    title: `Found the groups closest to ${m.entity.name}`,
    open: () => show(m.entity.id),
    text: lines(
      caveat(name, m),
      `Closest to ${m.entity.name} in ${at.label}, by genetic distance: ${ranked(top, 8)}.`,
      at.pops === MODERN_POPULATIONS && `Closest ancient groups: ${ranked(near.filter(([p]) => p.kind === 'ancient'), 3)}.`,
      twins.length > 0 && `${twins.map(nameOf).join(', ')} ${twins.length > 1 ? 'have' : 'has'} exactly the same modelled ancestry, so that order means nothing.`,
      at.pops === ANCIENT_POPULATIONS && 'Ancient groups often look closer than living neighbours, because they had less time to drift apart.',
    ),
  };
}

const ancestryValue = (name: string) => {
  const [layer, only] = ANCESTRIES[name];
  const weights = only ? { [only]: 1 } : ANCESTRY_LAYERS.find((l) => l.name === layer)!.weights;
  return (p: Population) => COMPONENTS.reduce((sum, c) => sum + (weights[c] ?? 0) * (p.mix[c] ?? 0), 0);
};

function rank(measure: string, order: string, where?: string): Looked {
  const at = place(where);
  const least = order === 'least';
  const title = `Ranked ${measure} in ${at.label}`;
  const sorted = (value: (p: Population) => number | null) =>
    at.pops
      .map((p) => [p, value(p)] as [Population, number | null])
      .filter((x): x is [Population, number] => x[1] !== null)
      .sort((a, b) => (least ? a[1] - b[1] : b[1] - a[1]));

  if (measure in ANCESTRIES) {
    const all = sorted(ancestryValue(measure));
    const some = all.filter(([, v]) => v >= 0.5);
    const none = all.length - some.length;
    return {
      title,
      open: () => {
        highlight(measure);
        useAtlas.getState().setView('map');
      },
      text: lines(
        some.length > 0
          ? `${least ? 'Least' : 'Most'} ${measure} ancestry in ${at.label}: ${some.slice(0, 8).map(([p, v]) => `${p.name} ${pct(v)}`).join(', ')}.`
          : `No group in ${at.label} has any ${measure} ancestry.`,
        none > 0 && some.length > 0 && `${none} of them have none at all.`,
        measure === 'Basal Eurasian' && 'Nobody has ever found a Basal Eurasian genome: these shares are inferred from farming ancestries.',
      ),
    };
  }
  if (measure in TRAITS) {
    const key = TRAITS[measure];
    const entry = (p: Population) => traitsOf(p.id)?.entries.find((t) => t.meta.key === key);
    const all = sorted((p) => entry(p)?.pct ?? null);
    const { name, effect, pressure } = TRAIT_META[key];
    if (!all.length) throw new Missing(`No group in ${at.label} has a published figure for ${name}.`);
    return {
      title,
      text: lines(
        `${name}: ${effect} ${pressure}`,
        `${least ? 'Lowest' : 'Highest'} in ${at.label}: ${all.slice(0, 8).map(([p, v]) => `${p.name} ${v}%${entry(p)?.regional ? ' (regional figure)' : ''}`).join(', ')}.`,
        `Groups with a published figure: ${all.length}. The others could be higher or lower.`,
      ),
    };
  }
  const all = sorted((p) => p.drift).slice(0, 8);
  return {
    title,
    text: lines(
      `${least ? 'Least' : 'Most'} isolated in ${at.label}, from how far each has drifted by chance: ${all
        .map(([p]) => `${p.name} (${bottleneckOf(p.drift, drifts).label.toLowerCase()})`)
        .join(', ')}.`,
      'Isolation comes from few founders, long separation, or marrying within the group.',
    ),
  };
}

function mixture(name: string, sources: string): Looked {
  const m = group(name);
  const target = m.entity;
  const best = /^best$/i.test(sources.trim());
  const picked = best ? [] : sources.split(',').map((s) => group(s.trim()).entity).filter((e) => e.id !== target.id);
  if (!best && new Set(picked.map((e) => e.id)).size < 2) throw new Missing('A mixture needs at least two different sources.');
  const fits = best ? searchModels(target, ANCIENT_POPULATIONS, 3, 2) : [fitAdmixture(target, picked)];
  if (!fits.length) throw new Missing(`No three ancient groups give a usable mixture for ${target.name}.`);
  const say = (f: (typeof fits)[number]) =>
    `${f.terms.map((t) => `${pct(t.weight * 100)} ${t.name}`).join(' + ')} (${f.verdict} fit, distance ${f.distance.toFixed(3)})`;
  return {
    title: `Modelled ${target.name} as a mixture`,
    open: target.kind === 'cluster' ? undefined : () => useAtlas.getState().openLab(target.id),
    text: lines(
      caveat(name, m),
      `${best ? `Best three-way mix of ancient groups for ${target.name}` : `${target.name} as a mix of those groups`}: ${say(fits[0])}.`,
      fits[1] && `Next best: ${say(fits[1])}.`,
      'A distance under 0.02 is excellent, under 0.05 good, under 0.1 poor, above that the model fails.',
      'This is an exploratory fit with no statistical test. Formal qpAdm in Research mode outranks it.',
    ),
  };
}

function child(father: string, mother: string): Looked {
  const [mf, mm] = [group(father), group(mother)];
  const parent = (e: GraphEntity) => ({ id: e.id, name: e.name, mix: e.mix, coords: coordsForMix(e.mix) });
  const kid = makeOffspring(parent(mf.entity), parent(mm.entity));
  const near = nearestTo(kid.coords, MODERN_POPULATIONS, modelCoords, 5);
  const [y, mt] = [haplogroupsOf(mf.entity.id), haplogroupsOf(mm.entity.id)];
  return {
    title: `Worked out a child of ${mf.entity.name} and ${mm.entity.name}`,
    text: lines(
      caveat(father, mf),
      caveat(mother, mm),
      `Expected ancestry of a child, father ${mf.entity.name}, mother ${mm.entity.name}: ${mixText(kid.mix)}.`,
      `Real groups nearest to that mix: ${near.map((n) => n.pop.name).join(', ')}.`,
      y && `A son gets his father's Y-DNA; common lines there: ${haploText(y.y.slice(0, 3))}.`,
      mt && `Every child gets the mother's mtDNA; common lines there: ${haploText(mt.mt.slice(0, 3))}.`,
      'This is the expected average. A real child varies around it by a few percent.',
    ),
  };
}

/** Y lines the dataset names by marker alone, all branches of E1b1b. */
const E1B1B = new Set(['E-V13', 'E-M78', 'E-M81', 'E-M123', 'E-V32']);

function haplogroup(code: string): Looked {
  const isWithin = (name: string, q: string) =>
    name.toUpperCase().startsWith(q) && !(/\d$/.test(q) && /\d/.test(name[q.length] ?? '')) ||
    (E1B1B.has(name) && ['E1', 'E1B', 'E1B1', 'E1B1B'].includes(q));
  const search = (q: string) =>
    (['y', 'mt'] as const).map((side) =>
      POPULATIONS.flatMap((p) => {
        const h = haplogroupsOf(p.id);
        return (h?.[side] ?? [])
          .filter((x) => isWithin(x.name, q) && x.percent !== undefined)
          .map((x) => ({ p, name: x.name, percent: x.percent!, regional: h!.confidence === 'regional' }));
      }).sort((a, b) => b.percent - a.percent),
    );
  const asked = code.replace(/^haplogroup\s+/i, '').trim();
  // Trimming works for R1b1a (a branch of R1b) but not for HV, which is the parent of H.
  if (!/^[A-Z](\d|-|$)/i.test(asked)) throw new Missing(`The atlas has no figures for haplogroup "${asked}".`);
  // R1b-U106 is not listed, so fall back to the branch it sits on: R1b, then R1.
  let q = asked.toUpperCase();
  while (q && !search(q).some((s) => s.length)) q = q.includes('-') ? q.slice(0, q.lastIndexOf('-')) : q.slice(0, -1);
  if (!q) throw new Missing(`The atlas has no figures for haplogroup "${asked}".`);
  const [y, mt] = search(q);
  const written = [...y, ...mt].map((x) => x.name).find((n) => n.toUpperCase().startsWith(q))?.slice(0, q.length) ?? asked;
  const say = (list: typeof y) =>
    `${list.slice(0, 8).map((x) => `${x.p.name} ${x.percent}% (${x.name}${x.regional ? ', regional figure' : ''})`).join(', ')}. ` +
    `Groups where it is a main line: ${new Set(list.map((x) => x.p.id)).size}.`;
  return {
    title: `Looked up haplogroup ${written}`,
    text: lines(
      q !== asked.toUpperCase() && `The atlas has no figures for ${asked} itself. This is the wider branch ${written}.`,
      y.length > 0 && `${written} as Y-DNA (father's line), highest in: ${say(y)}`,
      mt.length > 0 && `${written} as mtDNA (mother's line), highest in: ${say(mt)}`,
      y.length > 0 && mt.length > 0 && 'These are two unrelated haplogroups that happen to share a name.',
      'Only the commonest lines of each group are listed, so a group missing here can still carry it.',
    ),
  };
}

function list(where: string): Looked {
  const at = place(where);
  if (!at.known || at.pops === MODERN_POPULATIONS)
    return {
      title: 'Listed the regions',
      text: `The atlas has ${DATASET_STATS.modern} modern and ${DATASET_STATS.ancient} ancient groups in ${DATASET_STATS.regions} regions: ${MACRO_REGIONS.join(', ')}. Ask for one region to get its groups.`,
    };
  return {
    title: `Listed ${at.label}`,
    open: () => only(where),
    text: `${at.label}: ${at.pops.map((p) => p.name).join(', ')}.`,
  };
}

function myDna(): Looked {
  const s = useAtlas.getState();
  const sample = s.userSamples.find((u) => u.id === s.activeUserId) ?? s.userSamples[0];
  if (!sample)
    throw new Missing(
      'The visitor has not added any DNA yet. "Plot my DNA" (top right) takes ancestry percentages from any calculator, or Global25 coordinates. Nothing is uploaded.',
    );
  const near = nearestTo(sample.coords, POPULATIONS, modelCoords, 245);
  const say = (kind: Population['kind'], n: number) =>
    near.filter((x) => x.pop.kind === kind).slice(0, n).map((x) => `${x.pop.name} ${x.distance.toFixed(3)}`).join(', ');
  return {
    title: `Read your sample "${sample.name}"`,
    open: () => useAtlas.getState().select(sample.id),
    text: lines(
      sample.parents && `"${sample.name}" is a simulated child of ${sample.parents.map(nameOf).join(' and ')}.`,
      `Sample "${sample.name}". Modern groups nearest to it: ${say('modern', 6)}. Nearest ancient groups: ${say('ancient', 3)}.`,
      `The nearest match is ${verdictFor(near[0].distance)}. Under 0.02 is close, under 0.05 reasonable, under 0.1 loose. These distances are on a different scale from the FST distance between two groups.`,
      'The nearest group is a similarity, not proof of where someone\'s ancestors lived. Not a medical or legal test.',
    ),
  };
}

const tour = (id: string) => TOURS.find((t) => t.id === id)!.steps.map((s) => `${s.title}: ${s.body}`).join('\n');

/** Plain-language answers about methods, the app and the big migrations, so the model need not recall them. */
export const TOPICS: Record<string, string> = {
  distance: `Genetic distance (FST) starts at 0, the same gene pool, and grows as groups differ. Under 0.005 is nearly identical, under 0.015 very close, under 0.035 close, under 0.07 moderate, under 0.12 distant, above that very distant. ${YARDSTICK} GeneXpert calculates it from each group's ancestry and isolation; it is not measured from DNA, so expect about 20% error, and more for small isolated groups.`,
  ancestry: 'Every group is described as a mix of 18 deep ancestries adding up to 100%, rounded from published studies. Steppe herders lived north of the Black Sea about 5,000 years ago (the Yamnaya). Anatolian, Levant and Iranian farmers were the first farmers of the Near East. Western, Eastern and Caucasus hunter-gatherers were in Europe and the Caucasus before farming. Ancient North Eurasians lived in ice-age Siberia. Ancient South Indians were the first foragers of South Asia. The rest are Northern and Southern East Asian, Jomon, Papuan, West African, Central African forager, East African forager, San-related and Basal Eurasian, a lineage known only by inference.',
  accuracy: `Distances are modelled, not measured. They were within 7% on average of the published values used to tune them; expect about 20% elsewhere and worse for small isolated groups. ${SHARED_MIX.size} groups share an identical ancestry mix with another group, such as Yoruba with Igbo or English with Czech, so their order in a list means nothing. Every group is an average of people who differ from each other.`,
  qpAdm: 'qpAdm is the formal test of whether a group can be modelled as a mix of others. It works from real genotypes and gives error bars and a p-value, so it can reject a model. In GeneXpert it is Research mode: it needs a local server, or you run the ready-made script or Colab notebook yourself. A p-value below 0.05 or a negative weight means the model fails. It outranks everything else in the app.',
  lab: 'The Admixture Lab fits a group as a mix of 2 to 4 others, or tries every combination and ranks them by how close they come. It is exploratory: it has no statistical test and can overfit, so formal qpAdm outranks it.',
  views: 'The atlas has four views. Network: groups joined to their closest relatives; read the lines, not the gaps. PCA plot: position is genetic, so nearby dots have similar ancestry. World map: groups at their homelands and ancient genomes where they were dug up. Tree: a family tree drawn from the distances; branch length is distance, not years.',
  haplogroups: `A haplogroup follows one line of descent: Y-DNA from father to son, mtDNA from mother to child. It is a tiny part of anyone's ancestry and can disagree with the rest without either being wrong. The atlas has figures for ${HAPLOGROUP_COVERAGE} modern groups: ${HAPLOGROUP_SURVEYED} from surveys of the group itself, the rest from its wider region and labelled that way.`,
  isolation: 'Isolation, or a founder effect, means a group grew from few ancestors or married within itself for a long time. Chance then changes its gene pool, which makes it look distant from everyone. The atlas reads it from drift. The most extreme are the Suruí and Karitiana of the Amazon, then the Onge, Samaritans and Kalash.',
  traits: `The atlas has published frequencies for six well-studied traits: ${Object.values(TRAIT_META).map((t) => t.name).join(', ')}. Only ${TRAIT_COVERAGE} groups have been tested for any of them. Everyone else is left blank, because these can change sharply over short distances.`,
  offspring: 'The offspring simulator shows the expected child of two groups. Ancestry is the average of the parents. A son carries the father\'s Y-DNA, and every child the mother\'s mtDNA. Its second mode starts from four grandparents.',
  'my DNA': '"Plot my DNA" (top right) places your own result on the atlas. Paste ancestry percentages from any admixture calculator, or Global25 coordinates with some source rows. It lists the closest groups and an exploratory mixture. Everything stays in the page: nothing is uploaded. It cannot read a raw DNA file; for that, Research mode has a Colab notebook.',
  data: `GeneXpert holds ${DATASET_STATS.modern} modern and ${DATASET_STATS.ancient} ancient groups that appear in published genetic studies such as HGDP, the 1000 Genomes Project and the Simons project. It deliberately has no figures by caste, clan, sect or religion, because published data covers too few of them and the rest would be invented. A label is a convenience, not a claim that its members are the same.`,
  'using the app': 'Click a group to open its details. Shift-click two, or press Compare, to compare them. The buttons at the top switch between network, PCA, map and tree. The left sidebar has search, filters by era and region, ancestry highlights, the Admixture Lab and the offspring simulator. The timeline steps through the eras. Top right: Research mode, guided tours, Export card (saves a picture) and Plot my DNA.',
  helper: 'This helper is a small AI model that runs inside the visitor\'s own browser. After one download, questions and answers never leave the computer. The figures come from the atlas; the model only chooses what to look up and explains it, and it can still word things wrongly. Open the "looked up" labels to check it.',
  'history of the steppe': tour('steppe'),
  'history of South Asia': tour('southasia'),
  'history of the Levant': tour('levant'),
  'history out of Africa': tour('deep'),
};

function explain(topic: string): Looked {
  const s = useAtlas.getState();
  const open = { qpAdm: s.openResearch, lab: () => s.openLab(), offspring: s.openOffspring, 'my DNA': s.openDna }[topic];
  return { title: `Read about ${topic}`, text: TOPICS[topic], open: topic.startsWith('history') ? s.openTour : open };
}

// -------------------------------------------------------------- app controls

const VIEWS: Record<string, ViewMode> = { network: 'network', PCA: 'pca', map: 'map', tree: 'tree' };

function show(a: string, b?: string) {
  const s = useAtlas.getState();
  // While the app waits for a second group to compare, a plain select would finish that comparison.
  if (s.pickingSecond) s.cancelPick();
  if (b) s.compare(a, b);
  else s.select(a);
}

function highlight(ancestry: string) {
  useAtlas.setState({ activeLayers: new Set([ANCESTRIES[ancestry][0]]) });
}

/** Limit the atlas to the regions a place is in, to the ancient genomes, or back to everything. */
function only(where: string): string {
  const { pops } = place(where);
  const ancient = pops === ANCIENT_POPULATIONS;
  const everywhere = ancient || pops === MODERN_POPULATIONS;
  const regions = new Set(everywhere ? MACRO_REGIONS : pops.map((p) => p.macroRegion));
  useAtlas.setState({ regions, eras: new Set(ancient ? ERA_ORDER.filter((e) => e !== 'Modern') : ERA_ORDER) });
  return ancient ? 'Showing only the ancient groups' : everywhere ? 'Showing every group' : `Showing only ${[...regions].join(' and ')}`;
}

const did = (title: string, open: () => void): Looked => {
  open();
  return { title, text: `${title}.`, open };
};

const PANELS: Record<string, () => void> = {
  lab: () => useAtlas.getState().openLab(),
  offspring: () => useAtlas.getState().openOffspring(),
  'my DNA': () => useAtlas.getState().openDna(),
  tours: () => useAtlas.getState().openTour(),
  qpAdm: () => useAtlas.getState().openResearch(),
};

// ----------------------------------------------------------------- commands

export interface Command {
  /** What each argument may be. Fixed lists are enforced by the grammar, so a typo cannot reach `run`. */
  args: Array<'name' | 'name?' | 'names' | 'code' | 'place' | readonly string[]>;
  /** An example line and what it is for: this is all the model is told about the command. */
  example: string;
  help: string;
  /** Changes what is on screen instead of looking something up. */
  app?: true;
  run: (...args: string[]) => Looked;
}

const words = (o: object) => Object.keys(o);

export const COMMANDS: Record<string, Command> = {
  profile: {
    args: ['name'], example: 'Kalash', run: profile,
    help: 'one group or region: ancestry, closest groups, history, haplogroups, traits',
  },
  compare: { args: ['name', 'name'], example: 'Finnish; Greek', run: compare, help: 'how related two groups are, and how they differ' },
  closest: { args: ['name', 'place'], example: 'Punjabi; world', run: closest, help: 'the groups nearest to one group' },
  rank: {
    args: [[...words(ANCESTRIES), ...words(TRAITS), 'isolation'], ['most', 'least'], 'place'],
    example: 'steppe; most; Europe', run: rank,
    help: 'who has the most or least of one ancestry, one trait, or isolation. Not for haplogroups',
  },
  model: {
    args: ['name', 'names'], example: 'Punjabi; best', run: mixture,
    help: 'break a group down into a mixture of ancient groups: "best" to search, or your own list like "Yamnaya, Natufians"',
  },
  child: { args: ['name', 'name'], example: 'English; Northern Han', run: child, help: 'the expected child of a father and a mother' },
  haplogroup: { args: ['code'], example: 'R1b', run: haplogroup, help: 'where a Y-DNA or mtDNA haplogroup is common, and how common. Any code: R1b, J2, N1a, H, E-M81, L2a' },
  list: { args: ['place'], example: 'Levant', run: list, help: 'the groups in a region, or "ancient"' },
  mydna: { args: [], example: '', run: myDna, help: "the visitor's own DNA sample and its closest groups" },
  explain: { args: [words(TOPICS)], example: 'distance', run: explain, help: 'what a term, method or part of the app means, and the history topics' },
  show: {
    app: true, args: ['name', 'name?'], example: 'Kalash', help: 'open a group in the app, or two side by side: "Finnish; Greek"',
    run: (...names) => {
      const [a, b] = names.map((n) => group(n).entity);
      return b && b.id !== a.id
        ? did(`Put ${a.name} and ${b.name} side by side`, () => show(a.id, b.id))
        : did(`Opened ${a.name}`, () => show(a.id));
    },
  },
  view: { app: true, args: [words(VIEWS)], example: 'map', help: 'switch the view', run: (v) => did(`Switched to the ${v} view`, () => useAtlas.getState().setView(VIEWS[v])) },
  highlight: { app: true, args: [words(ANCESTRIES)], example: 'steppe', help: 'colour every group by one ancestry', run: (a) => did(`Highlighted ${a} ancestry`, () => highlight(a)) },
  filter: {
    app: true, args: ['place'], example: 'South Asia', help: 'show only one region, only "ancient", or "world" for all',
    run: (where) => {
      if (!place(where).known) throw new Missing(`The atlas has no region called "${where}". Its regions are ${MACRO_REGIONS.join(', ')}.`);
      return did(only(where), () => only(where));
    },
  },
  open: { app: true, args: [words(PANELS)], example: 'lab', help: 'open a tool: Admixture Lab, offspring simulator, Plot my DNA, guided tours, qpAdm Research mode', run: (p) => did(`Opened ${p}`, PANELS[p]) },
  reset: { app: true, args: [], example: '', help: 'clear every filter, highlight and selection', run: () => did('Reset the view', () => useAtlas.getState().reset()) },
};

export function runCommand(name: string, args: string[]): Looked {
  try {
    return COMMANDS[name].run(...args);
  } catch (e) {
    if (!(e instanceof Missing)) throw e;
    return { title: `Looked for ${args.join(', ') || name}`, text: e.message };
  }
}

/** What the visitor is looking at, so "this group" and "compare it with" make sense to the model. */
export function onScreen(): string {
  const s = useAtlas.getState();
  const sample = s.userSamples.find((u) => u.id === s.selectedId);
  const view = Object.keys(VIEWS).find((k) => VIEWS[k] === s.view);
  const focus =
    s.comparisonA && s.comparisonB ? `comparing ${nameOf(s.comparisonA)} with ${nameOf(s.comparisonB)}`
    : sample ? `the visitor's own sample "${sample.name}" is selected`
    : s.selectedId ? `${nameOf(s.selectedId)} is selected`
    : 'nothing selected';
  return `${view} view, ${focus}${s.userSamples.length && !sample ? ', the visitor has added their own DNA' : ''}`;
}

