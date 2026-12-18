/**
 * Adaptive allele frequencies.
 *
 * These are the clearest cases of recent selection in humans, and they are
 * genuinely well measured -- but only in the populations somebody actually
 * typed. That is a few dozen groups, not the 245 in this atlas.
 *
 * So this file holds frequencies only where a real study reports them, keyed
 * by population id, and the UI says "no published frequency" for everyone
 * else rather than filling the gap with a regional guess. Writing a plausible
 * LCT number for, say, Bavarians specifically would look exactly like data and
 * be exactly as made up as a per-caste ancestry figure; the same rule applies.
 *
 * Where a figure genuinely describes a region rather than one sampled group
 * (Duffy-null is near fixation across sub-Saharan Africa, and that is the
 * finding, not an extrapolation), it is marked `regional` and the UI labels it.
 *
 * Frequencies are of the derived/selected allele unless the note says
 * otherwise, and are rounded to the nearest whole percent: the published
 * confidence intervals are wider than that anyway.
 */

export type TraitKey = 'LCT' | 'EPAS1' | 'DUFFY' | 'HBS' | 'EDAR' | 'ALDH2';

export interface TraitMeta {
  key: TraitKey;
  name: string;
  gene: string;
  /** What carrying it does. */
  effect: string;
  /** Why it rose in frequency. */
  pressure: string;
  colour: string;
}

export const TRAIT_META: Record<TraitKey, TraitMeta> = {
  LCT: {
    key: 'LCT',
    name: 'Lactase persistence',
    gene: 'LCT / MCM6 −13910T, −14010C',
    effect: 'Keeps digesting milk sugar into adulthood.',
    pressure:
      'Rose with dairying, independently in Europe and in East African pastoralists through a different mutation — one of the strongest selection signals in our genome, and under 10,000 years old.',
    colour: '#38bdf8',
  },
  EPAS1: {
    key: 'EPAS1',
    name: 'High-altitude tolerance',
    gene: 'EPAS1 (Denisovan-derived haplotype)',
    effect: 'Blunts the thickening of blood at altitude, avoiding chronic mountain sickness.',
    pressure:
      'The Tibetan version was inherited from Denisovans and swept to high frequency on the plateau. It is the best-attested case of archaic DNA conferring a present-day advantage.',
    colour: '#a78bfa',
  },
  DUFFY: {
    key: 'DUFFY',
    name: 'Duffy-null',
    gene: 'ACKR1 / FY*O',
    effect: 'Removes the receptor Plasmodium vivax uses to enter red blood cells.',
    pressure:
      'Near fixation across sub-Saharan Africa and essentially absent elsewhere — and vivax malaria is correspondingly rare there. Carries no cost, unlike the sickle allele.',
    colour: '#f97316',
  },
  HBS: {
    key: 'HBS',
    name: 'Sickle-cell allele',
    gene: 'HBB rs334 (HbS)',
    effect: 'One copy protects against falciparum malaria; two copies cause sickle-cell disease.',
    pressure:
      'The textbook heterozygote advantage: the allele persists only where malaria is common enough to outweigh the cost to those who inherit two copies.',
    colour: '#ef4444',
  },
  EDAR: {
    key: 'EDAR',
    name: 'EDAR 370A',
    gene: 'EDAR rs3827760',
    effect: 'Thicker hair shafts, more eccrine sweat glands, shovel-shaped incisors.',
    pressure:
      'Arose in East Asia around 30,000 years ago and reached high frequency there and in the Americas. What was selected is still debated — sweating, hair, or something linked to them.',
    colour: '#22c55e',
  },
  ALDH2: {
    key: 'ALDH2',
    name: 'Alcohol flush variant',
    gene: 'ALDH2*504Lys (rs671)',
    effect: 'Acetaldehyde builds up after drinking, causing flushing and nausea.',
    pressure:
      'Confined almost entirely to East Asia. It is protective against alcohol dependence and raises oesophageal cancer risk in those who drink regardless.',
    colour: '#eab308',
  },
};

/** percent, 0–100. `regional` marks a figure that describes an area, not one sampled group. */
export interface TraitValue {
  pct: number;
  regional?: boolean;
  note?: string;
}

type TraitRow = Partial<Record<TraitKey, TraitValue>> & { refs?: string };

/**
 * Only populations with published typing. Everything absent here is absent on
 * purpose.
 *
 * Sources are named per row; the figures are representative values from those
 * studies, not meta-analytic means.
 */
