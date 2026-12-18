/** Neighbour-joining checks: `node src/utils/nj.test.ts`. */
import assert from 'node:assert/strict';
import { leaves, maxDepth, neighbourJoin, patristic } from './nj.ts';
import type { NjNode } from './nj.ts';
import { BY_ID, POPULATIONS, fst } from '../data/index.ts';
import type { Population } from '../types/genetics.ts';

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

/** Build a matrix-backed distance function from an explicit table. */
const table = (ids: string[], m: number[][]) => (a: string, b: string) =>
  m[ids.indexOf(a)][ids.indexOf(b)];
const inputs = (ids: string[]) => ids.map((id) => ({ id, name: id }));

console.log('Algorithm, on matrices with a known answer');

ok('recovers an exactly additive tree', () => {
  // A classic additive example: ((A,B),(C,D)) with known branch lengths.
  // A-x 2, B-x 3, C-y 4, D-y 5, x-y 1.
  const ids = ['A', 'B', 'C', 'D'];
  const m = [
    [0, 5, 7, 8],
    [5, 0, 8, 9],
    [7, 8, 0, 9],
    [8, 9, 9, 0],
  ];
  const root = neighbourJoin(inputs(ids), table(ids, m))!;
  // On additive data NJ is exact, so every pairwise path must come back.
  for (let i = 0; i < 4; i++)
    for (let j = i + 1; j < 4; j++) {
      const got = patristic(root, ids[i], ids[j])!;
      assert.ok(
        Math.abs(got - m[i][j]) < 1e-9,
        `${ids[i]}-${ids[j]}: wanted ${m[i][j]}, got ${got.toFixed(4)}`,
      );
    }
  console.log('       -> all 6 pairwise distances reproduced exactly');
});

ok('groups the right pairs as siblings', () => {
  const ids = ['A', 'B', 'C', 'D'];
  const m = [
    [0, 5, 7, 8],
    [5, 0, 8, 9],
    [7, 8, 0, 9],
    [8, 9, 9, 0],
  ];
  const root = neighbourJoin(inputs(ids), table(ids, m))!;
  // A and B should be each other's closest relatives, likewise C and D.
  const sibs = new Set<string>();
  const walk = (n: NjNode) => {
    if (n.children.length === 2 && n.children.every((c) => c.popId))
      sibs.add(n.children.map((c) => c.popId).sort().join('-'));
    n.children.forEach(walk);
  };
  walk(root);
  assert.ok(sibs.has('A-B'), `A and B not siblings; found ${[...sibs]}`);
});

ok('a fast-drifting taxon does not become an early branch', () => {
  // D sits right beside C in ancestry but carries a big terminal branch, which
  // is exactly the shape drift gives FST. A clock method would read that as an
  // early split and sink D to the root; NJ must put it on D's own branch and
  // leave D paired with C.
  //
  // Four taxa, not three: an unrooted three-taxon tree is a star, so there is
  // no interior branch for drift to be mistaken for in the first place.
  const ids = ['A', 'B', 'C', 'D'];
  const drift = 10;
  const m = [
    [0, 1, 6, 6 + drift],
    [1, 0, 6, 6 + drift],
    [6, 6, 0, drift],
    [6 + drift, 6 + drift, drift, 0],
  ];
  const root = neighbourJoin(inputs(ids), table(ids, m))!;
  const leaf = (id: string) => leaves(root).find((l) => l.popId === id)!;
  console.log(
    `       -> terminal branches ` +
      ids.map((i) => `${i} ${leaf(i).length.toFixed(2)}`).join(', '),
  );
  // Assert on path lengths, not on the drawn branch: NJ is unrooted, and
  // rooting at the final join lands the root in the middle of D's branch, so
  // the drift shows up split across two edges. The path is what is invariant.
  const path = (a: string, b: string) => patristic(root, a, b)!;
  console.log(
    `       -> paths C-D ${path('C', 'D').toFixed(2)}, A-D ${path('A', 'D').toFixed(2)}, ` +
      `A-C ${path('A', 'C').toFixed(2)}`,
  );
  // D stays drift away from its own neighbour C, and no further from A than
  // C is plus that same drift: the drift is on D's lineage, nowhere else.
  assert.ok(Math.abs(path('C', 'D') - drift) < 0.5, `C-D path ${path('C', 'D')}`);
  assert.ok(Math.abs(path('A', 'D') - (6 + drift)) < 0.5, `A-D path ${path('A', 'D')}`);
  // C itself must not have absorbed any of it.
  assert.ok(leaf('C').length < 1, `drift leaked onto C (${leaf('C').length})`);
});

ok('handles the degenerate sizes', () => {
  assert.equal(neighbourJoin([], () => 0), null);
  const one = neighbourJoin(inputs(['A']), () => 0)!;
  assert.equal(one.popId, 'A');
  const two = neighbourJoin(inputs(['A', 'B']), table(['A', 'B'], [[0, 4], [4, 0]]))!;
  assert.equal(leaves(two).length, 2);
  assert.ok(Math.abs(patristic(two, 'A', 'B')! - 4) < 1e-9, 'two-taxon distance wrong');
});

