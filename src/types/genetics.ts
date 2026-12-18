/** Core domain types for GeneXpert. */

/** The ancestry components every population is expressed in. */
export const COMPONENTS = [
  'KHO', 'CAF', 'WAF', 'EAF', // Sub-Saharan African
  'BEU', 'ANF', 'NAT', 'IRN', 'CHG', // Near Eastern (BEU = Basal Eurasian)
  'WHG', 'EHG', 'STP', // European forager & steppe (STP = Steppe_EMBA)
  'ANE', // North Eurasian
  'AASI', // South Asian forager
  'NEA', 'SEA', // East Eurasian (northern / southern)
  'JOM', // Jomon
  'PAP', // Australasian, incl. Denisovan
] as const;

export type Component = (typeof COMPONENTS)[number];

/** Ancestry percentages. Values sum to 100 (validated at load). */
export type AncestryVector = Partial<Record<Component, number>>;

export type Era = 'Paleolithic' | 'Neolithic' | 'Bronze Age' | 'Iron Age' | 'Modern';

export type MacroRegion =
  | 'Europe'
  | 'West Asia & Caucasus'
  | 'North Africa'
  | 'Sub-Saharan Africa'
  | 'South Asia'
  | 'Central Asia & Siberia'
  | 'East & Southeast Asia'
  | 'Americas'
  | 'Oceania';

/** How confident the published literature is about a population's model. */
export type Confidence =
  | 'high' // multiple published qpAdm models agree
  | 'medium' // published but with wide error bars or one study
  | 'low'; // inferred from neighbours; treat as illustrative

export interface BasePopulation {
  id: string;
  name: string;
  era: Era;
  macroRegion: MacroRegion;
  /** Ancestry components; must sum to 100. */
  mix: AncestryVector;
  /** Population-specific drift (isolation / bottleneck), in FST units. */
  drift: number;
  /** Proximate ancestral sources (ids), for admixture arrows. */
  sources?: string[];
  /** Ethnographic and historical note shown in the inspector. */
  note?: string;
  /** Key publications underlying the model. */
  refs?: string[];
  confidence: Confidence;
}

export interface AncientPopulation extends BasePopulation {
  kind: 'ancient';
  /** Approximate age, e.g. "c. 24,000 BP". */
  age: string;
}

export interface ModernPopulation extends BasePopulation {
  kind: 'modern';
  era: 'Modern';
  /** Tier 2: linguistic or sub-regional cluster, e.g. "Dravidian". */
  subRegion: string;
  /** Primary language family, where meaningful. */
  language?: string;
}

export type Population = AncientPopulation | ModernPopulation;

/** Tier 1 (macro region) or Tier 2 (sub-region) aggregate node. */
export interface ClusterNode {
  id: string;
  kind: 'cluster';
  tier: 1 | 2;
  name: string;
  macroRegion: MacroRegion;
  subRegion?: string;
  /** Mean ancestry of members, summing to 100. */
  mix: AncestryVector;
  drift: number;
  memberIds: string[];
  parentId?: string;
}

export type GraphEntity = Population | ClusterNode;

/** A node as laid out and drawn on the canvas. */
export interface LayoutNode {
  id: string;
  entity: GraphEntity;
  x: number;
  y: number;
  r: number;
  /** Collision radius, including the label. */
  cr: number;
  labelWidth: number;
}

export type EdgeKind = 'fst' | 'admixture';

export interface Edge {
  id: string;
  kind: EdgeKind;
  source: string;
  target: string;
  /** FST for 'fst' edges. */
  value?: number;
}

/** One source in a fitted admixture model. */
export interface ModelTerm {
  id: string;
  name: string;
  weight: number; // 0..1
}

/** Result of an NNLS admixture fit. */
export interface AdmixtureFit {
  target: string;
  terms: ModelTerm[];
  /** Residual distance between target and fitted mixture (lower is better). */
  distance: number;
  /** Share of the target's variance explained, 0..1. */
  fitQuality: number;
  /** Residual per component, in percentage points. */
  residuals: Partial<Record<Component, number>>;
  /** Heuristic verdict, mirroring how qpAdm p-values are read in practice. */
  verdict: 'excellent' | 'good' | 'poor' | 'rejected';
}

export interface PathStep {
  id: string;
  name: string;
  /** FST from the previous step; 0 for the first. */
  step: number;
}

export interface ShortestPath {
  nodes: PathStep[];
  /** Sum of the steps. */
  total: number;
  /** Direct FST between the endpoints. */
  direct: number;
}

export interface ComponentMeta {
  key: Component;
  label: string;
  lineage: string;
  color: string;
  /** Short description shown in tooltips and the legend. */
  blurb: string;
}