const DATA: Record<string, TraitRow> = {
  // --- Europe: lactase persistence cline, high in the north-west -----------
  mod_SWEDE: { LCT: { pct: 91 }, refs: 'Enattah 2002; Itan 2010' },
  mod_DANIS: { LCT: { pct: 90 }, refs: 'Enattah 2002' },
  mod_IRISH: { LCT: { pct: 90 }, refs: 'Itan 2010' },
  mod_ENGLI: { LCT: { pct: 74 }, refs: 'Itan 2010; Bersaglieri 2004' },
  mod_GERMN: { LCT: { pct: 71 }, refs: 'Bersaglieri 2004' },
  mod_FRANC: { LCT: { pct: 55 }, refs: 'Itan 2010' },
  mod_BASQU: { LCT: { pct: 62 }, refs: 'Itan 2010' },
  mod_FINSW: { LCT: { pct: 58 }, refs: 'Enattah 2002' },
  mod_SARDI: { LCT: { pct: 15 }, refs: 'Itan 2010' },
  mod_GREEM: { LCT: { pct: 22 }, HBS: { pct: 2 }, refs: 'Itan 2010; Piel 2010' },
  mod_LOMBA: { LCT: { pct: 30 }, refs: 'Itan 2010' },
  mod_CAMPA: { LCT: { pct: 19 }, refs: 'Itan 2010' },

  // --- East Africa: an independent lactase mutation ------------------------
  mod_MAASA: {
    LCT: { pct: 48, note: 'Mostly −14010*C, a different mutation from the European one.' },
    HBS: { pct: 2 },
    DUFFY: { pct: 97, regional: true },
    refs: 'Tishkoff 2007',
  },

  // --- Sub-Saharan Africa: Duffy-null and the sickle allele ----------------
  mod_YORUB: {
    DUFFY: { pct: 100, regional: true },
    HBS: { pct: 12 },
    LCT: { pct: 1 },
    refs: 'Howes 2011; Piel 2010',
  },
  mod_IGBOO: { DUFFY: { pct: 100, regional: true }, HBS: { pct: 12 }, refs: 'Piel 2010' },
  mod_MANDI: { DUFFY: { pct: 99, regional: true }, HBS: { pct: 10 }, refs: 'Piel 2010' },
  mod_CAMBA: { DUFFY: { pct: 99, regional: true }, HBS: { pct: 9 }, refs: 'Howes 2011' },
  mod_JUHOA: {
    DUFFY: { pct: 60, note: 'Lower than in agriculturalist groups further north.' },
    HBS: { pct: 0 },
    LCT: { pct: 0 },
    refs: 'Howes 2011',
  },

  // --- Malaria belt outside Africa ----------------------------------------
  mod_NAJDI: { HBS: { pct: 7, note: 'Arab-Indian haplotype; milder disease course.' }, refs: 'Piel 2010' },

  // --- Tibet and the Andes: altitude --------------------------------------
  mod_TIBET: {
    EPAS1: { pct: 87, note: 'The Denisovan-derived haplotype.' },
    refs: 'Huerta-Sánchez 2014; Yi 2010',
  },
  mod_SHERP: { EPAS1: { pct: 90 }, refs: 'Huerta-Sánchez 2014' },
  mod_HANNO: { EPAS1: { pct: 9 }, EDAR: { pct: 93 }, ALDH2: { pct: 22 }, refs: 'Yi 2010; Kamberov 2013' },
  mod_QUECH: {
    EPAS1: { pct: 0, note: 'Andean altitude adaptation works through different genes entirely.' },
    refs: 'Bigham 2010',
  },

  // --- East Asia: EDAR and ALDH2 ------------------------------------------
  mod_JAPAN: { EDAR: { pct: 90 }, ALDH2: { pct: 24 }, LCT: { pct: 1 }, refs: 'Kamberov 2013; Luo 2009' },
  mod_KOREA: { EDAR: { pct: 94 }, ALDH2: { pct: 18 }, refs: 'Kamberov 2013; Luo 2009' },
  mod_HANSO: { EDAR: { pct: 92 }, ALDH2: { pct: 32, note: 'Highest reported frequencies are in south-east China.' }, refs: 'Luo 2009' },
  mod_THAII: { EDAR: { pct: 85 }, ALDH2: { pct: 10 }, refs: 'Kamberov 2013' },
  mod_KINHV: { EDAR: { pct: 88 }, ALDH2: { pct: 23 }, refs: 'Luo 2009' },
  mod_MONGO: { EDAR: { pct: 85 }, ALDH2: { pct: 11 }, refs: 'Kamberov 2013' },

  // --- South Asia ----------------------------------------------------------
  mod_TELUG: { HBS: { pct: 5, note: 'Much higher in some tribal groups of central India.' }, LCT: { pct: 18 }, refs: 'Piel 2010' },
  mod_PUNJA: { LCT: { pct: 42, note: 'The European −13910*T allele, at steppe-influenced frequency.' }, refs: 'Gallego Romero 2012' },
  mod_ONGEA: { DUFFY: { pct: 0 }, refs: 'Howes 2011' },

  // --- Native American -----------------------------------------------------
  mod_PIMAA: { EDAR: { pct: 100, note: 'Fixed in several Indigenous American populations.' }, refs: 'Kamberov 2013' },
};

export interface TraitEntry extends TraitValue {
  meta: TraitMeta;
}

export interface TraitProfile {
  entries: TraitEntry[];
  refs?: string;
}

/** Published traits for a population, or null where nobody has typed it. */
export function traitsOf(id: string): TraitProfile | null {
  const row = DATA[id];
  if (!row) return null;
  const entries: TraitEntry[] = [];
  for (const key of Object.keys(TRAIT_META) as TraitKey[]) {
    const v = row[key];
    if (v) entries.push({ ...v, meta: TRAIT_META[key] });
  }
  if (!entries.length) return null;
  return { entries, refs: row.refs };
}

/** How many of the atlas's populations carry any published trait data. */
export const TRAIT_COVERAGE = Object.keys(DATA).length;
