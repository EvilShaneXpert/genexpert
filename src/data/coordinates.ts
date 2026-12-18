/**
 * Model coordinates: a 25-dimensional embedding of this app's ancestry model.
 *
 * WHAT THESE ARE NOT. Global25 is a specific published dataset of scaled PCA
 * coordinates. These are not those values and are never labelled as such.
 * Load real G25 (Plot my DNA, or the CSV import) to work in that space.
 *
 * HOW THEY ARE BUILT. The ancestry distance between two populations is a
 * quadratic form over the component drift matrix:
 *
 *     ancestryDistance(a, b) = -1/2 (w_a - w_b)^T D (w_a - w_b)
 *
 * and because both mixes sum to 1 the difference vector sums to zero, which is
 * exactly the condition under which that form equals (w_a-w_b)^T G (w_a-w_b)
 * for the double-centred Gram matrix G = -1/2 J D J. Eigendecomposing the
 * 18x18 G therefore gives a linear map under which plain Euclidean distance
 * between coordinates reproduces the ancestry distance EXACTLY, in at most 18
 * dimensions. No fitting, no stress, no invented numbers.
 *
 * WHY NOT EMBED FST ITSELF. FST here is ancestry distance plus each
 * population's own drift. Drift is a terminal branch: it lengthens every
 * distance involving that one population and nothing else, which is precisely
 * the structure with no low-dimensional Euclidean embedding. Classical MDS of
 * the FST matrix was tried and reproduces large distances while wrecking small
 * ones -- backwards, since small distances are what "closest match" means. So
 * the coordinates carry the shared-history part, and drift is reported
 * separately as the bottleneck metric.
 */
import { COMPONENTS } from '../types/genetics.ts';
import { DIMS } from '../utils/coords.ts';
import type { CoordSample } from '../utils/coords.ts';
import { componentDistance } from '../utils/geneticsMath.ts';
import { POPULATIONS } from './index.ts';

const K = COMPONENTS.length;

