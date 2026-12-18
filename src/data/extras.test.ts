/** Geography and haplogroup checks: `node src/data/extras.test.ts`. */
import assert from 'node:assert/strict';
import { LOCATIONS, NO_LOCATION, locationOf } from './geography.ts';
import { HAPLOGROUP_COVERAGE, HAPLOGROUP_SURVEYED, bottleneckOf, haplogroupsOf } from './haplogroups.ts';
import { TOURS } from './tours.ts';
import { TRAIT_COVERAGE, traitsOf } from './traits.ts';
import { POPULATIONS, BY_ID, ANCESTRY_LAYERS } from './index.ts';
import { MODERN_POPULATIONS } from './modernPopulations.ts';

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

console.log('Geography');
ok('every population is either placed or explained', () => {
  const missing = POPULATIONS.filter((p) => !LOCATIONS[p.id] && !NO_LOCATION[p.id]);
  console.log(`       -> ${Object.keys(LOCATIONS).length} placed, ${Object.keys(NO_LOCATION).length} explained`);
  assert.equal(missing.length, 0, `unplaced and unexplained: ${missing.map((p) => p.name).join(', ')}`);
});
ok('no location belongs to a population that does not exist', () => {
  const orphans = Object.keys(LOCATIONS).filter((id) => !BY_ID.has(id));
  assert.equal(orphans.length, 0, `orphan ids: ${orphans.join(', ')}`);
});
ok('every coordinate is on the globe', () => {
  for (const [id, [lat, lon]] of Object.entries(LOCATIONS)) {
    assert.ok(lat >= -90 && lat <= 90, `${id} latitude ${lat}`);
    assert.ok(lon >= -180 && lon <= 180, `${id} longitude ${lon}`);
  }
});
ok('the ghost lineages are the ones without a location', () => {
  // Basal Eurasian and AASI are inferred, never sampled, so they cannot be placed.
  assert.deepEqual(Object.keys(NO_LOCATION).sort(), ['anc_AASI', 'anc_BEU']);
  for (const id of Object.keys(NO_LOCATION)) assert.equal(locationOf(id), null);
});
ok('populations sit in the right hemisphere', () => {
  // A cheap guard against a transposed or sign-flipped pair.
  const checks: Array<[string, (lat: number, lon: number) => boolean, string]> = [
    ['mod_IRISH', (la, lo) => la > 50 && lo < 0, 'north-west Europe'],
    ['mod_MAORI', (la, lo) => la < -30 && lo > 160, 'south-west Pacific'],
    ['mod_QUECH', (la, lo) => la < 0 && lo < -60, 'western South America'],
    ['mod_YORUB', (la, lo) => la > 0 && la < 15 && lo > -5 && lo < 10, 'West Africa'],
    ['mod_JAPAN', (la, lo) => la > 30 && lo > 125, 'East Asia'],
    ['mod_JUHOA', (la, lo) => la < -15 && lo > 15, 'southern Africa'],
    ['anc_USR', (la, lo) => la > 60 && lo < -140, 'interior Alaska'],
  ];
  for (const [id, fn, where] of checks) {
    const loc = LOCATIONS[id];
    assert.ok(loc, `${id} has no location`);
    assert.ok(fn(loc[0], loc[1]), `${id} at ${loc} is not in ${where}`);
  }
});
console.log('\nHaplogroups');
ok('every profile names a real population', () => {
  console.log(`       -> ${HAPLOGROUP_COVERAGE} of ${MODERN_POPULATIONS.length} modern populations have a profile`);
  for (const p of POPULATIONS) {
    const h = haplogroupsOf(p.id);
    if (h) assert.ok(p.kind === 'modern', `${p.name} is ancient but has a survey profile`);
  }
});
ok('frequencies are plausible', () => {
  for (const p of MODERN_POPULATIONS) {
    const h = haplogroupsOf(p.id);
    if (!h) continue;
    for (const side of [h.y, h.mt]) {
      let total = 0;
      for (const g of side) {
        if (g.percent === undefined) continue;
        assert.ok(g.percent > 0 && g.percent <= 100, `${p.name}: ${g.name} at ${g.percent}%`);
        total += g.percent;
      }
      // Listed lineages are the main ones, so they must not exceed the whole.
      assert.ok(total <= 100.5, `${p.name}: listed frequencies total ${total}%`);
    }
  }
});
ok('a regional pattern is never passed off as a survey', () => {
  // Every entry declares which it is, and the split must be a real one: if
  // everything claimed to be surveyed, the label would carry no information.
  const regional = MODERN_POPULATIONS.filter((p) => haplogroupsOf(p.id)?.confidence === 'regional');
  console.log(`       -> ${HAPLOGROUP_SURVEYED} surveyed, ${regional.length} marked regional`);
  assert.equal(HAPLOGROUP_SURVEYED + regional.length, HAPLOGROUP_COVERAGE);
  assert.ok(regional.length > 20, 'implausibly few entries admit to being regional');
  assert.ok(HAPLOGROUP_SURVEYED > 50, 'expected a substantial surveyed core');
  for (const p of MODERN_POPULATIONS) {
    const h = haplogroupsOf(p.id);
    if (h) assert.ok(['surveyed', 'regional'].includes(h.confidence), `${p.name}: ${h.confidence}`);
  }
});
ok('the groups least like their region are not quietly regional', () => {
  // These are endogamous or isolated enough that a regional average would be
  // actively wrong, so each must rest on a survey of its own.
  for (const id of ['mod_SAMAR', 'mod_DRUZE', 'mod_PARSI', 'mod_KALAS', 'mod_ONGEA', 'mod_AINUU', 'mod_JUHOA', 'mod_YAKUT'])
    assert.equal(haplogroupsOf(id)?.confidence, 'surveyed', `${id} rests on a regional pattern`);
});
ok('the documented extremes read as extreme', () => {
  // Each of these is a published, well-known near-fixation.
  const fixed: Array<[string, 'y' | 'mt', number]> = [
    ['mod_YAKUT', 'y', 80],
    ['mod_NGANA', 'y', 85],
    ['mod_SAMOA', 'mt', 90],
    ['mod_ONGEA', 'y', 95],
    ['mod_AINUU', 'y', 80],
  ];
  for (const [id, side, floor] of fixed) {
    const h = haplogroupsOf(id);
    assert.ok(h, `${id} missing`);
    const top = h![side][0];
    assert.ok((top.percent ?? 0) >= floor, `${id} ${side} top is ${top.percent}%, expected >= ${floor}%`);
  }
});

