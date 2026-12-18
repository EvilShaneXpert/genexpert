/**
 * Self-check for the maths engine: `npm test`.
 * Covers the NNLS solver, the admixture fit, distance properties, Dijkstra,
 * and calibration of model FST against published values.
 */
import assert from 'node:assert/strict';
import {
  nnls,
  fitAdmixture,
  searchModels,
  modelFst,
  euclidean,
  cosine,
  buildKnnGraph,
  shortestPath,
  meanMix,
  assertValidMix,
} from './geneticsMath.ts';
import type { AncestryVector } from '../types/genetics.ts';

let pass = 0;
const ok = (name: string, fn: () => void) => {
  try {
    fn();
    pass++;
    console.log('  ok   ' + name);
  } catch (e) {
    console.error('  FAIL ' + name + '\n       ' + (e as Error).message);
    process.exitCode = 1;
  }
};
const pop = (mix: AncestryVector, drift = 0.003) => ({ id: 'x', mix, drift });
const src = (id: string, mix: AncestryVector) => ({ id, name: id, mix });

console.log('\nNNLS solver');
ok('solves an exact non-negative system', () => {
  const x = nnls([[1, 0], [0, 1], [1, 1]], [0.3, 0.7, 1]);
  assert.ok(Math.abs(x[0] - 0.3) < 1e-6, `x0=${x[0]}`);
  assert.ok(Math.abs(x[1] - 0.7) < 1e-6, `x1=${x[1]}`);
});
ok('never returns a negative weight', () => {
  // Unconstrained least squares would want a negative second weight here.
  const x = nnls([[1, 1], [1, 2], [1, 3]], [3, 2, 1]);
  assert.ok(x.every((v) => v >= -1e-9), JSON.stringify(x));
});
ok('returns zeros for a zero right-hand side', () => {
  assert.ok(nnls([[1, 0], [0, 1]], [0, 0]).every((v) => Math.abs(v) < 1e-9));
});

console.log('\nAdmixture fitting');
ok('recovers a known 2-way mixture', () => {
  const fit = fitAdmixture({ id: 'T', mix: { ANF: 60, STP: 40 } }, [
    src('A', { ANF: 100 }),
    src('B', { STP: 100 }),
  ]);
  const w = Object.fromEntries(fit.terms.map((t) => [t.id, t.weight]));
  assert.ok(Math.abs(w.A - 0.6) < 0.02, `A=${w.A}`);
  assert.ok(Math.abs(w.B - 0.4) < 0.02, `B=${w.B}`);
  assert.equal(fit.verdict, 'excellent');
});
ok('recovers a known 3-way mixture', () => {
  const fit = fitAdmixture({ id: 'T', mix: { ANF: 50, STP: 35, WHG: 15 } }, [
    src('A', { ANF: 100 }),
    src('B', { STP: 100 }),
    src('C', { WHG: 100 }),
  ]);
  const w = Object.fromEntries(fit.terms.map((t) => [t.id, t.weight]));
  assert.ok(
    Math.abs(w.A - 0.5) < 0.02 && Math.abs(w.B - 0.35) < 0.02 && Math.abs(w.C - 0.15) < 0.02,
    JSON.stringify(w),
  );
});
ok('weights sum to 1', () => {
  const fit = fitAdmixture({ id: 'T', mix: { ANF: 50, NEA: 50 } }, [
    src('A', { ANF: 100 }),
    src('B', { WHG: 100 }),
    src('C', { SEA: 100 }),
  ]);
  const s = fit.terms.reduce((t, x) => t + x.weight, 0);
  assert.ok(Math.abs(s - 1) < 1e-6, `sum=${s}`);
});
ok('rejects a model whose sources cannot reach the target', () => {
  const fit = fitAdmixture({ id: 'T', mix: { AASI: 100 } }, [
    src('A', { ANF: 100 }),
    src('B', { WHG: 100 }),
  ]);
  assert.equal(fit.verdict, 'rejected');
  assert.ok(fit.distance > 0.1, `distance=${fit.distance}`);
});
ok('a worse model scores a larger distance', () => {
  const target = { id: 'T', mix: { ANF: 60, STP: 40 } };
  const good = fitAdmixture(target, [src('A', { ANF: 100 }), src('B', { STP: 100 })]);
  const bad = fitAdmixture(target, [src('A', { ANF: 100 }), src('C', { NEA: 100 })]);
  assert.ok(good.distance < bad.distance);
  assert.ok(good.fitQuality > bad.fitQuality);
});
ok('model search ranks the true sources first', () => {
  const pool = [
    src('ANF', { ANF: 100 }),
    src('STP', { STP: 100 }),
    src('WHG', { WHG: 100 }),
    src('NEA', { NEA: 100 }),
    src('WAF', { WAF: 100 }),
  ];
  const best = searchModels({ id: 'T', mix: { ANF: 60, STP: 40 } }, pool, 2, 5)[0];
  const ids = best.terms.map((t) => t.id).sort();
  assert.deepEqual(ids, ['ANF', 'STP']);
});

