/**
 * geneticsMath â€” distances, graph traversal and admixture modelling.
 *
 * Populations are represented as vectors of ancestry component percentages.
 * FST is MODELLED from those vectors on a drift tree, not measured:
 *
 *   FST(X, Y) ~= -1/2 (w - v)^T D (w - v) + drift(X) + drift(Y)
 *
 * where w, v are component weights (summing to 1) and D is the matrix of
 * pairwise drift distances between components along the tree. The tree's
 * branch lengths are calibrated so that model values reproduce published
 * FST for well-sampled pairs (1000 Genomes, HGDP, Lazaridis 2016) to about
 * +/-20%. See geneticsMath.test.ts for the calibration set.
 */
import { COMPONENTS } from '../types/genetics.ts';
import type {
  AdmixtureFit,
  AncestryVector,
  Component,
  ModelTerm,
  ShortestPath,
} from '../types/genetics.ts';

// ---------------------------------------------------------------- drift tree

/**
 * [node, parent, branch length]. Internal nodes are bare labels.
 *
 * The four out-of-Africa stems (NONBASAL, WEST, EAST, PAP) were fitted against
 * the published pairs in the test file. They separate cleanly: WEST moves the
 * West-Eurasian-to-everyone-else distances without touching pairs that are
 * wholly inside West Eurasia, EAST does the same on the other side, and PAP
 * reaches only Papuans. The deeper African branches were left alone.
 *
 * Two branches are deliberately NOT fitted. JOM and AASI would each pull one
 * remaining pair (Han-Japanese, Punjabi-English) onto its published value, but
 * only at lengths that make the Jomon and AASI nodes themselves wrong -- a JOM
 * stem long enough to fix Han-Japanese puts Jomon as far from Han as Yoruba
 * are. Those nodes are in the app, so the pair stays slightly off instead.
 */
const TREE: ReadonlyArray<readonly [string, string, number]> = [
  ['KHO', 'ROOT', 0.075],
  ['AFR', 'ROOT', 0.01],
  ['CAF', 'AFR', 0.045],
  ['AFR2', 'AFR', 0.01],
  ['WAF', 'AFR2', 0.02],
  ['EAF', 'AFR2', 0.035],
  ['OOA', 'ROOT', 0.045],
  ['BEU', 'OOA', 0.06],
  ['NONBASAL', 'OOA', 0.03],
  ['WEST', 'NONBASAL', 0.016],
  ['EAST', 'NONBASAL', 0.036],
  ['NWEUR', 'WEST', 0.008],
  ['WHG', 'NWEUR', 0.05],
  ['NEUR', 'NWEUR', 0.008],
  ['EHG', 'NEUR', 0.03],
  ['ANE', 'NEUR', 0.04],
  ['NEAST', 'WEST', 0.012],
  ['NEAST_W', 'NEAST', 0.006],
  ['ANF', 'NEAST_W', 0.02],
  ['NAT', 'NEAST_W', 0.035],
  ['NEAST_E', 'NEAST', 0.006],
  ['IRN', 'NEAST_E', 0.03],
  ['CHG', 'NEAST_E', 0.03],
  ['PAP', 'EAST', 0.082],
  ['AASI', 'EAST', 0.06],
  ['ESEA', 'EAST', 0.012],
  ['JOM', 'ESEA', 0.055], // deep East Asian branch; Jomon split c. 20-38 kya
  ['ESEA2', 'ESEA', 0.008],
  ['NEA', 'ESEA2', 0.025],
  ['SEA', 'ESEA2', 0.025],
];

/** Steppe_EMBA is itself a mixture, so it is not a tree tip. */
const STEPPE_MIX = { EHG: 0.5, CHG: 0.5 } as const;
const STEPPE_DRIFT = 0.008;

const parentOf = new Map<string, [string, number]>(
  TREE.map(([node, parent, len]) => [node, [parent, len] as [string, number]]),
);

/** Distance from `node` up to each of its ancestors. */
function pathToRoot(node: string): Map<string, number> {
  const out = new Map<string, number>();
  let cur: string | undefined = node;
  let d = 0;
  while (cur) {
    out.set(cur, d);
    const up = parentOf.get(cur);
    if (!up) break;
    d += up[1];
    cur = up[0];
  }
  return out;
}

