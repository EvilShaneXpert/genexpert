/** Map geometry checks: `node src/utils/mapGeo.test.ts`. */
import assert from 'node:assert/strict';
import { angularDistance, greatCircle, spiderfy } from './mapGeo.ts';
import type { Marker } from './mapGeo.ts';
import { LOCATIONS } from '../data/geography.ts';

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

console.log('Great circles');
ok('starts and ends where it was told to', () => {
  const a: [number, number] = [-0.12, 51.5];
  const b: [number, number] = [139.7, 35.7];
  const arc = greatCircle(a, b, 32);
  assert.equal(arc.length, 33);
  for (const i of [0, 1]) {
    assert.ok(Math.abs(arc[0][i] - a[i]) < 1e-9, 'start moved');
    assert.ok(Math.abs(arc[32][i] - b[i]) < 1e-9, 'end moved');
  }
});
ok('London to Tokyo bends north over the pole', () => {
  // The whole reason for drawing geodesics: the midpoint is far north of
  // either endpoint, which a straight line on a flat map never shows.
  const arc = greatCircle([-0.12, 51.5], [139.7, 35.7], 32);
  const mid = arc[16];
  console.log(`       -> midpoint at ${mid[1].toFixed(1)}N, endpoints 51.5N and 35.7N`);
  assert.ok(mid[1] > 60, `midpoint latitude ${mid[1]} should be far north`);
});
ok('every sampled point is a real coordinate', () => {
  const arc = greatCircle([-70, -30], [120, 40], 64);
  for (const [lon, lat] of arc) {
    assert.ok(Number.isFinite(lon) && Number.isFinite(lat), 'non-finite point');
    assert.ok(lat >= -90 && lat <= 90, `latitude ${lat}`);
    assert.ok(lon >= -180.001 && lon <= 180.001, `longitude ${lon}`);
  }
});
ok('angular distance matches known separations', () => {
  // London to Tokyo is about 9,560 km, which is 86 degrees of arc.
  const d = angularDistance([-0.12, 51.5], [139.7, 35.7]);
  console.log(`       -> London/Tokyo ${d.toFixed(1)} degrees`);
  assert.ok(Math.abs(d - 86) < 2, `got ${d}`);
  assert.ok(angularDistance([10, 10], [10, 10]) < 1e-9, 'a point is not distant from itself');
  assert.ok(Math.abs(angularDistance([0, 0], [0, 90]) - 90) < 1e-6, 'equator to pole is 90');
});

console.log('\nSpiderfy');
const mk = (id: string, sx: number, sy: number): Marker => ({ id, sx, sy });