console.log('\nDistances');
ok('a population has zero distance to itself', () => {
  const p = pop({ ANF: 50, STP: 50 }, 0.004);
  assert.equal(modelFst(p, p), 0);
  assert.equal(euclidean(p.mix, p.mix), 0);
  assert.ok(cosine(p.mix, p.mix) < 1e-12);
});
ok('FST is symmetric and never negative', () => {
  const a = pop({ ANF: 70, WHG: 30 }, 0.004);
  const b = pop({ NEA: 100 }, 0.003);
  assert.ok(Math.abs(modelFst(a, b) - modelFst(b, a)) < 1e-12);
  assert.ok(modelFst(a, b) > 0);
});
ok('similar ancestry gives a smaller FST than dissimilar', () => {
  const eng = pop({ STP: 48, ANF: 37, WHG: 15 }, 0.004);
  const fra = pop({ STP: 40, ANF: 47, WHG: 12, NAT: 1 }, 0.003);
  const yor = pop({ WAF: 100 }, 0.003);
  assert.ok(modelFst(eng, fra) < modelFst(eng, yor));
});
ok('mean ancestry sums to 100', () => {
  const m = meanMix([{ mix: { ANF: 100 } }, { mix: { STP: 50, WHG: 50 } }]);
  assertValidMix(m, 'meanMix');
});
ok('an invalid ancestry vector is caught', () => {
  assert.throws(() => assertValidMix({ ANF: 50 }, 'bad'));
});

console.log('\nCalibration against published FST');
const P = {
  English: pop({ STP: 48, ANF: 37, WHG: 15 }, 0.004),
  French: pop({ STP: 40, ANF: 47, WHG: 12, NAT: 1 }, 0.003),
  Yoruba: pop({ WAF: 100 }, 0.003),
  NorthHan: pop({ NEA: 72, SEA: 28 }, 0.003),
  Japanese: pop({ NEA: 73, SEA: 15, JOM: 12 }, 0.008),
  Papuan: pop({ PAP: 100 }, 0.02),
  Sardinian: pop({ ANF: 80, WHG: 10, STP: 4, IRN: 4, NAT: 2 }, 0.015),
  Punjabi: pop({ IRN: 50, AASI: 22, STP: 25, ANF: 3 }, 0.005),
};
// Tolerances are set just above the fitted model's actual error, so that
// retuning the constants in geneticsMath.ts cannot quietly make any one pair
// worse. Loosen one only alongside a sweep showing the whole set improved.
const CAL: Array<[keyof typeof P, keyof typeof P, number, number]> = [
  ['English', 'Yoruba', 0.153, 0.001],
  ['English', 'NorthHan', 0.11, 0.001],
  ['Yoruba', 'NorthHan', 0.19, 0.002],
  ['English', 'French', 0.004, 0.0005],
  // Japanese and Punjabi sit on the JOM and AASI branches, which are left
  // unfitted on purpose (see the TREE comment), so these two keep real slack.
  ['NorthHan', 'Japanese', 0.008, 0.003],
  ['Papuan', 'NorthHan', 0.14, 0.002],
  ['Sardinian', 'English', 0.02, 0.003],
  ['Punjabi', 'English', 0.03, 0.006],
];
for (const [a, b, ref, tol] of CAL) {
  ok(`${a} vs ${b}`, () => {
    const v = modelFst(P[a], P[b]);
    const note = `model ${v.toFixed(4)} / published ~${ref}`;
    assert.ok(Math.abs(v - ref) <= tol, note + ` (tolerance ${tol})`);
    console.log('       ' + note);
  });
}

// The quantity the constants were actually fitted against. Guards the set as a
// whole, so no pair can be improved by trading another one away.
ok('mean relative error across the published set stays under 7%', () => {
  const err =
    CAL.reduce((s, [a, b, ref]) => s + Math.abs(modelFst(P[a], P[b]) - ref) / ref, 0) / CAL.length;
  console.log(`       mean relative error ${(err * 100).toFixed(1)}%`);
  assert.ok(err < 0.07, `mean relative error ${(err * 100).toFixed(1)}% exceeds 7%`);
});

console.log('\nShortest genetic path');
ok('walks through intermediate populations', () => {
  const pops = [
    { id: 'A', mix: { ANF: 100 }, drift: 0.003 },
    { id: 'B', mix: { ANF: 70, STP: 30 }, drift: 0.003 },
    { id: 'C', mix: { ANF: 35, STP: 65 }, drift: 0.003 },
    { id: 'D', mix: { STP: 100 }, drift: 0.003 },
  ];
  const adj = buildKnnGraph(pops, 2);
  const p = shortestPath(adj, 'A', 'D', (id) => id, modelFst(pops[0], pops[3]));
  assert.equal(p.nodes[0].id, 'A');
  assert.equal(p.nodes.at(-1)!.id, 'D');
  assert.ok(p.nodes.length >= 3, 'passes through intermediates');
  assert.ok(Number.isFinite(p.total));
});
ok('reports no path when the graph is disconnected', () => {
  const p = shortestPath(new Map([['A', []], ['B', []]]), 'A', 'B', (id) => id, 0.1);
  assert.equal(p.nodes.length, 0);
  assert.equal(p.total, Infinity);
});
ok('handles a 250-node graph quickly', () => {
  const many = Array.from({ length: 250 }, (_, i) => ({
    id: 'p' + i,
    mix: { ANF: 100 - (i % 100), STP: i % 100 } as AncestryVector,
    drift: 0.003,
  }));
  const t0 = performance.now();
  const adj = buildKnnGraph(many, 5);
  shortestPath(adj, 'p0', 'p249', (id) => id, 0.1);
  const ms = performance.now() - t0;
  console.log(`       graph + path in ${ms.toFixed(0)} ms`);
  assert.ok(ms < 3000, `took ${ms.toFixed(0)} ms`);
});

console.log(`\n${pass} checks passed\n`);