ok('never emits a negative branch length', () => {
  // Deliberately non-additive, which is what FST actually is.
  const ids = ['A', 'B', 'C', 'D'];
  const m = [
    [0, 1, 9, 9],
    [1, 0, 9, 9],
    [9, 9, 0, 1],
    [9, 9, 1, 0],
  ];
  const root = neighbourJoin(inputs(ids), table(ids, m))!;
  const walk = (n: NjNode) => {
    assert.ok(n.length >= 0, `negative branch ${n.length} on ${n.name || n.id}`);
    n.children.forEach(walk);
  };
  walk(root);
});

console.log('\nOn the real FST matrix');

const sample = (ids: string[]) => {
  const pops = ids.map((id) => BY_ID.get(id) as Population);
  assert.ok(pops.every(Boolean), 'a test population id is missing from the dataset');
  return {
    taxa: pops.map((p) => ({ id: p.id, name: p.name })),
    d: (a: string, b: string) => fst(BY_ID.get(a) as Population, BY_ID.get(b) as Population),
  };
};

ok('every population comes out as exactly one leaf', () => {
  const taxa = POPULATIONS.map((p) => ({ id: p.id, name: p.name }));
  const root = neighbourJoin(taxa, (a, b) =>
    fst(BY_ID.get(a) as Population, BY_ID.get(b) as Population))!;
  const ls = leaves(root);
  assert.equal(ls.length, POPULATIONS.length, 'leaf count differs from population count');
  assert.equal(new Set(ls.map((l) => l.popId)).size, POPULATIONS.length, 'a leaf is duplicated');
  console.log(`       -> ${ls.length} leaves, tree height ${maxDepth(root).toFixed(4)} FST`);
});

ok('continental groups come out together', () => {
  const { taxa, d } = sample([
    'mod_YORUB', 'mod_MANDI', 'mod_ENGLI', 'mod_GERMN',
    'mod_HANNO', 'mod_JAPAN', 'mod_PAPUA',
  ]);
  const root = neighbourJoin(taxa, d)!;
  // Within-continent pairs must sit closer on the tree than across-continent ones.
  const p = (a: string, b: string) => patristic(root, a, b)!;
  const within = Math.max(p('mod_YORUB', 'mod_MANDI'), p('mod_ENGLI', 'mod_GERMN'), p('mod_HANNO', 'mod_JAPAN'));
  const between = Math.min(p('mod_YORUB', 'mod_ENGLI'), p('mod_ENGLI', 'mod_HANNO'), p('mod_YORUB', 'mod_HANNO'));
  console.log(`       -> worst within-continent ${within.toFixed(4)} < best between ${between.toFixed(4)}`);
  assert.ok(within < between, 'a within-continent pair is further apart than a between one');
});

ok('the tree reproduces the real matrix closely', () => {
  // FST is not additive, so this cannot be exact. It should still be good:
  // a tree that badly misrepresents the distances would be misleading to show.
  const ids = [
    'mod_YORUB', 'mod_MANDI', 'mod_CAMBA', 'mod_ENGLI', 'mod_GERMN', 'mod_SARDI',
    'mod_FINSW', 'mod_HANNO', 'mod_JAPAN', 'mod_TELUG', 'mod_PAPUA', 'mod_LEBAN',
  ];
  const { taxa, d } = sample(ids);
  const root = neighbourJoin(taxa, d)!;
  let worst = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < ids.length; i++)
    for (let j = i + 1; j < ids.length; j++) {
      const want = d(ids[i], ids[j]);
      const got = patristic(root, ids[i], ids[j])!;
      const err = Math.abs(got - want) / want;
      worst = Math.max(worst, err);
      sum += err;
      count++;
    }
  const mean = sum / count;
  console.log(`       -> mean error ${(mean * 100).toFixed(1)}%, worst ${(worst * 100).toFixed(1)}%`);
  assert.ok(mean < 0.15, `mean error ${(mean * 100).toFixed(1)}% too high`);
  assert.ok(worst < 0.6, `worst error ${(worst * 100).toFixed(1)}% too high`);
});

ok('known isolates get long terminal branches', () => {
  // These are the populations with the most drift in the dataset, so their own
  // branches should be among the longest. That is the honest reading of FST.
  const ids = [
    'mod_ENGLI', 'mod_GERMN', 'mod_FRANC', 'mod_LOMBA',
    'mod_KALAS', 'mod_ONGEA', 'mod_SAMAR',
  ];
  const { taxa, d } = sample(ids);
  const root = neighbourJoin(taxa, d)!;
  const len = (id: string) => leaves(root).find((l) => l.popId === id)!.length;
  const isolates = ['mod_KALAS', 'mod_ONGEA', 'mod_SAMAR'].map(len);
  const europeans = ['mod_ENGLI', 'mod_GERMN', 'mod_FRANC', 'mod_LOMBA'].map(len);
  console.log(
    `       -> isolates ${isolates.map((v) => v.toFixed(3)).join('/')}, ` +
      `Europeans ${europeans.map((v) => v.toFixed(3)).join('/')}`,
  );
  assert.ok(
    Math.min(...isolates) > Math.max(...europeans),
    'an isolate has a shorter branch than a mainstream European population',
  );
});

console.log(`\n${pass} checks passed\n`);