ok('leaves separated markers exactly where they are', () => {
  const out = spiderfy([mk('a', 10, 10), mk('b', 200, 200), mk('c', 400, 90)]);
  for (const p of out) {
    assert.equal(p.fanned, false);
    assert.equal(p.groupSize, 1);
    assert.equal(p.x, p.ax);
    assert.equal(p.y, p.ay);
  }
});
ok('fans a pile into a ring and keeps the true anchor', () => {
  const pile = [mk('a', 100, 100), mk('b', 102, 101), mk('c', 99, 103), mk('d', 101, 99)];
  const out = spiderfy(pile);
  assert.ok(out.every((p) => p.fanned), 'everyone should move');
  assert.ok(out.every((p) => p.groupSize === 4), 'group size should be 4');
  for (const p of out) {
    const src = pile.find((m) => m.id === p.id)!;
    assert.equal(p.ax, src.sx, 'anchor must stay on the real spot');
    assert.equal(p.ay, src.sy);
  }
  // No two ring members may land on top of each other.
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const d = Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y);
      assert.ok(d > 8, `ring members ${out[i].id}/${out[j].id} only ${d.toFixed(1)}px apart`);
    }
});
ok('the ring grows so a big pile still separates', () => {
  const many = Array.from({ length: 12 }, (_, i) => mk(`p${i}`, 300 + (i % 3), 300 + (i % 4)));
  const out = spiderfy(many);
  let worst = Infinity;
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++)
      worst = Math.min(worst, Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y));
  console.log(`       -> 12 markers, closest pair ${worst.toFixed(1)}px apart`);
  assert.ok(worst > 8, `closest pair only ${worst.toFixed(1)}px`);
});
ok('is stable: the same input always gives the same ring', () => {
  const pile = [mk('c', 50, 50), mk('a', 51, 50), mk('b', 50, 51)];
  const first = spiderfy(pile);
  const shuffled = [pile[2], pile[0], pile[1]];
  const second = spiderfy(shuffled);
  for (const p of first) {
    const q = second.find((x) => x.id === p.id)!;
    assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9, `${p.id} moved between runs`);
  }
});
ok('a chain of touching markers is one pile, not several', () => {
  // Single linkage: a-b touch, b-c touch, a-c do not. All three are one pile.
  const out = spiderfy([mk('a', 0, 0), mk('b', 10, 0), mk('c', 20, 0)], { radius: 12 });
  assert.ok(out.every((p) => p.groupSize === 3), `group sizes ${out.map((p) => p.groupSize)}`);
});
ok('handles an empty list and a single marker', () => {
  assert.deepEqual(spiderfy([]), []);
  const one = spiderfy([mk('solo', 5, 5)]);
  assert.equal(one.length, 1);
  assert.equal(one[0].fanned, false);
});

console.log('\nReal clusters in the dataset');
ok('the Levantine communities actually need fanning', () => {
  // These sit within a degree or two of each other, so at any usable zoom they
  // land on the same pixel without this pass.
  const ids = ['mod_LEBAN', 'mod_SYRIA', 'mod_PALES', 'mod_JORDA', 'mod_DRUZE', 'mod_SAMAR'];
  const scale = 6; // pixels per degree, roughly a continent-level zoom
  const markers = ids.map((id) =>
    mk(id, LOCATIONS[id][1] * scale, -LOCATIONS[id][0] * scale),
  );
  const out = spiderfy(markers);
  const fanned = out.filter((p) => p.fanned).length;
  console.log(`       -> ${fanned} of ${ids.length} Levantine groups fanned out`);
  assert.ok(fanned >= 4, `only ${fanned} fanned`);
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++)
      assert.ok(
        Math.hypot(out[i].x - out[j].x, out[i].y - out[j].y) > 8,
        'Levantine markers still overlap after fanning',
      );
});
ok('the Dravidian groups separate too', () => {
  const ids = ['mod_TELUG', 'mod_TAMIL', 'mod_KANNA', 'mod_MALAY', 'mod_IRULA', 'mod_PANIY', 'mod_CHENC'];
  const scale = 6;
  const out = spiderfy(ids.map((id) => mk(id, LOCATIONS[id][1] * scale, -LOCATIONS[id][0] * scale)));
  const fanned = out.filter((p) => p.fanned).length;
  console.log(`       -> ${fanned} of ${ids.length} South Indian groups fanned out`);
  assert.ok(fanned >= 4, `only ${fanned} fanned`);
});
ok('zooming in eventually separates everyone without fanning', () => {
  // At a high enough zoom the real positions are far enough apart on their own.
  const ids = ['mod_LEBAN', 'mod_SYRIA', 'mod_PALES', 'mod_JORDA', 'mod_DRUZE', 'mod_SAMAR'];
  const scale = 400;
  const out = spiderfy(ids.map((id) => mk(id, LOCATIONS[id][1] * scale, -LOCATIONS[id][0] * scale)));
  const fanned = out.filter((p) => p.fanned).length;
  console.log(`       -> at high zoom, ${fanned} still need fanning`);
  assert.equal(fanned, 0, 'nothing should need fanning once zoomed right in');
});

console.log(`\n${pass} checks passed\n`);