const TIPS = COMPONENTS.filter((c) => c !== 'STP');

/** D[a][b]: drift distance between two components along the tree. */
const D: Record<string, Record<string, number>> = (() => {
  const paths = new Map(TIPS.map((t) => [t, pathToRoot(t)]));
  const m: Record<string, Record<string, number>> = {};
  for (const a of TIPS) {
    m[a] = {};
    const pa = paths.get(a)!;
    for (const b of TIPS) {
      const pb = paths.get(b)!;
      let lca = 'ROOT';
      for (const node of pa.keys()) {
        if (pb.has(node)) {
          lca = node;
          break;
        }
      }
      m[a][b] = pa.get(lca)! + pb.get(lca)!;
    }
  }
  // Steppe_EMBA as a 50/50 EHG + CHG mixture, plus its own drift.
  const selfTerm =
    -0.5 *
    (STEPPE_MIX.EHG * STEPPE_MIX.EHG * m.EHG.EHG +
      2 * STEPPE_MIX.EHG * STEPPE_MIX.CHG * m.EHG.CHG +
      STEPPE_MIX.CHG * STEPPE_MIX.CHG * m.CHG.CHG);
  m.STP = { STP: 0 };
  for (const t of TIPS) {
    const d = STEPPE_MIX.EHG * m.EHG[t] + STEPPE_MIX.CHG * m.CHG[t] + selfTerm + STEPPE_DRIFT;
    m.STP[t] = d;
    m[t].STP = d;
  }
  return m;
})();

export const componentDistance = (a: Component, b: Component): number => D[a][b];

// ------------------------------------------------------------- vector helpers

/** Ancestry vector as a dense array of fractions (0..1), in COMPONENTS order. */
export function toVector(mix: AncestryVector): number[] {
  return COMPONENTS.map((c) => (mix[c] ?? 0) / 100);
}

export function sumPercent(mix: AncestryVector): number {
  let s = 0;
  for (const c of COMPONENTS) s += mix[c] ?? 0;
  return s;
}

/** Throws if a vector does not sum to 100 (within tolerance). */
export function assertValidMix(mix: AncestryVector, label: string, tol = 0.6): void {
  const s = sumPercent(mix);
  if (Math.abs(s - 100) > tol) {
    throw new Error(`${label}: ancestry sums to ${s.toFixed(2)}%, expected 100%`);
  }
}

/** Plain Euclidean distance between ancestry vectors (0..~1.41). */
export function euclidean(a: AncestryVector, b: AncestryVector): number {
  let q = 0;
  for (const c of COMPONENTS) {
    const d = ((a[c] ?? 0) - (b[c] ?? 0)) / 100;
    q += d * d;
  }
  return Math.sqrt(q);
}

/** Cosine distance (1 - cosine similarity), 0..1 for non-negative vectors. */
export function cosine(a: AncestryVector, b: AncestryVector): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const c of COMPONENTS) {
    const x = a[c] ?? 0;
    const y = b[c] ?? 0;
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (!na || !nb) return 1;
  return 1 - dot / Math.sqrt(na * nb);
}

/**
 * Calibration constants, fitted against the published pairs in the test file by
 * sweeping for the lowest mean relative error, subject to keeping each heavily
 * drifted population's nearest neighbour inside its own group (without that
 * constraint the fit drives MIN_DRIFT_SHARE up to ~0.8, which scores slightly
 * better but puts Quechua closer to Kazakhs than to Aymara).
 */
/** How fast two populations stop sharing their drift as ancestry diverges. */
const SHARED_DRIFT_SCALE = 0.03;
/** Floor on the drift two identical-ancestry sister populations still show. */
const MIN_DRIFT_SHARE = 0.27;
/**
 * Distance between any two distinct populations that these 18 components cannot
 * see. English and French differ by only ~0.0003 of component ancestry, yet
 * their published FST is ~0.004: the rest is fine-scale structure below the
 * resolution of the model. A constant covers it, and being constant it shifts
 * every pair equally, so it cannot reorder anyone's nearest neighbours.
 */
const SUBCOMPONENT_FLOOR = 0.00225;

