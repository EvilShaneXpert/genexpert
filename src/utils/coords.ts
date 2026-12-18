/**
 * 25-dimensional coordinate engine.
 *
 * WHAT THESE COORDINATES ARE. Global25 is a specific published dataset of
 * scaled PCA coordinates. This file does NOT ship those values: they are not
 * reproducible from the ancestry model here, and inventing 25 numbers per
 * population would give you a solver whose distances agree with nothing.
 *
 * Instead the built-in coordinates are computed here, by classical
 * multidimensional scaling of the model's own FST matrix. They are an honest
 * embedding of this app's model, carry the same information as the ancestry
 * vectors, and are labelled "model coordinates" everywhere in the UI.
 *
 * Real G25 can be loaded over them (Plot my DNA, or the CSV import). Once a
 * real set is loaded the same solver runs on it unchanged, and that is when
 * distances are comparable with Vahaduo. The app always says which set is live.
 */

export const DIMS = 25;

/** A labelled point in coordinate space. */
export interface CoordSample {
  id: string;
  name: string;
  coords: number[];
  /** Where the numbers came from, so the UI never conflates the two. */
  origin: 'model' | 'imported';
}

export interface CoordFitTerm {
  id: string;
  name: string;
  weight: number;
}

export interface CoordFit {
  terms: CoordFitTerm[];
  /** Euclidean distance between target and the fitted mixture. */
  distance: number;
  /** Vahaduo-style verdict on that distance. */
  verdict: 'close' | 'reasonable' | 'loose' | 'rejected';
}

/** Vahaduo convention: under 0.02 is a close fit. */
export const FIT_CLOSE = 0.02;
export const FIT_REASONABLE = 0.05;
export const FIT_LOOSE = 0.1;

export function verdictFor(distance: number): CoordFit['verdict'] {
  if (distance < FIT_CLOSE) return 'close';
  if (distance < FIT_REASONABLE) return 'reasonable';
  if (distance < FIT_LOOSE) return 'loose';
  return 'rejected';
}

export function distance(a: readonly number[], b: readonly number[]): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

/** Weighted average of source coordinates, as a mixture model predicts. */
export function blend(sources: ReadonlyArray<readonly number[]>, weights: readonly number[]): number[] {
  const out = new Array(DIMS).fill(0);
  for (let s = 0; s < sources.length; s++) {
    const w = weights[s];
    if (!w) continue;
    for (let i = 0; i < DIMS; i++) out[i] += w * (sources[s][i] ?? 0);
  }
  return out;
}

// ------------------------------------------------------------------ solving

/**
 * Fit weights for a fixed source set, by projected gradient descent on the
 * simplex: weights stay non-negative and sum to one, which is what a mixture
 * model means. Plain NNLS would need a sum-to-one penalty row and still drift
 * off it; projecting every step keeps the constraint exact.
 */
export function fitWeights(
  target: readonly number[],
  sources: ReadonlyArray<readonly number[]>,
  iterations = 600,
): number[] {
  const k = sources.length;
  if (!k) return [];
  let w = new Array(k).fill(1 / k);
  let step = 0.5;
  let best = w.slice();
  let bestErr = Infinity;

  for (let it = 0; it < iterations; it++) {
    const pred = blend(sources, w);
    const resid = new Array(DIMS);
    let err = 0;
    for (let i = 0; i < DIMS; i++) {
      resid[i] = pred[i] - (target[i] ?? 0);
      err += resid[i] * resid[i];
    }
    if (err < bestErr) {
      bestErr = err;
      best = w.slice();
    }
    // Gradient of squared error with respect to each weight.
    const grad = new Array(k).fill(0);
    for (let s = 0; s < k; s++) {
      let g = 0;
      for (let i = 0; i < DIMS; i++) g += 2 * resid[i] * (sources[s][i] ?? 0);
      grad[s] = g;
    }
    const next = w.map((v, s) => v - step * grad[s]);
    w = projectToSimplex(next);
    step *= 0.995;
  }
  return best;
}

/**
 * Euclidean projection onto { w : w_i >= 0, sum w_i = 1 }.
 * Duchi et al. 2008, the standard sort-and-threshold algorithm.
 */
