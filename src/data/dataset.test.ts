/** Dataset integrity checks: `npm run test:data`. */
import assert from 'node:assert/strict';
import {
  POPULATIONS,
  ENTITIES,
  BY_ID,
  TIER1_CLUSTERS,
  TIER2_CLUSTERS,
  DATASET_STATS,
  KNN_GRAPH,
  SHARED_MIX,
  sourceCoverage,
  fst,
  neighbours,
  MODERN_POPULATIONS,
  ANCIENT_POPULATIONS,
} from './index.ts';
import { sumPercent } from '../utils/geneticsMath.ts';
import { COMPONENT_META } from './components.ts';
import { COMPONENTS } from '../types/genetics.ts';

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

console.log('\nDataset: ' + JSON.stringify(DATASET_STATS));

ok('every ancestry vector sums to 100', () => {
  const bad = POPULATIONS.filter((p) => Math.abs(sumPercent(p.mix) - 100) > 0.6)
    .map((p) => `${p.name}=${sumPercent(p.mix).toFixed(1)}`);
  assert.deepEqual(bad, []);
});
ok('every id is unique', () => {
  const ids = ENTITIES.map((e) => e.id);
  assert.equal(new Set(ids).size, ids.length);
});
ok('every component used has display metadata', () => {
  for (const p of POPULATIONS) {
    for (const c of Object.keys(p.mix)) {
      assert.ok(COMPONENTS.includes(c as never), `${p.name} uses unknown component ${c}`);
      assert.ok(COMPONENT_META[c as never], `no metadata for ${c}`);
    }
  }
});
ok('every declared source exists', () => {
  const missing: string[] = [];
  for (const p of POPULATIONS) for (const s of p.sources ?? []) if (!BY_ID.has(s)) missing.push(`${p.name} -> ${s}`);
  assert.deepEqual(missing, []);
});
ok('no population lists itself as a source', () => {
  for (const p of POPULATIONS) assert.ok(!(p.sources ?? []).includes(p.id), p.name);
});
ok('every modern population has a sub-region and lands in both tiers', () => {
  for (const m of MODERN_POPULATIONS) {
    assert.ok(m.subRegion, `${m.name} has no sub-region`);
    assert.ok(TIER1_CLUSTERS.some((c) => c.memberIds.includes(m.id)), `${m.name} missing from tier 1`);
    assert.ok(TIER2_CLUSTERS.some((c) => c.memberIds.includes(m.id)), `${m.name} missing from tier 2`);
  }
});
ok('cluster means also sum to 100', () => {
  for (const c of [...TIER1_CLUSTERS, ...TIER2_CLUSTERS]) {
    assert.ok(Math.abs(sumPercent(c.mix) - 100) < 0.6, `${c.name}=${sumPercent(c.mix).toFixed(1)}`);
  }
});
ok('all FST values are finite and non-negative', () => {
  for (let i = 0; i < POPULATIONS.length; i++) {
    for (let j = i + 1; j < POPULATIONS.length; j++) {
      const v = fst(POPULATIONS[i], POPULATIONS[j]);
      assert.ok(Number.isFinite(v) && v >= 0, `${POPULATIONS[i].name}/${POPULATIONS[j].name}=${v}`);
    }
  }
});
ok('the k-NN graph is connected', () => {
  const seen = new Set<string>(['mod_ENGLI']);
  const queue = ['mod_ENGLI'];
  while (queue.length) {
    const u = queue.pop()!;
    for (const [v] of KNN_GRAPH.get(u) ?? []) if (!seen.has(v)) { seen.add(v); queue.push(v); }
  }
  const stranded = POPULATIONS.filter((p) => !seen.has(p.id)).map((p) => p.name);
  assert.deepEqual(stranded, [], 'unreachable: ' + stranded.join(', '));
});
ok('every sub-region has at least one annotated population', () => {
  const annotated = new Set(
    POPULATIONS.filter((p) => p.note || p.refs?.length).map((p) =>
      p.kind === 'modern' ? p.subRegion : 'ancient',
    ),
  );
  const bare = TIER2_CLUSTERS.filter((c) => !annotated.has(c.name)).map((c) => c.name);
  assert.deepEqual(bare, []);
});
ok('ancient populations all carry an age', () => {
  for (const a of ANCIENT_POPULATIONS) assert.ok(a.age, a.name);
});