/** The ancestry-only part of FST, before any drift is added. */
export function ancestryDistance(a: AncestryVector, b: AncestryVector): number {
  let q = 0;
  for (const i of COMPONENTS) {
    const di = ((a[i] ?? 0) - (b[i] ?? 0)) / 100;
    if (!di) continue;
    for (const j of COMPONENTS) {
      const dj = ((a[j] ?? 0) - (b[j] ?? 0)) / 100;
      if (dj) q += di * dj * D[i][j];
    }
  }
  return Math.max(0, -q / 2);
}

/**
 * Model FST between two populations.
 *
 * Drift is not simply added twice. Two populations with near-identical
 * ancestry (Quechua and Aymara, Yoruba and Igbo) descend from a recent common
 * ancestor, so most of the drift each carries is drift they went through
 * together and it cancels out between them. Populations with different
 * ancestry drifted apart independently, so theirs adds up in full. The
 * ancestry distance stands in for how recently they split.
 */
export function modelFst(
  a: { mix: AncestryVector; drift: number },
  b: { mix: AncestryVector; drift: number },
): number {
  if (a === b) return 0;
  const ancestry = ancestryDistance(a.mix, b.mix);
  const shared = Math.exp(-ancestry / SHARED_DRIFT_SCALE);
  const independent = 1 - (1 - MIN_DRIFT_SHARE) * shared;
  const trim = (d: number) => (d > 0 ? Math.max(0.0005, d - 0.0015) : 0);
  return ancestry + (trim(a.drift) + trim(b.drift)) * independent + SUBCOMPONENT_FLOOR;
}

/** An FST distance in plain words. */
export const fstWords = (v: number): string =>
  v < 0.005 ? 'Nearly identical' : v < 0.015 ? 'Very close' : v < 0.035 ? 'Close'
    : v < 0.07 ? 'Moderate' : v < 0.12 ? 'Distant' : 'Very distant';

/** Mean ancestry of a set of populations, renormalised to 100. */
export function meanMix(members: ReadonlyArray<{ mix: AncestryVector }>): AncestryVector {
  const out: AncestryVector = {};
  if (!members.length) return out;
  for (const m of members) {
    for (const c of COMPONENTS) {
      const v = m.mix[c];
      if (v) out[c] = (out[c] ?? 0) + v / members.length;
    }
  }
  const s = sumPercent(out);
  if (s > 0) for (const c of COMPONENTS) if (out[c]) out[c] = (out[c]! * 100) / s;
  return out;
}

// ------------------------------------------------------------------ Dijkstra

export interface GraphLike {
  /** Neighbours of a node, with edge weights. */
  neighbours(id: string): ReadonlyArray<readonly [string, number]>;
}

/**
 * Build a k-nearest-neighbour graph over populations, using model FST as the
 * edge weight. Edges are symmetric: a is linked to b if either names the other.
 */
