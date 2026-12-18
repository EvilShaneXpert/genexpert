/**
 * Static force layout, computed once at module load.
 *
 * Every population is laid out in a single simulation, so that an expanded
 * cluster never lands on top of a neighbouring one. Clusters are then placed
 * at their members' centroid and pushed apart so the collapsed view is clean.
 */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force';
import type { SimulationLinkDatum, SimulationNodeDatum } from 'd3-force';
import {
  CENTRALITY,
  POPULATIONS,
  REGION_ANCHORS,
  TIER1_CLUSTERS,
  TIER2_CLUSTERS,
  fst,
  neighbours,
} from '../data/index.ts';
import type { GraphEntity } from '../types/genetics.ts';

export interface Placed {
  x: number;
  y: number;
  r: number;
  /** Collision radius, including room for the label. */
  cr: number;
}

interface SimNode extends SimulationNodeDatum {
  id: string;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  cr: number;
  ancient: boolean;
}

interface SimLink extends SimulationLinkDatum<SimNode> {
  source: string | SimNode;
  target: string | SimNode;
  v: number;
}

const centralityValues = [...CENTRALITY.values()];
const cMin = Math.min(...centralityValues);
const cMax = Math.max(...centralityValues);

/** Node radius from genetic centrality. */
function radiusOf(id: string): number {
  const c = CENTRALITY.get(id) ?? cMin;
  const t = cMax > cMin ? (c - cMin) / (cMax - cMin) : 0;
  return 4.5 + Math.sqrt(t) * 7.5;
}

/** Approximate half-width of a label at the drawn font size. */
const labelHalfWidth = (name: string) => name.length * 3.3 + 7;

const nodes: SimNode[] = POPULATIONS.map((p, i) => {
  const [ax, ay] = REGION_ANCHORS[p.macroRegion];
  const r = radiusOf(p.id);
  return {
    id: p.id,
    // Spread the starting ring so the simulation does not begin degenerate.
    x: ax + Math.cos(i * 2.399) * 110,
    y: ay + Math.sin(i * 2.399) * 110,
    anchorX: ax,
    anchorY: ay,
    cr: Math.max(r + 4, labelHalfWidth(p.name)),
    ancient: p.kind === 'ancient',
  };
});

const linkSet = new Map<string, SimLink>();
for (const p of POPULATIONS) {
  for (const [q, v] of neighbours(p).slice(0, 3)) {
    const key = p.id < q.id ? `${p.id}|${q.id}` : `${q.id}|${p.id}`;
    if (!linkSet.has(key)) linkSet.set(key, { source: p.id, target: q.id, v });
  }
}

const sim = forceSimulation<SimNode>(nodes)
  .force(
    'link',
    forceLink<SimNode, SimLink>([...linkSet.values()])
      .id((d) => d.id)
      .distance((d) => 26 + d.v * 850)
      .strength(0.28),
  )
  .force('charge', forceManyBody<SimNode>().strength(-150))
  .force('x', forceX<SimNode>((d) => d.anchorX).strength((d) => (d.ancient ? 0.05 : 0.15)))
  .force('y', forceY<SimNode>((d) => d.anchorY).strength((d) => (d.ancient ? 0.05 : 0.15)))
  .force('collide', forceCollide<SimNode>((d) => d.cr).iterations(4))
  .stop();

for (let i = 0; i < 700; i++) sim.tick();

export const PLACEMENT = new Map<string, Placed>();
for (const n of nodes) {
  PLACEMENT.set(n.id, { x: n.x, y: n.y, r: radiusOf(n.id), cr: n.cr });
}

// --------------------------------------------------- cluster placement

function placeCluster(id: string, memberIds: string[], tier: 1 | 2) {
  const pts = memberIds.map((m) => PLACEMENT.get(m)).filter(Boolean) as Placed[];
  if (!pts.length) return;
  const x = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const y = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  const r = (tier === 1 ? 17 : 12) + Math.sqrt(memberIds.length) * (tier === 1 ? 4.2 : 3);
  PLACEMENT.set(id, { x, y, r, cr: r + labelHalfWidth('x') });
}

