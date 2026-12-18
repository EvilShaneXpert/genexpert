/** Coordinate engine checks: `node src/utils/coords.test.ts`. */
import assert from 'node:assert/strict';
import {
  DIMS, blend, distance, fitSources, fitWeights, parseCoordBlock,
  projectToSimplex, searchCoordModels, verdictFor,
} from './coords.ts';
import { COORD_SAMPLES, COORD_BY_ID, COORD_EXPLAINED, AXIS_WEIGHTS } from '../data/coordinates.ts';
import { POPULATIONS, BY_ID } from '../data/index.ts';
import { ancestryDistance } from './geneticsMath.ts';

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

console.log('Simplex projection');
ok('projects onto the simplex', () => {
  const p = projectToSimplex([0.5, 0.9, -0.3, 0.2]);
  const sum = p.reduce((s, v) => s + v, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `sum ${sum}`);
  assert.ok(p.every((v) => v >= 0), 'negative weight survived');
});
ok('leaves a valid point alone', () => {
  const v = [0.2, 0.3, 0.5];
  const p = projectToSimplex(v);
  for (let i = 0; i < v.length; i++) assert.ok(Math.abs(p[i] - v[i]) < 1e-9);
});
ok('handles an all-negative input', () => {
  const p = projectToSimplex([-1, -2, -3]);
  assert.ok(Math.abs(p.reduce((s, v) => s + v, 0) - 1) < 1e-9);
});

console.log('\nWeight fitting');
ok('recovers a known two-way mixture', () => {
  const a = Array.from({ length: DIMS }, (_, i) => Math.sin(i));
  const b = Array.from({ length: DIMS }, (_, i) => Math.cos(i * 1.7));
  const target = blend([a, b], [0.3, 0.7]);
  const w = fitWeights(target, [a, b]);
  console.log(`       -> ${w.map((x) => x.toFixed(3)).join(' / ')} (want 0.300 / 0.700)`);
  assert.ok(Math.abs(w[0] - 0.3) < 0.02, `got ${w[0]}`);
  assert.ok(Math.abs(w[1] - 0.7) < 0.02, `got ${w[1]}`);
});
ok('recovers a three-way mixture', () => {
  const s = [0, 1, 2].map((k) => Array.from({ length: DIMS }, (_, i) => Math.sin(i + k * 2.3)));
  const target = blend(s, [0.5, 0.2, 0.3]);
  const w = fitWeights(target, s);
  console.log(`       -> ${w.map((x) => x.toFixed(3)).join(' / ')} (want 0.500 / 0.200 / 0.300)`);
  for (const [i, want] of [0.5, 0.2, 0.3].entries())
    assert.ok(Math.abs(w[i] - want) < 0.03, `term ${i} got ${w[i]}`);
});
ok('a perfect fit scores distance ~0 and reads as close', () => {
  const s = [0, 1].map((k) => COORD_SAMPLES[k * 20]);
  const target = blend(s.map((x) => x.coords), [0.4, 0.6]);
  const f = fitSources(target, s);
  console.log(`       -> distance ${f.distance.toFixed(5)} (${f.verdict})`);
  assert.ok(f.distance < 1e-3, `distance ${f.distance}`);
  assert.equal(f.verdict, 'close');
});
ok('weights always sum to one', () => {
  const t = COORD_SAMPLES[7].coords;
  const f = fitSources(t, [COORD_SAMPLES[3], COORD_SAMPLES[40], COORD_SAMPLES[90]]);
  const sum = f.terms.reduce((s, x) => s + x.weight, 0);
  assert.ok(Math.abs(sum - 1) < 1e-6, `sum ${sum}`);
});
ok('fit verdicts follow the Vahaduo thresholds', () => {
  assert.equal(verdictFor(0.011), 'close');
  assert.equal(verdictFor(0.03), 'reasonable');
  assert.equal(verdictFor(0.08), 'loose');
  assert.equal(verdictFor(0.3), 'rejected');
});