export function buildKnnGraph(
  pops: ReadonlyArray<{ id: string; mix: AncestryVector; drift: number }>,
  k = 5,
): Map<string, Array<[string, number]>> {
  const adj = new Map<string, Array<[string, number]>>(pops.map((p) => [p.id, []]));
  const seen = new Set<string>();
  for (const p of pops) {
    const near = pops
      .filter((q) => q.id !== p.id)
      .map((q) => [q.id, modelFst(p, q)] as [string, number])
      .sort((x, y) => x[1] - y[1])
      .slice(0, k);
    for (const [qid, w] of near) {
      const key = p.id < qid ? `${p.id}|${qid}` : `${qid}|${p.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      adj.get(p.id)!.push([qid, w]);
      adj.get(qid)!.push([p.id, w]);
    }
  }
  return adj;
}

/** Binary min-heap, so Dijkstra stays fast on a 250+ node graph. */
class MinHeap<T> {
  private a: Array<[number, T]> = [];
  get size(): number {
    return this.a.length;
  }
  push(prio: number, val: T): void {
    const a = this.a;
    a.push([prio, val]);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): [number, T] | undefined {
    const a = this.a;
    if (!a.length) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let s = i;
        if (l < a.length && a[l][0] < a[s][0]) s = l;
        if (r < a.length && a[r][0] < a[s][0]) s = r;
        if (s === i) break;
        [a[s], a[i]] = [a[i], a[s]];
        i = s;
      }
    }
    return top;
  }
}

/**
 * Shortest genetic path: the chain of near-neighbour steps between two
 * populations with the lowest total FST. Returns an empty path if unreachable.
 */
export function shortestPath(
  adj: Map<string, ReadonlyArray<readonly [string, number]>>,
  from: string,
  to: string,
  nameOf: (id: string) => string,
  directFst: number,
): ShortestPath {
  const dist = new Map<string, number>([[from, 0]]);
  const prev = new Map<string, string>();
  const done = new Set<string>();
  const heap = new MinHeap<string>();
  heap.push(0, from);
  while (heap.size) {
    const [d, u] = heap.pop()!;
    if (done.has(u)) continue;
    done.add(u);
    if (u === to) break;
    for (const [v, w] of adj.get(u) ?? []) {
      const nd = d + w;
      if (!dist.has(v) || nd < dist.get(v)!) {
        dist.set(v, nd);
        prev.set(v, u);
        heap.push(nd, v);
      }
    }
  }
  if (!dist.has(to)) return { nodes: [], total: Infinity, direct: directFst };
  const ids: string[] = [to];
  while (ids[0] !== from) {
    const p = prev.get(ids[0]);
    if (!p) return { nodes: [], total: Infinity, direct: directFst };
    ids.unshift(p);
  }
  const weight = (a: string, b: string) =>
    (adj.get(a) ?? []).find(([n]) => n === b)?.[1] ?? 0;
  return {
    nodes: ids.map((id, i) => ({
      id,
      name: nameOf(id),
      step: i ? weight(ids[i - 1], id) : 0,
    })),
    total: dist.get(to)!,
    direct: directFst,
  };
}

// ---------------------------------------------------------------------- NNLS

/** Solve a small symmetric system by Gaussian elimination with partial pivoting. */
function solveDense(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[piv][col])) piv = r;
    if (Math.abs(M[piv][col]) < 1e-12) return null;
    [M[col], M[piv]] = [M[piv], M[col]];
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = M[r][col] / M[col][col];
      if (!f) continue;
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  // Full Gauss-Jordan above, so each row now reads a_ii * x_i = rhs.
  return M.map((row, i) => row[n] / row[i]);
}

/** Unconstrained least squares on a subset of columns, via normal equations. */
function lstsqSubset(A: number[][], b: number[], cols: number[]): number[] | null {
  const k = cols.length;
  const AtA: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Atb = new Array<number>(k).fill(0);
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      let s = 0;
      for (let r = 0; r < A.length; r++) s += A[r][cols[i]] * A[r][cols[j]];
      AtA[i][j] = s;
    }
    let s = 0;
    for (let r = 0; r < A.length; r++) s += A[r][cols[i]] * b[r];
    Atb[i] = s;
    AtA[i][i] += 1e-10; // ridge term, for collinear sources
  }
  return solveDense(AtA, Atb);
}

/**
 * Non-negative least squares (Lawson & Hanson active-set algorithm).
 * Minimises ||Ax - b|| subject to x >= 0.
 */
export function nnls(A: number[][], b: number[], maxIter = 300): number[] {
  const n = A[0]?.length ?? 0;
  const x = new Array<number>(n).fill(0);
  const passive = new Set<number>();
  const active = new Set<number>(Array.from({ length: n }, (_, i) => i));
  const tol = 1e-10;

  const residual = (xv: number[]) => A.map((row, r) => b[r] - row.reduce((s, a, c) => s + a * xv[c], 0));
  const gradient = (res: number[]) =>
    Array.from({ length: n }, (_, c) => A.reduce((s, row, r) => s + row[c] * res[r], 0));

  for (let outer = 0; outer < maxIter; outer++) {
    const w = gradient(residual(x));
    let best = -1;
    let bestVal = tol;
    for (const j of active) {
      if (w[j] > bestVal) {
        bestVal = w[j];
        best = j;
      }
    }
    if (best < 0) break;
    active.delete(best);
    passive.add(best);

    for (let inner = 0; inner < maxIter; inner++) {
      const cols = [...passive].sort((p, q) => p - q);
      const s = lstsqSubset(A, b, cols);
      if (!s) {
        passive.delete(best);
        active.add(best);
        break;
      }
      const sFull = new Array<number>(n).fill(0);
      cols.forEach((c, i) => (sFull[c] = s[i]));
      if (cols.every((c) => sFull[c] > tol)) {
        for (let i = 0; i < n; i++) x[i] = sFull[i];
        break;
      }
      // Step partway towards s, until the first passive weight hits zero.
      let alpha = Infinity;
      for (const c of cols) {
        if (sFull[c] <= tol) alpha = Math.min(alpha, x[c] / (x[c] - sFull[c] || 1e-12));
      }
      if (!Number.isFinite(alpha)) alpha = 0;
      for (let i = 0; i < n; i++) x[i] += alpha * (sFull[i] - x[i]);
      for (const c of [...passive]) {
        if (x[c] <= tol) {
          x[c] = 0;
          passive.delete(c);
          active.add(c);
        }
      }
      if (!passive.size) break;
    }
    if (!passive.size) break;
  }
  return x;
}

/**
 * qpAdm-style admixture model: fit a target's ancestry as a non-negative
 * mixture of the given sources, with weights summing to 1.
 *
 * The sum-to-one constraint is imposed by appending a heavily weighted row,
 * the standard trick for constrained NNLS.
 */
export function fitAdmixture(
  target: { id: string; mix: AncestryVector },
  sources: ReadonlyArray<{ id: string; name: string; mix: AncestryVector }>,
): AdmixtureFit {
  const BIG = 50; // weight of the sum-to-one row
  const tv = toVector(target.mix);
  const sv = sources.map((s) => toVector(s.mix));

  const A: number[][] = COMPONENTS.map((_, i) => sv.map((v) => v[i]));
  const b: number[] = [...tv];
  A.push(sources.map(() => BIG));
  b.push(BIG);

  const raw = nnls(A, b);
  const total = raw.reduce((s, v) => s + v, 0);
  const weights = total > 0 ? raw.map((v) => v / total) : raw.map(() => 1 / Math.max(1, raw.length));

  // Fitted vector and residuals, in percentage points.
  const residuals: Partial<Record<Component, number>> = {};
  let ssRes = 0;
  let ssTot = 0;
  const meanTarget = tv.reduce((s, v) => s + v, 0) / tv.length;
  COMPONENTS.forEach((c, i) => {
    const fitted = weights.reduce((s, w, k) => s + w * sv[k][i], 0);
    const r = tv[i] - fitted;
    if (Math.abs(r) > 0.0005) residuals[c] = r * 100;
    ssRes += r * r;
    ssTot += (tv[i] - meanTarget) ** 2;
  });

  const distance = Math.sqrt(ssRes);
  const fitQuality = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;
  const verdict: AdmixtureFit['verdict'] =
    distance < 0.02 ? 'excellent' : distance < 0.05 ? 'good' : distance < 0.1 ? 'poor' : 'rejected';

  const terms: ModelTerm[] = sources
    .map((s, i) => ({ id: s.id, name: s.name, weight: weights[i] }))
    .sort((a, z) => z.weight - a.weight);

  return { target: target.id, terms, distance, fitQuality, residuals, verdict };
}

/**
 * Search source combinations of a given size and return the best-fitting models.
 * Mirrors how people sweep qpAdm models over a right-population set.
 */
export function searchModels(
  target: { id: string; mix: AncestryVector },
  pool: ReadonlyArray<{ id: string; name: string; mix: AncestryVector }>,
  ways: 2 | 3,
  limit = 12,
): AdmixtureFit[] {
  const candidates = pool.filter((p) => p.id !== target.id);
  const out: AdmixtureFit[] = [];
  const idx: number[] = [];
  const recurse = (start: number) => {
    if (idx.length === ways) {
      const fit = fitAdmixture(target, idx.map((i) => candidates[i]));
      // Drop models where a source is given essentially no weight: that is a
      // lower-way model in disguise, and it would crowd out real ones.
      if (fit.terms.every((t) => t.weight > 0.02)) out.push(fit);
      return;
    }
    for (let i = start; i < candidates.length; i++) {
      idx.push(i);
      recurse(i + 1);
      idx.pop();
    }
  };
  recurse(0);
  return out.sort((a, b) => a.distance - b.distance).slice(0, limit);
}
