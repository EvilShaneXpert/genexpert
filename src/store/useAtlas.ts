/** Application state: filters, selection, comparison, expansion, imports. */
import { create } from 'zustand';
import {
  BY_ID,
  ENTITIES,
  KNN_GRAPH,
  MACRO_REGIONS,
  POPULATIONS,
  TIER1_CLUSTERS,
  TIER1_OF,
  TIER2_CLUSTERS,
  TIER2_OF,
  fst,
  nameOf,
} from '../data/index.ts';
import { shortestPath } from '../utils/geneticsMath.ts';
import type { CoordSample } from '../utils/coords.ts';
import type {
  Era,
  GraphEntity,
  MacroRegion,
  Population,
  ShortestPath,
} from '../types/genetics.ts';

export type DetailTier = 1 | 2 | 3;
export type ViewMode = 'network' | 'pca' | 'map' | 'tree';

/** A coordinate set the user pasted in, plotted alongside the built-in ones. */
export interface UserSample extends CoordSample {
  /**
   * For a simulated child, the two populations it was bred from, so the views
   * can draw it joined to them. Absent for samples the user pasted in.
   */
  parents?: [string, string];
  /** True when the numbers are real G25, false when they are model coordinates. */
  isG25: boolean;
}

export interface AtlasState {
  /** Which detail level the graph is showing (driven by zoom, or forced). */
  tier: DetailTier;
  /** Clusters the user opened by hand, overriding the zoom tier. */
  expanded: Set<string>;
  collapsed: Set<string>;

  selectedId: string | null;
  hoverId: string | null;
  comparisonA: string | null;
  comparisonB: string | null;
  pickingSecond: boolean;
  path: ShortestPath | null;

  maxFst: number;
  showFstEdges: boolean;
  showAdmixtureEdges: boolean;
  activeLayers: Set<string>;
  eras: Set<Era>;
  regions: Set<MacroRegion>;
  search: string;

  labOpen: boolean;
  labTargetId: string | null;
  sidebarOpen: boolean;

  view: ViewMode;
  /** Which two axes the scatter plot draws. */
  pcaX: number;
  pcaY: number;
  dnaOpen: boolean;
  offspringOpen: boolean;
  tourOpen: boolean;
  researchOpen: boolean;
  askOpen: boolean;
  /** The user's own pasted coordinates, if any. Never leaves the page. */
  userSamples: UserSample[];
  activeUserId: string | null;

  /** Imported G25-style coordinates, keyed by label. */
  importedNote: string | null;

  setTier: (t: DetailTier) => void;
  toggleExpand: (id: string) => void;
  /** Bumped when the visible set changes wholesale, so the canvas refits. */
  fitNonce: number;
  expandAll: () => void;
  collapseAll: () => void;
  select: (id: string | null) => void;
  hover: (id: string | null) => void;
  compare: (a: string, b: string) => void;
  startPick: (a: string) => void;
  cancelPick: () => void;
  clearComparison: () => void;
  swapComparison: () => void;
  setMaxFst: (v: number) => void;
  toggleEdge: (kind: 'fst' | 'admixture') => void;
  toggleLayer: (name: string) => void;
  toggleEra: (e: Era) => void;
  setEras: (e: Era[]) => void;
  toggleRegion: (r: MacroRegion) => void;
  setSearch: (s: string) => void;
  openLab: (targetId?: string) => void;
  closeLab: () => void;
  setLabTarget: (id: string) => void;
  toggleSidebar: () => void;
  setImportedNote: (s: string | null) => void;
  setView: (v: ViewMode) => void;
  setPcaAxes: (x: number, y: number) => void;
  openDna: () => void;
  openResearch: () => void;
  closeResearch: () => void;
  openTour: () => void;
  closeTour: () => void;
  openAsk: () => void;
  closeAsk: () => void;
  openOffspring: () => void;
  closeOffspring: () => void;
  closeDna: () => void;
  addUserSamples: (samples: UserSample[]) => void;
  removeUserSample: (id: string) => void;
  clearUserSamples: () => void;
  reset: () => void;
}

export const ERA_ORDER: Era[] = ['Paleolithic', 'Neolithic', 'Bronze Age', 'Iron Age', 'Modern'];

const ALL_CLUSTER_IDS = [...TIER1_CLUSTERS, ...TIER2_CLUSTERS].map((c) => c.id);

