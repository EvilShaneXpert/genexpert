/** Offspring simulator checks: `node src/utils/offspring.test.ts`. */
import assert from 'node:assert/strict';
import { SIBLING_SD, blendCoords, blendMix, makeOffspring, makePedigree, nearestTo, simulateSiblings } from './offspring.ts';
import { BY_ID, POPULATIONS } from '../data/index.ts';
import { COORD_BY_ID, modelCoords } from '../data/coordinates.ts';
import { sumPercent } from './geneticsMath.ts';
import type { AncestryVector, Population } from '../types/genetics.ts';

let pass = 0;
const ok = (name: string, fn: () => void) => {
  try {
    fn();
    pass++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    console.log(`  FAIL ${name}\n       ${(e as Error).message}`);
    process.exitCode = 1;
  }
};

const pop = (id: string) => {
  const p = BY_ID.get(id) as Population | undefined;
  assert.ok(p, `missing population ${id}`);
  return p;
};
const parent = (id: string) => {
  const p = pop(id);
  return { id: p.id, name: p.name, mix: p.mix, coords: modelCoords(p.id) ?? [] };
};

console.log('Autosomal averaging');

ok('a child of one population is that population', () => {
  const eng = parent('mod_ENGLI');
  const kid = makeOffspring(eng, eng);
  for (const [c, v] of Object.entries(eng.mix))
    assert.equal(kid.mix[c as keyof AncestryVector], v, `${c} drifted`);
});

ok('the mix always sums to exactly 100', () => {
  // Rounding to whole percent is where this would break, so try many pairs.
  let worst = '';
  for (let i = 0; i < POPULATIONS.length; i += 7)
    for (let j = 1; j < POPULATIONS.length; j += 11) {
      const kid = blendMix(POPULATIONS[i].mix, POPULATIONS[j].mix);
      const total = sumPercent(kid);
      if (total !== 100) worst = `${POPULATIONS[i].name} x ${POPULATIONS[j].name} = ${total}`;
    }
  assert.equal(worst, '', `a blend did not sum to 100: ${worst}`);
  console.log('       -> every sampled pair sums to 100');
});

ok('each component sits between the two parents', () => {
  const a = parent('mod_YORUB');
  const b = parent('mod_JAPAN');
  const kid = makeOffspring(a, b);
  for (const c of Object.keys(kid.mix) as Array<keyof AncestryVector>) {
    const lo = Math.min(a.mix[c] ?? 0, b.mix[c] ?? 0);
    const hi = Math.max(a.mix[c] ?? 0, b.mix[c] ?? 0);
    const v = kid.mix[c] ?? 0;
    // Allow one percent for the rounding correction.
    assert.ok(v >= lo - 1 && v <= hi + 1, `${c}: ${v} outside [${lo}, ${hi}]`);
  }
});

ok('a half-and-half parent pair halves a distinctive component', () => {
  // Yoruba are 100% West African; the English carry none of it. The child of
  // the two must come out near half.
  const kid = makeOffspring(parent('mod_YORUB'), parent('mod_ENGLI'));
  const waf = kid.mix.WAF ?? 0;
  console.log(`       -> Yoruba x English child is ${waf}% West African`);
  assert.ok(waf >= 45 && waf <= 55, `expected about 50, got ${waf}`);
});

ok('averaging is symmetric in the autosomes', () => {
  const a = parent('mod_TELUG');
  const b = parent('mod_FINSW');
  const one = makeOffspring(a, b);
  const other = makeOffspring(b, a);
  assert.deepEqual(one.mix, other.mix, 'mix changed when parents swapped');
  for (let i = 0; i < one.coords.length; i++)
    assert.ok(Math.abs(one.coords[i] - other.coords[i]) < 1e-12, 'coords changed when swapped');
});

console.log('\nUniparental inheritance');

ok('Y comes from the father and mtDNA from the mother', () => {
  const dad = parent('mod_YORUB');
  const mum = parent('mod_JAPAN');
  const kid = makeOffspring(dad, mum);
  assert.equal(kid.yFrom, dad.id, 'Y did not come from the paternal parent');
  assert.equal(kid.mtFrom, mum.id, 'mtDNA did not come from the maternal parent');
});

ok('swapping the parents swaps exactly the uniparental lines', () => {
  const a = parent('mod_YORUB');
  const b = parent('mod_JAPAN');
  const one = makeOffspring(a, b);
  const other = makeOffspring(b, a);
  assert.equal(other.yFrom, one.mtFrom, 'Y did not follow the swap');
  assert.equal(other.mtFrom, one.yFrom, 'mtDNA did not follow the swap');
});

console.log('\nCoordinates and the midpoint pull');

ok('coordinates are the exact midpoint', () => {
  const a = parent('mod_ENGLI');
  const b = parent('mod_HANNO');
  const mid = blendCoords(a.coords, b.coords);
  for (let i = 0; i < mid.length; i++)
    assert.ok(
      Math.abs(mid[i] - (a.coords[i] + b.coords[i]) / 2) < 1e-12,
      `axis ${i} is not the midpoint`,
    );
});

ok('the child is equidistant from both parents', () => {
  const a = parent('mod_ENGLI');
  const b = parent('mod_HANNO');
  const kid = makeOffspring(a, b);
  const dist = (x: readonly number[], y: readonly number[]) =>
    Math.sqrt(x.reduce((s, v, i) => s + (v - (y[i] ?? 0)) ** 2, 0));
  const da = dist(kid.coords, a.coords);
  const db = dist(kid.coords, b.coords);
  console.log(`       -> ${da.toFixed(4)} from English, ${db.toFixed(4)} from Northern Han`);
  assert.ok(Math.abs(da - db) < 1e-9, 'child is not equidistant from its parents');
});

