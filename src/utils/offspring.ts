/**
 * First-generation offspring of two populations.
 *
 * The autosomal half of this is exact, not a guess: a child inherits one of
 * each chromosome pair from each parent, so its *expected* genome-wide ancestry
 * is the mean of the parents'. That is a real result and it needs no estimation.
 *
 * What it is not: a prediction of a particular person. Recombination and
 * independent assortment mean a real child scatters around that expectation --
 * typically a percent or two per component for an F1, more for later
 * generations -- and this app has no linkage map to model that spread. So the
 * word throughout the UI is "expected", and nothing here claims an individual.
 *
 * Uniparental markers work the other way and are not averaged at all: the
 * Y chromosome passes father to son intact, and mitochondrial DNA passes from
 * the mother to every child. A child therefore *has* one parent's Y and the
 * other's mtDNA, which is why swapping the parents changes the result.
 */
import { COMPONENTS } from '../types/genetics.ts';
import type { AncestryVector, Component, Population } from '../types/genetics.ts';
import { DIMS } from './coords.ts';

export interface Offspring {
  /** Expected autosomal ancestry, in percent, summing to 100. */
  mix: AncestryVector;
  /** Mean of the parents' coordinates. */
  coords: number[];
  /** Which parent each uniparental marker came from. */
  yFrom: string;
  mtFrom: string;
}

/**
 * Mean two ancestry vectors.
 *
 * Rounded to whole percent for display, then the largest component absorbs the
 * rounding error so the total is exactly 100 -- a donut that sums to 99 reads
 * as a bug, and silently leaving it at 99 would be worse than correcting the
 * biggest slice by one.
 */
export function blendMix(a: AncestryVector, b: AncestryVector): AncestryVector {
  const exact: Array<[Component, number]> = COMPONENTS.map((c) => [
    c,
    ((a[c] ?? 0) + (b[c] ?? 0)) / 2,
  ]);

  const out = {} as AncestryVector;
  let total = 0;
  for (const [c, v] of exact) {
    const r = Math.round(v);
    if (r > 0) {
      out[c] = r;
      total += r;
    }
  }

  if (total !== 100) {
    // Give the drift to whichever component is largest; with an empty result
    // (both parents all-zero, which the dataset never has) there is nothing to
    // correct and the vector is returned as-is.
    let biggest: Component | null = null;
    let best = -1;
    for (const [c, v] of exact) if (v > best) [biggest, best] = [c, v];
    if (biggest && (out[biggest] ?? 0) + (100 - total) > 0) {
      out[biggest] = (out[biggest] ?? 0) + (100 - total);
    }
  }
  return out;
}

/** Midpoint of two coordinate vectors. */
export function blendCoords(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array(DIMS).fill(0);
  for (let i = 0; i < DIMS; i++) out[i] = ((a[i] ?? 0) + (b[i] ?? 0)) / 2;
  return out;
}

export interface ParentLike {
  id: string;
  name: string;
  mix: AncestryVector;
  /** Readonly because the stored model coordinates are, and nothing here writes. */
  coords: readonly number[];
}

/**
 * Combine two parents.
 *
 * `paternal` contributes the Y chromosome, `maternal` the mitochondrial DNA.
 * Autosomes do not care which is which, so the mix and coordinates are
 * symmetric and swapping the parents changes only the uniparental lines.
 */
export function makeOffspring(paternal: ParentLike, maternal: ParentLike): Offspring {
  return {
    mix: blendMix(paternal.mix, maternal.mix),
    coords: blendCoords(paternal.coords, maternal.coords),
    yFrom: paternal.id,
    mtFrom: maternal.id,
  };
}

/**
 * The "midpoint pull": real populations nearest the simulated child.
 *
 * A hybrid of two distant groups usually lands nearest to some third population
 * that sits between them geographically -- which is the interesting result, and
 * why this lists the neighbours rather than just reporting a distance.
 */
export function nearestTo(
  coords: readonly number[],
  pops: Population[],
  coordsOf: (id: string) => readonly number[] | undefined,
  limit = 5,
): Array<{ pop: Population; distance: number }> {
  const out: Array<{ pop: Population; distance: number }> = [];
  for (const p of pops) {
    const c = coordsOf(p.id);
    if (!c || !c.length) continue;
    let sum = 0;
    for (let i = 0; i < DIMS; i++) {
      const d = (coords[i] ?? 0) - (c[i] ?? 0);
      sum += d * d;
    }
    out.push({ pop: p, distance: Math.sqrt(sum) });
  }
  out.sort((x, y) => x.distance - y.distance);
  return out.slice(0, limit);
}