console.log('\nFounder-effect bands');
ok('bands follow drift, and the known isolates land high', () => {
  const all = MODERN_POPULATIONS.map((p) => p.drift);
  const check = (id: string, bands: string[]) => {
    const p = MODERN_POPULATIONS.find((x) => x.id === id)!;
    const b = bottleneckOf(p.drift, all);
    console.log(`       -> ${p.name}: ${b.band} (${Math.round(b.percentile * 100)}th pct)`);
    assert.ok(bands.includes(b.band), `${p.name} read as ${b.band}`);
  };
  check('mod_SURUI', ['extreme']);
  check('mod_KARIT', ['extreme']);
  check('mod_ONGEA', ['extreme']);
  check('mod_SAMAR', ['strong', 'extreme']);
  check('mod_KALAS', ['strong', 'extreme']);
  check('mod_YORUB', ['minimal']);
  check('mod_HANNO', ['minimal']);
});
ok('percentile is monotone in drift', () => {
  const all = MODERN_POPULATIONS.map((p) => p.drift);
  const sorted = [...MODERN_POPULATIONS].sort((a, b) => a.drift - b.drift);
  let last = -1;
  for (const p of sorted) {
    const pc = bottleneckOf(p.drift, all).percentile;
    assert.ok(pc >= last - 1e-9, `${p.name} percentile went backwards`);
    last = pc;
  }
});
ok('percentile stays inside 0..1', () => {
  const all = MODERN_POPULATIONS.map((p) => p.drift);
  for (const p of MODERN_POPULATIONS) {
    const pc = bottleneckOf(p.drift, all).percentile;
    assert.ok(pc >= 0 && pc <= 1, `${p.name} percentile ${pc}`);
  }
});

console.log('\nTours and traits');

ok('every tour step points at a population that exists', () => {
  const layers = new Set(ANCESTRY_LAYERS.map((l) => l.name));
  let steps = 0;
  for (const t of TOURS)
    for (const st of t.steps) {
      steps++;
      assert.ok(BY_ID.has(st.focus), `${t.id}/"${st.title}" focuses missing ${st.focus}`);
      for (const l of st.layers ?? [])
        assert.ok(layers.has(l), `${t.id}/"${st.title}" names missing layer ${l}`);
    }
  console.log(`       -> ${TOURS.length} tours, ${steps} steps, all resolve`);
  assert.equal(TOURS.length, 4);
});

ok('every trait row attaches to a real population', () => {
  let covered = 0;
  for (const p of POPULATIONS) if (traitsOf(p.id)) covered++;
  console.log(`       -> ${covered} populations carry published trait data`);
  assert.equal(covered, TRAIT_COVERAGE, 'a trait row names a population that does not exist');
});

ok('trait frequencies are percentages', () => {
  for (const p of POPULATIONS) {
    const prof = traitsOf(p.id);
    if (!prof) continue;
    for (const e of prof.entries) {
      assert.ok(e.pct >= 0 && e.pct <= 100, `${p.id} ${e.meta.key} is ${e.pct}`);
      assert.ok(Number.isInteger(e.pct), `${p.id} ${e.meta.key} is not whole`);
    }
  }
});

ok('the atlas does not pretend to wide trait coverage', () => {
  // The point of the card is that most populations have no published data.
  // If this ever covers most of them, something has been invented.
  const share = TRAIT_COVERAGE / POPULATIONS.length;
  console.log(`       -> covers ${(share * 100).toFixed(0)}% of populations, by design`);
  assert.ok(share < 0.3, `coverage jumped to ${share}`);
});

console.log(`\n${pass} checks passed\n`);