ok('a Europe x East Asia child pulls toward Central Asia', () => {
  // The whole point of the feature: the midpoint of two distant populations
  // lands near real people who live between them.
  const a = parent('mod_ENGLI');
  const b = parent('mod_HANNO');
  const kid = makeOffspring(a, b);
  const near = nearestTo(kid.coords, POPULATIONS, (id) => COORD_BY_ID.get(id)?.coords, 5);
  const names = near.map((n) => n.pop.name);
  console.log(`       -> nearest: ${names.join(', ')}`);
  assert.equal(near.length, 5, 'should return five');
  // Neither parent should be the closest match to their own child here.
  assert.ok(
    !['English', 'Northern Han'].includes(names[0]),
    `expected an intermediate population, got ${names[0]}`,
  );
  // Sorted ascending.
  for (let i = 1; i < near.length; i++)
    assert.ok(near[i].distance >= near[i - 1].distance, 'not sorted by distance');
});

ok('a child of near-identical parents is nearest to them', () => {
  const a = parent('mod_ENGLI');
  const b = parent('mod_GERMN');
  const kid = makeOffspring(a, b);
  const near = nearestTo(kid.coords, POPULATIONS, (id) => COORD_BY_ID.get(id)?.coords, 5);
  console.log(`       -> nearest: ${near.map((n) => n.pop.name).join(', ')}`);
  assert.ok(near[0].distance < 0.01, `closest is ${near[0].distance}, expected very small`);
});

console.log('\nPedigree and siblings');

ok('a four-grandparent child is the mean of all four', () => {
  const gp = ['mod_ENGLI', 'mod_YORUB', 'mod_JAPAN', 'mod_TELUG'].map(parent);
  const { child } = makePedigree([gp[0], gp[1]], [gp[2], gp[3]]);
  // Each grandparent contributes a quarter, so West African should be ~25%
  // given Yoruba are 100% West African and nobody else carries any.
  const waf = child.mix.WAF ?? 0;
  console.log(`       -> quarter-Yoruba child is ${waf}% West African`);
  assert.ok(waf >= 23 && waf <= 27, `expected about 25, got ${waf}`);
  assert.equal(sumPercent(child.mix), 100, 'pedigree child does not sum to 100');
});

ok('uniparental lines still follow the outer edges of the pedigree', () => {
  const gp = ['mod_ENGLI', 'mod_YORUB', 'mod_JAPAN', 'mod_TELUG'].map(parent);
  const { child } = makePedigree([gp[0], gp[1]], [gp[2], gp[3]]);
  // Y from the paternal grandfather, mtDNA from the maternal grandmother.
  assert.equal(child.yFrom, 'mod_ENGLI', `Y came from ${child.yFrom}`);
  assert.equal(child.mtFrom, 'mod_TELUG', `mtDNA came from ${child.mtFrom}`);
});

ok('siblings differ from each other but stay near the expectation', () => {
  const gp = ['mod_ENGLI', 'mod_YORUB', 'mod_JAPAN', 'mod_TELUG'].map(parent);
  const sibs = simulateSiblings(gp, 3, 7);
  assert.equal(sibs.length, 3);
  const wafs = sibs.map((s) => s.mix.WAF ?? 0);
  console.log(`       -> three siblings are ${wafs.join('%, ')}% West African`);
  // They must not be identical...
  assert.ok(new Set(sibs.map((s) => JSON.stringify(s.mix))).size > 1, 'siblings are identical');
  // ...but each stays within a few SDs of the expected quarter.
  for (const w of wafs) assert.ok(w > 12 && w < 38, `sibling at ${w}% is implausibly far out`);
  for (const s of sibs) assert.equal(sumPercent(s.mix), 100, 'a sibling does not sum to 100');
});

ok('grandparent weights always sum to one and stay non-negative', () => {
  const gp = ['mod_ENGLI', 'mod_YORUB', 'mod_JAPAN', 'mod_TELUG'].map(parent);
  for (let seed = 1; seed < 40; seed++)
    for (const s of simulateSiblings(gp, 4, seed)) {
      const total = s.weights.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(total - 1) < 1e-9, `weights sum to ${total}`);
      for (const w of s.weights) assert.ok(w >= 0, `negative weight ${w}`);
    }
});

ok('the spread matches the documented sibling variance', () => {
  // Across many draws the SD of one grandparent's share should land near the
  // 3.7% figure the model is built on, not an order of magnitude off.
  const gp = ['mod_ENGLI', 'mod_YORUB', 'mod_JAPAN', 'mod_TELUG'].map(parent);
  const shares: number[] = [];
  for (let seed = 1; seed <= 300; seed++) shares.push(simulateSiblings(gp, 1, seed)[0].weights[0]);
  const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
  const sd = Math.sqrt(shares.reduce((a, b) => a + (b - mean) ** 2, 0) / shares.length);
  console.log(`       -> mean ${(mean * 100).toFixed(1)}%, SD ${(sd * 100).toFixed(1)}% (model ${(SIBLING_SD * 100).toFixed(1)}%)`);
  assert.ok(Math.abs(mean - 0.25) < 0.01, `mean drifted to ${mean}`);
  assert.ok(sd > SIBLING_SD * 0.5 && sd < SIBLING_SD * 1.6, `SD ${sd} is off the model`);
});

ok('simulation is deterministic for a given seed', () => {
  const gp = ['mod_ENGLI', 'mod_YORUB'].map(parent);
  assert.deepEqual(simulateSiblings(gp, 3, 42), simulateSiblings(gp, 3, 42), 'seed is not stable');
});

console.log(`\n${pass} checks passed\n`);