export function projectToSimplex(v: readonly number[]): number[] {
  const n = v.length;
  if (!n) return [];
  const u = [...v].sort((a, b) => b - a);
  let css = 0;
  let rho = 0;
  let theta = 0;
  for (let i = 0; i < n; i++) {
    css += u[i];
    const t = (css - 1) / (i + 1);
    if (u[i] - t > 0) {
      rho = i + 1;
      theta = t;
    }
  }
  if (!rho) return new Array(n).fill(1 / n);
  return v.map((x) => Math.max(0, x - theta));
}

export function fitSources(
  target: readonly number[],
  sources: ReadonlyArray<CoordSample>,
): CoordFit {
  const w = fitWeights(target, sources.map((s) => s.coords));
  const d = distance(target, blend(sources.map((s) => s.coords), w));
  const terms = sources
    .map((s, i) => ({ id: s.id, name: s.name, weight: w[i] }))
    .filter((t) => t.weight > 0.001)
    .sort((a, b) => b.weight - a.weight);
  // Renormalise after dropping near-zero terms so the displayed weights sum to 1.
  const total = terms.reduce((s, t) => s + t.weight, 0) || 1;
  for (const t of terms) t.weight /= total;
  return { terms, distance: d, verdict: verdictFor(d) };
}

/**
 * Monte Carlo source search. Exhaustive combinations blow up fast (a 4-way
 * model from 28 sources is 20,475 fits), so candidate sets are sampled, biased
 * towards sources that are individually close to the target. Deterministic:
 * the generator is seeded, so the same target always gives the same models.
 */
export function searchCoordModels(
  target: readonly number[],
  pool: ReadonlyArray<CoordSample>,
  ways: number,
  keep = 8,
  draws = 4000,
  seed = 0x9e3779b9,
): CoordFit[] {
  if (pool.length < ways || ways < 1) return [];
  // Rank the pool by individual proximity and sample from the better half more
  // often: a source far from the target in every dimension is rarely in a good
  // model, and spending draws on it just wastes them.
  const ranked = [...pool]
    .map((s) => [s, distance(target, s.coords)] as const)
    .sort((a, b) => a[1] - b[1])
    .map(([s]) => s);
  const n = ranked.length;

  let state = seed >>> 0;
  const rnd = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 0x100000000;
  };
  // Biased index: squaring pushes draws toward the front of the ranked list.
  const pickIndex = () => Math.min(n - 1, Math.floor(rnd() * rnd() * n));

  const seen = new Set<string>();
  const out: CoordFit[] = [];
  for (let d = 0; d < draws; d++) {
    const idx = new Set<number>();
    let guard = 0;
    while (idx.size < ways && guard++ < 50) idx.add(pickIndex());
    if (idx.size < ways) continue;
    const key = [...idx].sort((a, b) => a - b).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(fitSources(target, [...idx].map((i) => ranked[i])));
  }
  return out.sort((a, b) => a.distance - b.distance).slice(0, keep);
}

// ------------------------------------------------------------------ parsing

/** One pasted or uploaded G25 row: `Label,0.012,-0.045,...`. */
export function parseCoordLine(line: string): { name: string; coords: number[] } | null {
  const cells = line.split(/[,\t;]/).map((c) => c.trim());
  if (cells.length < 4) return null;
  const name = cells[0];
  if (!name) return null;
  const coords = cells.slice(1).map(Number);
  if (coords.some((v) => !Number.isFinite(v))) return null;
  // Pad or trim to the working dimension so a 20- or 30-column paste still works.
  const out = coords.slice(0, DIMS);
  while (out.length < DIMS) out.push(0);
  return { name, coords: out };
}

export function parseCoordBlock(text: string): {
  rows: Array<{ name: string; coords: number[] }>;
  skipped: number;
  dims: number;
} {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows: Array<{ name: string; coords: number[] }> = [];
  let skipped = 0;
  let dims = 0;
  for (const l of lines) {
    const parsed = parseCoordLine(l);
    if (!parsed) {
      skipped++;
      continue;
    }
    dims = Math.max(dims, l.split(/[,\t;]/).length - 1);
    rows.push(parsed);
  }
  return { rows, skipped, dims };
}