console.log('\nEmbedding fidelity');
ok('the embedding reproduces ancestry distance exactly', () => {
  // This is an identity, not a fit: coordinates come from eigendecomposing the
  // same quadratic form, so agreement should be at floating-point precision.
  let worst = 0;
  let worstPair = '';
  for (let i = 0; i < POPULATIONS.length; i += 3)
    for (let j = i + 1; j < POPULATIONS.length; j += 7) {
      const want = Math.sqrt(ancestryDistance(POPULATIONS[i].mix, POPULATIONS[j].mix));
      const got = distance(
        COORD_BY_ID.get(POPULATIONS[i].id)!.coords,
        COORD_BY_ID.get(POPULATIONS[j].id)!.coords,
      );
      const e = Math.abs(got - want);
      if (e > worst) {
        worst = e;
        worstPair = `${POPULATIONS[i].name} / ${POPULATIONS[j].name}`;
      }
    }
  console.log(`       -> max absolute error ${worst.toExponential(2)} (${worstPair})`);
  assert.ok(worst < 1e-9, `worst ${worst} on ${worstPair}`);
});
ok('every population has a nearest neighbour the coordinates agree on', () => {
  let agree = 0;
  let total = 0;
  const modern = POPULATIONS.filter((p) => p.kind === 'modern');
  for (const p of modern) {
    const others = modern.filter((q) => q.id !== p.id);
    const byA = others
      .map((q) => [q.id, ancestryDistance(p.mix, q.mix)] as const)
      .sort((a, b) => a[1] - b[1])[0][0];
    const byC = others
      .map((q) => [q.id, distance(COORD_BY_ID.get(p.id)!.coords, COORD_BY_ID.get(q.id)!.coords)] as const)
      .sort((a, b) => a[1] - b[1])[0][0];
    total++;
    if (byA === byC) agree++;
  }
  console.log(`       -> ${agree}/${total} agree with the ancestry ranking`);
  assert.equal(agree, total, 'coordinate ranking must match the ancestry ranking exactly');
});
ok('all structure fits inside the available dimensions', () => {
  console.log(`       -> ${AXIS_WEIGHTS.length} axes carry ${(COORD_EXPLAINED * 100).toFixed(1)}%`);
  assert.ok(COORD_EXPLAINED > 0.999, `only ${(COORD_EXPLAINED * 100).toFixed(2)}%`);
  assert.ok(AXIS_WEIGHTS.length <= DIMS, 'more axes than dimensions');
});
ok('axis weights are ordered and sum to one', () => {
  const sum = AXIS_WEIGHTS.reduce((s, v) => s + v, 0);
  console.log(`       -> axis 1 ${(AXIS_WEIGHTS[0] * 100).toFixed(1)}%, axis 2 ${(AXIS_WEIGHTS[1] * 100).toFixed(1)}%`);
  assert.ok(Math.abs(sum - 1) < 1e-6, `sum ${sum}`);
  for (let i = 1; i < AXIS_WEIGHTS.length; i++)
    assert.ok(AXIS_WEIGHTS[i] <= AXIS_WEIGHTS[i - 1] + 1e-9, `axis ${i} out of order`);
});

console.log('\nModel search on real populations');
ok('a population is its own best one-way model', () => {
  const t = COORD_BY_ID.get('mod_ENGLI')!;
  const models = searchCoordModels(t.coords, COORD_SAMPLES, 1, 3);
  console.log(`       -> ${models[0].terms[0].name} at ${models[0].distance.toFixed(4)}`);
  assert.equal(models[0].terms[0].id, 'mod_ENGLI');
});
ok('English models as steppe + farmer + hunter-gatherer', () => {
  const t = COORD_BY_ID.get('mod_ENGLI')!;
  const pool = COORD_SAMPLES.filter((s) => BY_ID.get(s.id)?.kind === 'ancient');
  const models = searchCoordModels(t.coords, pool, 3, 5);
  const top = models[0];
  console.log(`       -> ${top.terms.map((x) => `${(x.weight * 100).toFixed(0)}% ${x.name}`).join(' + ')} (${top.distance.toFixed(4)}, ${top.verdict})`);
  assert.ok(top.distance < 0.05, `distance ${top.distance}`);
  const ids = top.terms.map((x) => x.id);
  assert.ok(
    ids.some((i) => ['anc_YAM', 'anc_CWC', 'anc_BBK', 'anc_SIN'].includes(i)),
    `no steppe-derived source in ${ids.join(', ')}`,
  );
});
ok('search is deterministic', () => {
  const t = COORD_BY_ID.get('mod_PUNJA')!;
  const pool = COORD_SAMPLES.filter((s) => BY_ID.get(s.id)?.kind === 'ancient');
  const a = searchCoordModels(t.coords, pool, 3, 5);
  const b = searchCoordModels(t.coords, pool, 3, 5);
  assert.deepEqual(a.map((m) => m.terms.map((x) => x.id)), b.map((m) => m.terms.map((x) => x.id)));
});
ok('more sources never fit worse', () => {
  const t = COORD_BY_ID.get('mod_TELUG')!;
  const pool = COORD_SAMPLES.filter((s) => BY_ID.get(s.id)?.kind === 'ancient');
  const two = searchCoordModels(t.coords, pool, 2, 1)[0];
  const three = searchCoordModels(t.coords, pool, 3, 1)[0];
  console.log(`       -> 2-way ${two.distance.toFixed(4)}, 3-way ${three.distance.toFixed(4)}`);
  assert.ok(three.distance <= two.distance + 0.005, 'three-way should not be clearly worse');
});

console.log('\nCoordinate parsing');
ok('parses a G25-style row', () => {
  const { rows, skipped } = parseCoordBlock('Me_sample,0.012,-0.045,0.0031,0.1');
  assert.equal(skipped, 0);
  assert.equal(rows[0].name, 'Me_sample');
  assert.equal(rows[0].coords.length, DIMS);
  assert.ok(Math.abs(rows[0].coords[1] + 0.045) < 1e-9);
});
ok('pads short rows and trims long ones', () => {
  const long = 'X,' + Array.from({ length: 40 }, (_, i) => i / 100).join(',');
  const { rows } = parseCoordBlock(long);
  assert.equal(rows[0].coords.length, DIMS);
});
ok('rejects rows with non-numeric cells', () => {
  const { rows, skipped } = parseCoordBlock('Good,0.1,0.2,0.3,0.4\nBad,0.1,abc,0.3,0.4');
  assert.equal(rows.length, 1);
  assert.equal(skipped, 1);
});
ok('handles tabs and multiple rows', () => {
  const { rows } = parseCoordBlock('A\t0.1\t0.2\t0.3\t0.4\nB\t0.5\t0.6\t0.7\t0.8');
  assert.equal(rows.length, 2);
  assert.equal(rows[1].name, 'B');
});

console.log(`\n${pass} checks passed\n`);