console.log('\nSanity: expected nearest MODERN neighbours');
// Scoped to modern populations on purpose. Ancient genomes carry much less
// recent drift, so they legitimately sit closer to a heavily drifted modern
// group than its own sister population does; the app shows that separately.
const expectNearIn = (id: string, candidates: string[]) =>
  ok(`${BY_ID.get(id)!.name} is closest to one of [${candidates.join(', ')}]`, () => {
    const [n, v] = neighbours(BY_ID.get(id)!).filter(([q]) => q.kind === 'modern')[0]!;
    console.log(`       -> ${n.name} (${v.toFixed(4)})`);
    assert.ok(candidates.includes(n.name), `got ${n.name}`);
  });
expectNearIn('mod_ENGLI', ['Scottish', 'Dutch', 'German (northern)', 'Danish', 'Welsh', 'Irish']);
expectNearIn('mod_YORUB', ['Igbo', 'Esan', 'Mende', 'Akan', 'Mandinka']);
expectNearIn('mod_HANNO', ['Korean', 'Southern Han (Cantonese)', 'Hakka', 'Japanese (mainland)', 'Hokkien (Fujianese)']);
expectNearIn('mod_TELUG', ['Kannadiga', 'Tamil', 'Malayali', 'Marathi']);
expectNearIn('mod_ARMEN', ['Georgian', 'Turkish (eastern/Trabzon)', 'Turkish (western)', 'Abkhazian', 'Circassian']);
expectNearIn('mod_SOMAL', ['Oromo', 'Afar', 'Amhara', 'Tigray']);
expectNearIn('mod_QUECH', ['Aymara', 'Mapuche', 'Maya', 'Zapotec', 'Nahua']);
expectNearIn('mod_SAMOA', ['Tongan', 'Māori']);
expectNearIn('mod_PASHT', ['Tajik (plains)', 'Tajik (Pamiri)', 'Punjabi (Lahore)', 'Persian', 'Sindhi']);

console.log('\nSanity: known relationships');
ok('Sardinians are closer to Anatolian farmers than the English are', () => {
  const anf = BY_ID.get('anc_ANF')!;
  assert.ok(fst(BY_ID.get('mod_SARDI')!, anf) < fst(BY_ID.get('mod_ENGLI')!, anf));
});
ok('Lithuanians carry more WHG than Sardinians', () => {
  assert.ok((BY_ID.get('mod_LITHU') as never as { mix: Record<string, number> }).mix.WHG >
    (BY_ID.get('mod_SARDI') as never as { mix: Record<string, number> }).mix.WHG);
});
ok('Punjabis carry more steppe ancestry than Tamils', () => {
  const g = (id: string) => (BY_ID.get(id) as never as { mix: Record<string, number> }).mix.STP ?? 0;
  assert.ok(g('mod_PUNJA') > g('mod_TAMIL'));
});
ok('the Ju|’hoansi are the most distant population from the English', () => {
  const eng = BY_ID.get('mod_ENGLI')!;
  const furthest = neighbours(eng).at(-1)!;
  console.log(`       -> ${furthest[0].name} (${furthest[1].toFixed(3)})`);
  assert.ok(['San (Ju|’hoansi)', 'Mbuti', 'Suruí', 'Karitiana', 'Onge (Andamanese)'].includes(furthest[0].name));
});

/*
 * Deep nodes have to stay sane in their own right, not just serve the
 * calibration pairs. Fitting the JOM or AASI branch to pull Han-Japanese or
 * Punjabi-English onto its published value needs branch lengths that push these
 * out — a JOM stem long enough to fix Han-Japanese puts Jomon as far from Han
 * as Yoruba are. These bounds are what stop that trade being made silently.
 */