// ------------------------------------------------------------- pedigree

/**
 * A child of two parents who are themselves children of two grandparents.
 *
 * Nothing new mathematically -- it is `makeOffspring` applied twice -- but it
 * is the shape people actually have in mind when they say "I'm a quarter X".
 */
export function makePedigree(
  paternal: [ParentLike, ParentLike],
  maternal: [ParentLike, ParentLike],
): { father: Offspring; mother: Offspring; child: Offspring } {
  const father = makeOffspring(paternal[0], paternal[1]);
  const mother = makeOffspring(maternal[0], maternal[1]);
  const asParent = (o: Offspring, id: string, name: string): ParentLike => ({
    id, name, mix: o.mix, coords: o.coords,
  });
  return {
    father,
    mother,
    // The Y still comes down the paternal line and mtDNA down the maternal
    // one, so the grandparents that matter are the paternal grandfather and
    // the maternal grandmother.
    child: makeOffspring(
      asParent(father, paternal[0].id, 'father'),
      asParent(mother, maternal[1].id, 'mother'),
    ),
  };
}

/**
 * Full siblings, with the spread that recombination actually produces.
 *
 * Siblings are not identical in ancestry: each child gets an independent draw
 * of which grandparental segments it inherits. Genome-wide, the realised
 * sharing between full siblings has a standard deviation of roughly 3.7%
 * around the expected 50% (Visscher et al. 2006), and grandparental ancestry
 * proportions scatter by a similar few percent around their expected 25%.
 *
 * So the spread here is real in magnitude. What it is not is a simulation of
 * meiosis: with no linkage map and no chromosome structure, each grandparent's
 * contribution is perturbed independently and the result renormalised. That
 * gets the scale of sibling variation right and the correlation structure
 * wrong, which is the honest limit of what this dataset supports.
 *
 * shortcut: independent perturbation, not modelled recombination; upgrade to
 * segment-based inheritance if a genetic map is ever added.
 */
export const SIBLING_SD = 0.037;

export function simulateSiblings(
  grandparents: ParentLike[],
  count: number,
  seed = 1,
): Array<{ mix: AncestryVector; coords: number[]; weights: number[] }> {
  // Deterministic so the same pedigree always yields the same siblings;
  // re-rendering must not look like new genetic information.
  let state = seed >>> 0 || 1;
  const rnd = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1000000) / 1000000;
  };
  // Box-Muller, so the spread is normal rather than flat.
  const gauss = () => {
    const u = Math.max(1e-9, rnd());
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  };

  const n = grandparents.length;
  const expected = 1 / n;
  const out: Array<{ mix: AncestryVector; coords: number[]; weights: number[] }> = [];

  for (let s = 0; s < count; s++) {
    let weights = grandparents.map(() => Math.max(0, expected + gauss() * SIBLING_SD));
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    weights = weights.map((w) => w / total);

    // Weighted mean of the grandparents, in both representations.
    const mixExact = {} as Record<string, number>;
    const coords = new Array(DIMS).fill(0);
    grandparents.forEach((g, i) => {
      for (const [c, v] of Object.entries(g.mix)) mixExact[c] = (mixExact[c] ?? 0) + v * weights[i];
      for (let k = 0; k < DIMS; k++) coords[k] += (g.coords[k] ?? 0) * weights[i];
    });

    // Round to whole percent and put the remainder on the largest component,
    // the same way blendMix does, so every sibling's donut sums to 100.
    const mix = {} as AncestryVector;
    let sum = 0;
    for (const [c, v] of Object.entries(mixExact)) {
      const r = Math.round(v);
      if (r > 0) {
        mix[c as Component] = r;
        sum += r;
      }
    }
    if (sum !== 100) {
      let biggest: Component | null = null;
      let best = -1;
      for (const [c, v] of Object.entries(mixExact)) if (v > best) [biggest, best] = [c as Component, v];
      if (biggest && (mix[biggest] ?? 0) + (100 - sum) > 0) mix[biggest] = (mix[biggest] ?? 0) + (100 - sum);
    }
    out.push({ mix, coords, weights });
  }
  return out;
}