export const useAtlas = create<AtlasState>((set, get) => ({
  fitNonce: 0,
  tier: 1,
  expanded: new Set(),
  collapsed: new Set(),
  selectedId: null,
  hoverId: null,
  comparisonA: null,
  comparisonB: null,
  pickingSecond: false,
  path: null,
  maxFst: 0.04,
  showFstEdges: true,
  showAdmixtureEdges: true,
  activeLayers: new Set(),
  eras: new Set(ERA_ORDER),
  regions: new Set(MACRO_REGIONS),
  search: '',
  labOpen: false,
  labTargetId: null,
  sidebarOpen: true,
  importedNote: null,
  view: 'network',
  pcaX: 0,
  pcaY: 1,
  dnaOpen: false,
  offspringOpen: false,
  tourOpen: false,
  researchOpen: false,
  askOpen: false,
  userSamples: [],
  activeUserId: null,

  // A real zoom across a threshold hands control back to semantic zoom, dropping
  // the pins that Expand all / Collapse left behind.
  setTier: (t) =>
    set((s) =>
      s.tier === t ? s : { tier: t, expanded: new Set<string>(), collapsed: new Set<string>() },
    ),

  toggleExpand: (id) =>
    set((s) => {
      const expanded = new Set(s.expanded);
      const collapsed = new Set(s.collapsed);
      if (expanded.has(id)) {
        expanded.delete(id);
        collapsed.add(id);
      } else {
        expanded.add(id);
        collapsed.delete(id);
      }
      return { expanded, collapsed };
    }),

  // Expand/collapse all pin every cluster explicitly rather than leaning on the
  // tier, because fitting the view afterwards changes the zoom, and zoom drives
  // the tier — so a tier-only switch would be undone the moment it was applied.
  expandAll: () =>
    set((st) => ({
      tier: 3,
      expanded: new Set(ALL_CLUSTER_IDS),
      collapsed: new Set(),
      fitNonce: st.fitNonce + 1,
    })),
  collapseAll: () =>
    set((st) => ({
      tier: 1,
      expanded: new Set(),
      collapsed: new Set(ALL_CLUSTER_IDS),
      selectedId: null,
      fitNonce: st.fitNonce + 1,
    })),

  select: (id) => {
    const s = get();
    if (id && s.pickingSecond && s.comparisonA && id !== s.comparisonA) {
      const e = BY_ID.get(id);
      if (e && e.kind !== 'cluster') return s.compare(s.comparisonA, id);
    }
    // Opening a population also opens the clusters that hold it.
    const expanded = new Set(s.expanded);
    const collapsed = new Set(s.collapsed);
    if (id) {
      const t1 = TIER1_OF.get(id);
      const t2 = TIER2_OF.get(id);
      if (t1) { expanded.add(t1.id); collapsed.delete(t1.id); }
      if (t2) { expanded.add(t2.id); collapsed.delete(t2.id); }
    }
    set({
      selectedId: id,
      expanded,
      collapsed,
      comparisonA: null,
      comparisonB: null,
      pickingSecond: false,
      path: null,
    });
  },

  hover: (id) => set((s) => (s.hoverId === id ? s : { hoverId: id })),

  compare: (a, b) => {
    const pa = BY_ID.get(a);
    const pb = BY_ID.get(b);
    if (!pa || !pb || a === b) return;
    const path =
      pa.kind !== 'cluster' && pb.kind !== 'cluster'
        ? shortestPath(KNN_GRAPH, a, b, nameOf, fst(pa, pb))
        : null;
    const expanded = new Set(get().expanded);
    const collapsed = new Set(get().collapsed);
    for (const id of [a, b, ...(path?.nodes.map((n) => n.id) ?? [])]) {
      const t1 = TIER1_OF.get(id);
      const t2 = TIER2_OF.get(id);
      if (t1) { expanded.add(t1.id); collapsed.delete(t1.id); }
      if (t2) { expanded.add(t2.id); collapsed.delete(t2.id); }
    }
    set({
      comparisonA: a,
      comparisonB: b,
      path,
      selectedId: null,
      pickingSecond: false,
      expanded,
      collapsed,
    });
  },

  startPick: (a) => set({ comparisonA: a, comparisonB: null, pickingSecond: true, path: null }),
  cancelPick: () => set({ pickingSecond: false, comparisonA: null }),
  clearComparison: () =>
    set({ comparisonA: null, comparisonB: null, path: null, pickingSecond: false }),
  swapComparison: () => {
    const { comparisonA, comparisonB, compare } = get();
    if (comparisonA && comparisonB) compare(comparisonB, comparisonA);
  },

  setMaxFst: (v) => set({ maxFst: v }),
  toggleEdge: (kind) =>
    set((s) =>
      kind === 'fst' ? { showFstEdges: !s.showFstEdges } : { showAdmixtureEdges: !s.showAdmixtureEdges },
    ),
  toggleLayer: (name) =>
    set((s) => {
      const activeLayers = new Set(s.activeLayers);
      activeLayers.has(name) ? activeLayers.delete(name) : activeLayers.add(name);
      return { activeLayers };
    }),
  setEras: (e) => set({ eras: new Set(e) }),
  toggleEra: (e) =>
    set((s) => {
      const eras = new Set(s.eras);
      eras.has(e) ? eras.delete(e) : eras.add(e);
      return { eras };
    }),
  toggleRegion: (r) =>
    set((s) => {
      const regions = new Set(s.regions);
      regions.has(r) ? regions.delete(r) : regions.add(r);
      return { regions };
    }),
  setSearch: (search) => set({ search }),
  openLab: (targetId) =>
    set((s) => ({ labOpen: true, labTargetId: targetId ?? s.labTargetId ?? s.selectedId ?? 'mod_TELUG' })),
  closeLab: () => set({ labOpen: false }),
  setLabTarget: (labTargetId) => set({ labTargetId }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setImportedNote: (importedNote) => set({ importedNote }),
  setView: (view) => set({ view }),
  setPcaAxes: (pcaX, pcaY) => set({ pcaX, pcaY }),
  openResearch: () => set({ researchOpen: true }),
  closeResearch: () => set({ researchOpen: false }),
  openTour: () => set({ tourOpen: true }),
  closeTour: () => set({ tourOpen: false }),
  openAsk: () => set({ askOpen: true }),
  closeAsk: () => set({ askOpen: false }),
  openOffspring: () => set({ offspringOpen: true }),
  closeOffspring: () => set({ offspringOpen: false }),
  openDna: () => set({ dnaOpen: true }),
  closeDna: () => set({ dnaOpen: false }),
  addUserSamples: (samples) =>
    set((s) => {
      // Re-pasting a label replaces that sample rather than stacking duplicates.
      const incoming = new Set(samples.map((x) => x.id));
      const kept = s.userSamples.filter((x) => !incoming.has(x.id));
      return {
        userSamples: [...kept, ...samples],
        activeUserId: samples[0]?.id ?? s.activeUserId,
        selectedId: samples[0]?.id ?? s.selectedId,
      };
    }),
  removeUserSample: (id) =>
    set((s) => {
      const userSamples = s.userSamples.filter((x) => x.id !== id);
      return {
        userSamples,
        activeUserId: s.activeUserId === id ? (userSamples[0]?.id ?? null) : s.activeUserId,
        selectedId: s.selectedId === id ? null : s.selectedId,
      };
    }),
  clearUserSamples: () =>
    set((s) => ({
      userSamples: [],
      activeUserId: null,
      selectedId: s.userSamples.some((x) => x.id === s.selectedId) ? null : s.selectedId,
    })),
  reset: () =>
    set({
      eras: new Set(ERA_ORDER),
      regions: new Set(MACRO_REGIONS),
      activeLayers: new Set(),
      maxFst: 0.04,
      showFstEdges: true,
      showAdmixtureEdges: true,
      search: '',
      selectedId: null,
      comparisonA: null,
      comparisonB: null,
      path: null,
    }),
}));

// ------------------------------------------------------------- derived views

/** Is a cluster open at the current tier, after manual overrides? */
export function isOpen(state: AtlasState, cluster: { id: string; tier: 1 | 2 }): boolean {
  if (state.expanded.has(cluster.id)) return true;
  if (state.collapsed.has(cluster.id)) return false;
  return cluster.tier === 1 ? state.tier >= 2 : state.tier >= 3;
}

/** The entities the graph should draw right now. */
export function visibleEntities(state: AtlasState): GraphEntity[] {
  const out: GraphEntity[] = [];
  const passes = (e: GraphEntity) =>
    state.regions.has(e.macroRegion) && (e.kind === 'cluster' || state.eras.has(e.era));

  for (const a of POPULATIONS) if (a.kind === 'ancient' && passes(a)) out.push(a);
  if (!state.eras.has('Modern')) return out;

  for (const t1 of TIER1_CLUSTERS) {
    if (!state.regions.has(t1.macroRegion)) continue;
    if (!isOpen(state, t1)) {
      out.push(t1);
      continue;
    }
    for (const t2 of TIER2_CLUSTERS) {
      if (t2.parentId !== t1.id) continue;
      if (!isOpen(state, t2)) {
        out.push(t2);
        continue;
      }
      for (const id of t2.memberIds) {
        const p = BY_ID.get(id);
        if (p) out.push(p);
      }
    }
  }
  return out;
}

/**
 * Every population the filters allow, with no tier collapsing.
 *
 * The detail tier exists so the network stays readable while zoomed out, by
 * standing a cluster in for its members. The PCA plot and the map have no such
 * problem -- a point's position there is its own data, and a cluster has no
 * position of its own -- so they use this instead and show everyone at once.
 */
export function visiblePopulations(state: AtlasState): Population[] {
  const out: Population[] = [];
  for (const p of POPULATIONS) {
    if (!state.regions.has(p.macroRegion)) continue;
    if (!state.eras.has(p.era)) continue;
    out.push(p);
  }
  return out;
}

/** The entity actually drawn for a population: itself, or the cluster holding it. */
export function representativeOf(state: AtlasState, id: string): GraphEntity | null {
  const e = BY_ID.get(id);
  if (!e) return null;
  if (e.kind !== 'modern') return e;
  const t2 = TIER2_OF.get(id);
  const t1 = TIER1_OF.get(id);
  if (t1 && !isOpen(state, t1)) return t1;
  if (t2 && !isOpen(state, t2)) return t2;
  return e;
}

export const ALL_POPULATIONS: Population[] = POPULATIONS;
export const ALL_ENTITIES: GraphEntity[] = ENTITIES;