/** Jacobi eigenvalue iteration: exact enough on a symmetric 18x18. */
function jacobiEigen(input: number[][], n: number) {
  const a = input.map((r) => [...r]);
  const v: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  );
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += a[i][j] * a[i][j];
    if (off < 1e-24) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(a[p][q]) < 1e-18) continue;
        const theta = (a[q][q] - a[p][p]) / (2 * a[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = a[k][p];
          const akq = a[k][q];
          a[k][p] = c * akp - s * akq;
          a[k][q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p][k];
          const aqk = a[q][k];
          a[p][k] = c * apk - s * aqk;
          a[q][k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p];
          const vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  return Array.from({ length: n }, (_, i) => ({
    value: a[i][i],
    vector: v.map((row) => row[i]),
  })).sort((x, y) => y.value - x.value);
}

interface Built {
  byId: Map<string, number[]>;
  project: (mix: Record<string, number>) => number[];
  explained: number;
  axisWeights: number[];
  axisLoadings: Array<Array<{ component: string; weight: number }>>;
}

const built: Built = (() => {
  const D: number[][] = COMPONENTS.map((a) => COMPONENTS.map((b) => componentDistance(a, b)));
  const rowMean = D.map((r) => r.reduce((s, x) => s + x, 0) / K);
  const grand = rowMean.reduce((s, x) => s + x, 0) / K;
  const G = D.map((row, i) => row.map((x, j) => -0.5 * (x - rowMean[i] - rowMean[j] + grand)));

  const pairs = jacobiEigen(G, K);
  const positive = pairs.filter((p) => p.value > 1e-12).slice(0, DIMS);

  const raw = (mix: Record<string, number>): number[] => {
    const w = COMPONENTS.map((c) => (mix[c] ?? 0) / 100);
    const out = new Array(DIMS).fill(0);
    for (let d = 0; d < positive.length; d++) {
      let dot = 0;
      for (let i = 0; i < K; i++) dot += positive[d].vector[i] * w[i];
      out[d] = dot * Math.sqrt(positive[d].value);
    }
    return out;
  };

  /*
   * The embedding above is already exact, but its axes come out ordered by how
   * far apart the COMPONENTS are, which puts the rarest deep lineages first and
   * squashes everyone else into a corner. PCA means axes ordered by how much the
   * data actually varies along them, so the cloud is rotated onto its own
   * principal axes here.
   *
   * A rotation about the centroid is an isometry: every pairwise distance, and
   * so every ranking in the app, is untouched. Only the direction the axes point
   * changes, which is exactly what a readable PCA plot needs.
   */
  const d0 = positive.length;
  const rows = POPULATIONS.map((p) => raw(p.mix as Record<string, number>));
  const centre = new Array(d0).fill(0);
  for (const r of rows) for (let i = 0; i < d0; i++) centre[i] += r[i] / rows.length;

  const cov: number[][] = Array.from({ length: d0 }, () => new Array(d0).fill(0));
  for (const r of rows)
    for (let i = 0; i < d0; i++)
      for (let j = i; j < d0; j++) {
        const v = ((r[i] - centre[i]) * (r[j] - centre[j])) / rows.length;
        cov[i][j] += v;
        if (i !== j) cov[j][i] += v;
      }

  const axes = jacobiEigen(cov, d0).filter((a) => a.value > 1e-15);

  /** Exact coordinates, centred and rotated onto the principal axes. */
  const project = (mix: Record<string, number>): number[] => {
    const r = raw(mix);
    const out = new Array(DIMS).fill(0);
    for (let a = 0; a < axes.length; a++) {
      let dot = 0;
      for (let i = 0; i < d0; i++) dot += axes[a].vector[i] * (r[i] - centre[i]);
      out[a] = dot;
    }
    return out;
  };

  const byId = new Map<string, number[]>();
  for (const p of POPULATIONS) byId.set(p.id, project(p.mix as Record<string, number>));

  const total = pairs.reduce((s, p) => s + Math.max(0, p.value), 0) || 1;
  const captured = positive.reduce((s, p) => s + p.value, 0);
  const varTotal = axes.reduce((s, a) => s + a.value, 0) || 1;

  // A principal axis is a mixture of the embedding's axes, which are themselves
  // mixtures of components; composing the two gives the component loadings.
  const loadings = axes.map((a) => {
    const byComponent = COMPONENTS.map((c, ci) => {
      let w = 0;
      for (let d = 0; d < d0; d++)
        w += a.vector[d] * positive[d].vector[ci] * Math.sqrt(positive[d].value);
      return { component: c as string, weight: w };
    });
    return byComponent.sort((x, y) => Math.abs(y.weight) - Math.abs(x.weight)).slice(0, 4);
  });

  return {
    byId,
    project,
    explained: captured / total,
    axisWeights: axes.map((a) => a.value / varTotal),
    axisLoadings: loadings,
  };
})();

export const MODEL_COORDS: ReadonlyMap<string, readonly number[]> = built.byId;
export const COORD_EXPLAINED = built.explained;
export const AXIS_WEIGHTS = built.axisWeights;
export const AXIS_LOADINGS = built.axisLoadings;

export function modelCoords(id: string): readonly number[] | undefined {
  return built.byId.get(id);
}

/** Place any ancestry vector into the same coordinate space. */
export const coordsForMix = built.project;

export const COORD_SAMPLES: CoordSample[] = POPULATIONS.map((p) => ({
  id: p.id,
  name: p.name,
  coords: [...(built.byId.get(p.id) ?? new Array(DIMS).fill(0))],
  origin: 'model' as const,
}));

export const COORD_BY_ID = new Map(COORD_SAMPLES.map((s) => [s.id, s]));

/**
 * Label an axis by the contrast it draws. A principal axis is a direction, so
 * the honest short name is the component pulling hardest at each end.
 */
export function axisLabel(axis: number): string {
  const l = built.axisLoadings[axis];
  if (!l || !l.length) return `Axis ${axis + 1}`;
  const pos = l.filter((x) => x.weight > 0);
  const neg = l.filter((x) => x.weight < 0);
  if (pos.length && neg.length) return `${neg[0].component} ↔ ${pos[0].component}`;
  return l.slice(0, 2).map((x) => x.component).join(' / ');
}