for (const c of TIER2_CLUSTERS) placeCluster(c.id, c.memberIds, 2);
for (const c of TIER1_CLUSTERS) placeCluster(c.id, c.memberIds, 1);

/** Push cluster bubbles off each other and off the ancient nodes. */
function relax(ids: string[], others: string[], iterations: number) {
  for (let it = 0; it < iterations; it++) {
    for (const id of ids) {
      const a = PLACEMENT.get(id)!;
      for (const oid of others) {
        if (oid === id) continue;
        const b = PLACEMENT.get(oid)!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d = Math.hypot(dx, dy) || 1;
        const min = a.r + b.cr + 14;
        if (d < min) {
          const push = (min - d) * 0.5;
          a.x += (dx / d) * push;
          a.y += (dy / d) * push;
        }
      }
    }
  }
}

const ancientIds = POPULATIONS.filter((p) => p.kind === 'ancient').map((p) => p.id);
relax(
  TIER1_CLUSTERS.map((c) => c.id),
  [...TIER1_CLUSTERS.map((c) => c.id), ...ancientIds],
  140,
);
relax(
  TIER2_CLUSTERS.map((c) => c.id),
  [...TIER2_CLUSTERS.map((c) => c.id), ...ancientIds],
  90,
);

export function placementOf(e: GraphEntity): Placed {
  return PLACEMENT.get(e.id) ?? { x: 0, y: 0, r: 6, cr: 12 };
}

/** Bounding box of a set of entities, for fit-to-screen. */
export function bounds(entities: GraphEntity[]) {
  if (!entities.length) return { x0: -500, y0: -500, x1: 500, y1: 500 };
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const e of entities) {
    const p = placementOf(e);
    x0 = Math.min(x0, p.x - p.cr);
    y0 = Math.min(y0, p.y - p.cr);
    x1 = Math.max(x1, p.x + p.cr);
    y1 = Math.max(y1, p.y + p.cr);
  }
  return { x0, y0, x1, y1 };
}

/** Above this many visible nodes, ancestry arrows are limited to the focused node. */
export const ADMIXTURE_ALL = 40;

/** Edges to draw between the currently visible entities. */
export function computeEdges(
  visible: GraphEntity[],
  opts: {
    showFst: boolean;
    showAdmixture: boolean;
    maxFst: number;
    perNode: number;
    /** With many nodes on screen, every ancestry arrow at once is unreadable, so
     *  above ADMIXTURE_ALL only the arrows touching this node are drawn. */
    focusId?: string | null;
  },
) {
  const out: Array<{ a: GraphEntity; b: GraphEntity; kind: 'fst' | 'admixture'; v: number }> = [];
  const seen = new Set<string>();
  const present = new Map(visible.map((e) => [e.id, e]));

  if (opts.showFst) {
    for (const e of visible) {
      const ranked = visible
        .filter((q) => q.id !== e.id)
        .map((q) => [q, fst(e, q)] as [GraphEntity, number])
        .sort((x, y) => x[1] - y[1]);
      let n = 0;
      for (const [q, v] of ranked) {
        if (n >= opts.perNode || v > opts.maxFst) break;
        n++;
        const key = e.id < q.id ? `f${e.id}|${q.id}` : `f${q.id}|${e.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a: e, b: q, kind: 'fst', v });
      }
    }
  }
  if (opts.showAdmixture) {
    const crowded = visible.length > ADMIXTURE_ALL;
    for (const p of POPULATIONS) {
      for (const sid of p.sources ?? []) {
        const s = present.get(sid);
        const t = present.get(p.id);
        if (!s || !t || s === t) continue;
        if (crowded && opts.focusId !== s.id && opts.focusId !== t.id) continue;
        const key = `a${s.id}>${t.id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ a: s, b: t, kind: 'admixture', v: 0 });
      }
    }
  }
  return out;
}