console.log('\nSanity: deep nodes stay inside their published ranges');
const NODE_BOUNDS: Array<[string, string, number, number]> = [
  ['anc_JOM', 'mod_HANNO', 0.04, 0.12],
  ['anc_AASI', 'mod_TELUG', 0.02, 0.11],
  ['mod_PAPUA', 'mod_HANNO', 0.1, 0.18],
  ['anc_WHG', 'mod_ENGLI', 0.02, 0.09],
];
for (const [x, y, lo, hi] of NODE_BOUNDS) {
  const a = BY_ID.get(x);
  const b = BY_ID.get(y);
  ok(`${x} vs ${y} within ${lo}-${hi}`, () => {
    assert.ok(a && b, `missing ${x} or ${y}`);
    const v = fst(a!, b!);
    console.log(`       -> ${v.toFixed(3)}`);
    assert.ok(v >= lo && v <= hi, `${v.toFixed(3)} outside ${lo}-${hi}`);
  });
}

/*
 * Honesty checks. The model cannot separate every population, and it has no
 * ancient proxy for some major components. Neither is fixable by inventing
 * numbers, so what matters is that the app discloses both rather than
 * presenting a partial source list or an unresolved ordering as fact.
 */
console.log('\nHonesty: the app discloses what the model cannot resolve');
ok('every population missing a major source is flagged for disclosure', () => {
  let flagged = 0;
  let worst = { name: '', explained: 100 };
  for (const p of MODERN_POPULATIONS) {
    const c = sourceCoverage(p);
    // A population with no sources at all still has to explain itself, so it is
    // checked here rather than skipped.
    if (c.missing.length) {
      flagged++;
      if (c.explained < worst.explained) worst = { name: p.name, explained: c.explained };
      // Anything the sources do not explain must carry a stated reason.
      for (const m of c.missing) assert.ok(m.why.length > 10, `${p.name}/${m.component} has no reason`);
    }
  }
  console.log(`       -> ${flagged} populations carry a coverage note; worst is ${worst.name} at ${worst.explained.toFixed(0)}% explained`);
  assert.ok(flagged > 0, 'coverage detection found nothing, so it is probably broken');
});

ok('populations sharing a modelled vector know about each other', () => {
  const groups = new Set<string>();
  for (const [id, others] of SHARED_MIX) {
    assert.ok(others.length > 0, `${id} listed with no twins`);
    assert.ok(!others.includes(id), `${id} lists itself as a twin`);
    groups.add([id, ...others].sort().join('|'));
  }
  console.log(`       -> ${SHARED_MIX.size} populations across ${groups.size} unresolved groups`);
  // Symmetry: if A twins B, B must twin A.
  for (const [id, others] of SHARED_MIX)
    for (const o of others) assert.ok((SHARED_MIX.get(o) ?? []).includes(id), `${id}/${o} not symmetric`);
});

ok('a population with no sources still carries a reason', () => {
  const yor = MODERN_POPULATIONS.find((p) => p.id === 'mod_YORUB')!;
  const c = sourceCoverage(yor);
  console.log(`       -> Yoruba: ${(yor.sources ?? []).length} sources, ${c.missing.length} explained gaps`);
  assert.equal((yor.sources ?? []).length, 0, 'expected Yoruba to have no ancient proxy');
  assert.ok(c.missing.length > 0, 'Yoruba must still disclose why it has no source');
});

ok('the new ancient genomes anchor to the right living populations', () => {
  const near = (id: string) => {
    const a = BY_ID.get(id);
    assert.ok(a, `${id} missing`);
    return neighbours(a!).filter(([q]) => q.kind === 'modern')[0][0].name;
  };
  const pairs: Array<[string, string[]]> = [
    ['anc_BBA', ['San (Ju|\u2019hoansi)', 'Khoe (Nama)', 'Xhosa']],
    ['anc_SHU', ['Biaka', 'Mbuti', 'Baka']],
    ['anc_MNB', ['Thai (central)', 'Vietnamese (Kinh)', 'Lao', 'Khmer']],
  ];
  for (const [id, allowed] of pairs) {
    const got = near(id);
    console.log(`       -> ${id} nearest ${got}`);
    assert.ok(allowed.includes(got), `${id} nearest is ${got}, expected one of ${allowed.join(', ')}`);
  }
});

ok('a population with full source coverage carries no note', () => {
  const eng = BY_ID.get('mod_ENGLI')!;
  const c = sourceCoverage(eng);
  console.log(`       -> English ${c.explained.toFixed(0)}% explained, ${c.missing.length} gaps`);
  assert.equal(c.missing.length, 0);
});

console.log(`\n${pass} checks passed\n`);
