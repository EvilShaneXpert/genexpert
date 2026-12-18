import type { Component, ComponentMeta } from '../types/genetics.ts';

/** Display metadata for each ancestry component. */
export const COMPONENT_META: Record<Component, ComponentMeta> = {
  KHO: { key: 'KHO', label: 'San-related', lineage: 'African', color: '#92400e',
    blurb: 'The deepest lineage among living humans, split >200 kya.' },
  CAF: { key: 'CAF', label: 'Central African forager', lineage: 'African', color: '#b45309',
    blurb: 'Rainforest forager lineage (Mbuti, Biaka), split >120 kya.' },
  WAF: { key: 'WAF', label: 'West African', lineage: 'African', color: '#f59e0b',
    blurb: 'Niger-Congo lineage; spread widely with the Bantu expansion.' },
  EAF: { key: 'EAF', label: 'East African (Mota-like)', lineage: 'African', color: '#fcd34d',
    blurb: 'Pre-back-migration East African forager ancestry.' },
  BEU: { key: 'BEU', label: 'Basal Eurasian', lineage: 'Near Eastern', color: '#7f1d1d',
    blurb: 'Ghost lineage that split before other non-Africans; no genome known.' },
  ANF: { key: 'ANF', label: 'Anatolian Neolithic (ANF)', lineage: 'Near Eastern', color: '#f97316',
    blurb: 'First farmers of Anatolia; the main ancestry of Neolithic Europe.' },
  NAT: { key: 'NAT', label: 'Natufian / Levant_N', lineage: 'Near Eastern', color: '#fb7185',
    blurb: 'Levantine foragers and the first farmers who followed them.' },
  IRN: { key: 'IRN', label: 'Iran Neolithic (Iran_N)', lineage: 'Near Eastern', color: '#dc2626',
    blurb: 'Zagros herders; a source for South Asia and the Caucasus.' },
  CHG: { key: 'CHG', label: 'Caucasus HG (CHG)', lineage: 'Near Eastern', color: '#fdba74',
    blurb: 'Caucasus foragers; the southern half of steppe ancestry.' },
  WHG: { key: 'WHG', label: 'Western HG (WHG)', lineage: 'European forager & steppe', color: '#22c55e',
    blurb: 'Post-glacial foragers of western and central Europe.' },
  EHG: { key: 'EHG', label: 'Eastern HG (EHG)', lineage: 'European forager & steppe', color: '#86efac',
    blurb: 'Foragers of the Russian forest zone; a WHG-ANE cline.' },
  STP: { key: 'STP', label: 'Steppe_EMBA', lineage: 'European forager & steppe', color: '#14b8a6',
    blurb: 'Yamnaya-like ancestry: roughly half EHG, half CHG.' },
  ANE: { key: 'ANE', label: 'Ancient North Eurasian', lineage: 'North Eurasian', color: '#eab308',
    blurb: 'Mal’ta-related Siberian lineage; reached Europe and the Americas.' },
  AASI: { key: 'AASI', label: 'AASI', lineage: 'South Asian', color: '#a855f7',
    blurb: 'South Asia’s first foragers; distantly related to Andamanese.' },
  NEA: { key: 'NEA', label: 'Northern East Asian', lineage: 'East Eurasian', color: '#0ea5e9',
    blurb: 'Yellow River / Amur basin lineage; also the base of First Peoples.' },
  SEA: { key: 'SEA', label: 'Southern East Asian', lineage: 'East Eurasian', color: '#7dd3fc',
    blurb: 'Yangtze and coastal lineage; the source of Austronesian expansion.' },
  JOM: { key: 'JOM', label: 'Jōmon', lineage: 'East Eurasian', color: '#c4b5fd',
    blurb: 'Deep East Asian forager lineage of the Japanese archipelago.' },
  PAP: { key: 'PAP', label: 'Australasian', lineage: 'Australasian', color: '#ec4899',
    blurb: 'Sahul lineage, isolated ~50 kya; carries the most Denisovan DNA.' },
};

export const LINEAGE_COLORS: Record<string, string> = {
  African: '#f59e0b',
  'Near Eastern': '#f97316',
  'European forager & steppe': '#2dd4bf',
  'North Eurasian': '#eab308',
  'South Asian': '#a855f7',
  'East Eurasian': '#38bdf8',
  Australasian: '#ec4899',
};

/** Highlight layers offered in the filter bar. */
export const ANCESTRY_LAYERS: Array<{ name: string; weights: Partial<Record<Component, number>> }> = [
  { name: 'Steppe_EMBA', weights: { STP: 1 } },
  { name: 'Iran_N', weights: { IRN: 1 } },
  { name: 'CHG', weights: { CHG: 1 } },
  { name: 'ANF', weights: { ANF: 1 } },
  { name: 'Levant_N', weights: { NAT: 1 } },
  { name: 'WHG', weights: { WHG: 1 } },
  { name: 'EHG', weights: { EHG: 1 } },
  { name: 'ANE', weights: { ANE: 1 } },
  { name: 'AASI', weights: { AASI: 1 } },
  { name: 'East_Eurasian', weights: { NEA: 1, SEA: 1, JOM: 1 } },
  // Basal Eurasian is not directly observed: this is its estimated share
  // inside each Near Eastern farming lineage.
  { name: 'Basal_Eurasian', weights: { BEU: 1, ANF: 0.25, IRN: 0.45, NAT: 0.4, CHG: 0.3, STP: 0.15 } },
  { name: 'Sub-Saharan', weights: { KHO: 1, CAF: 1, WAF: 1, EAF: 1 } },
  { name: 'Australasian', weights: { PAP: 1 } },
];
