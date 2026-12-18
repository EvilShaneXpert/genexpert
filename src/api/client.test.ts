/**
 * API client checks: `node src/api/client.test.ts`
 *
 * Runs a stub server on a spare port rather than mocking fetch, so the request
 * shapes, the error paths and the JSON round-trip are all exercised for real.
 * The backend itself is R and cannot run here; this covers everything on the
 * TypeScript side of the wire.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { ApiError, qpAdm, outgroupF3, f4, health, rScript, verdictOf } from './client.ts';

let pass = 0;
let failed = false;
const ok = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn();
    pass++;
    console.log(`  ok   ${name}`);
  } catch (e) {
    failed = true;
    console.log(`  FAIL ${name}\n       ${(e as Error).message}`);
  }
};

// The client targets a fixed port, so the stub has to own it.
const PORT = 8787;

type Handler = (body: unknown) => { status?: number; json: unknown };
let handler: Handler = () => ({ json: {} });

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (c) => (raw += c));
  req.on('end', () => {
    const body = raw ? JSON.parse(raw) : null;
    const { status = 200, json } = handler(body);
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(json));
  });
});

const WEIGHTS = [
  { left: 'Yamnaya_Samara', weight: 0.42, se: 0.031, z: 13.5 },
  { left: 'Anatolia_N', weight: 0.58, se: 0.031, z: 18.7 },
];

await new Promise<void>((r) => server.listen(PORT, '127.0.0.1', r));

console.log('\nVerdict bands');

await ok('p >= 0.05 passes, 0.01-0.05 is borderline, below fails', () => {
  assert.equal(verdictOf(0.42, true), 'pass');
  assert.equal(verdictOf(0.05, true), 'pass');
  assert.equal(verdictOf(0.03, true), 'borderline');
  assert.equal(verdictOf(0.009, true), 'fail');
});

await ok('an infeasible model fails however good its p-value', () => {
  // A negative weight is not a mixture, so a high p-value does not rescue it.
  assert.equal(verdictOf(0.9, false), 'fail');
  assert.equal(verdictOf(NaN, true), 'fail');
});

console.log('\nLive calls');

await ok('qpAdm returns weights with their standard errors', async () => {
  handler = (body) => {
    const b = body as { target: string; left: string[]; right: string[] };
    assert.equal(b.target, 'Sardinian');
    assert.deepEqual(b.left, ['Yamnaya_Samara', 'Anatolia_N']);
    assert.ok(b.right.length >= 2, 'right set should be sent');
    return {
      json: {
        target: b.target, left: b.left, right: b.right,
        weights: WEIGHTS, n_snps: 412_333, p_value: 0.21,
        feasible: true, passes: true, warnings: [],
        provenance: { aadr: 'v62', admixtools: '2.0.0', f2_cache: 'f2cache' },
      },
    };
  };
  const out = await qpAdm('Sardinian', ['Yamnaya_Samara', 'Anatolia_N'], ['Mbuti.DG', 'Onge.DG']);
  assert.equal(out.weights.length, 2);
  assert.equal(out.weights[0].se, 0.031);
  assert.equal(out.n_snps, 412_333);
  assert.equal(verdictOf(out.p_value, out.feasible), 'pass');
});

await ok('a weight arriving without a standard error is refused', async () => {
  handler = () => ({
    json: {
      target: 'X', left: [], right: [],
      weights: [{ left: 'A', weight: 0.5 }, { left: 'B', weight: 0.5, se: 0.02 }],
      n_snps: 200000, p_value: 0.5, feasible: true, passes: true, warnings: [],
      provenance: { aadr: 'v62', admixtools: '2.0.0', f2_cache: 'c' },
    },
  });
  await assert.rejects(
    () => qpAdm('X', ['A', 'B'], ['R1', 'R2']),
    (e: Error) => e instanceof ApiError && /without a standard error/.test(e.message),
  );
});

await ok('weights with no SNP count behind them are refused', async () => {
  handler = () => ({
    json: {
      target: 'X', left: [], right: [], weights: WEIGHTS,
      n_snps: null, p_value: 0.4, feasible: true, passes: true, warnings: [],
      provenance: { aadr: 'v62', admixtools: '2.0.0', f2_cache: 'c' },
    },
  });
  await assert.rejects(
    () => qpAdm('X', ['A', 'B'], ['R1', 'R2']),
    (e: Error) => /SNP count/.test(e.message),
  );
});

await ok('a server error is surfaced with its message', async () => {
  handler = () => ({ status: 400, json: { error: 'not in the f2 cache: Atlantis' } });
  await assert.rejects(
    () => qpAdm('Atlantis', ['A', 'B'], ['R1', 'R2']),
    (e: Error) => /Atlantis/.test(e.message),
  );
});

await ok('outgroup f3 rows need error bars too', async () => {
  handler = () => ({ json: { results: [{ pop3: 'A', est: 0.3 }] } });
  await assert.rejects(
    () => outgroupF3('Mbuti.DG', 'Sardinian'),
    (e: Error) => /standard error/.test(e.message),
  );
});

await ok('f4 reports significance at |Z| >= 3', async () => {
  handler = () => ({
    json: {
      quadruple: { w: 'W', x: 'X', y: 'Y', z: 'Z' },
      result: [{ est: -0.0021, se: 0.0005, z: -4.2 }],
      significant: true,
      interpretation: 'Excess allele sharing between W and Z (or X and Y).',
      warnings: [],
    },
  });
  const out = await f4('W', 'X', 'Y', 'Z');
  assert.equal(out.significant, true);
  assert.equal(out.result[0].z, -4.2);
});

await ok('health returns null rather than throwing when nothing is listening', async () => {
  await new Promise<void>((r) => server.close(() => r()));
  const h = await health();
  assert.equal(h, null, 'offline health should be null, not an exception');
});

console.log('\nR script export');

await ok('the qpAdm script names the exact populations selected', () => {
  const s = rScript({
    kind: 'qpadm',
    target: 'Sardinian',
    left: ['Yamnaya_Samara', 'Anatolia_N'],
    right: ['Mbuti.DG', 'Onge.DG'],
    aadr: 'v62.0',
  });
  assert.match(s, /library\(admixtools\)/);
  assert.match(s, /target <- "Sardinian"/);
  assert.match(s, /left   <- c\("Yamnaya_Samara", "Anatolia_N"\)/);
  assert.match(s, /right  <- c\("Mbuti\.DG", "Onge\.DG"\)/);
  assert.match(s, /adjust_pseudohaploid = TRUE/);
  assert.match(s, /v62\.0/, 'should record which AADR release');
  assert.match(s, /count_snps/, 'should report the SNP count');
});

await ok('settings carry into the script instead of being hardcoded', () => {
  const s = rScript({
    kind: 'qpadm', target: 'T', left: ['A'], right: ['R1', 'R2'],
    maxmiss: 0.05, blgsize: 0.025, prefix: '/data/v62',
  });
  assert.match(s, /maxmiss = 0\.05/);
  assert.match(s, /blgsize = 0\.025/);
  assert.match(s, /pref <- "\/data\/v62"/);
});

await ok('a population with a quote in its name cannot break the script', () => {
  // Group IDs come from a file we did not write, so they get quoted properly.
  const s = rScript({ kind: 'qpadm', target: 'Ust"Ishim', left: ['A'], right: ['R1', 'R2'] });
  assert.match(s, /target <- "Ust\\"Ishim"/, 'quote should be escaped');
});

await ok('transversions-only adds transitions = FALSE and nothing else changes', () => {
  const base = { kind: 'qpadm' as const, target: 'T', left: ['A'], right: ['R1', 'R2'] };
  const on = rScript(base);
  const off = rScript({ ...base, transitions: false });
  assert.ok(!/transitions = FALSE/.test(on), 'default should keep transitions');
  assert.match(off, /adjust_pseudohaploid = TRUE,\n\s+transitions = FALSE\)/);
  // The one-line difference is the only difference apart from the timestamp.
  const strip = (x: string) => x.replace(/# generated.*\n/, '');
  assert.equal(strip(off).replace(/,\n\s+transitions = FALSE/, ''), strip(on));
});

await ok('f3 and f4 scripts use the right admixtools call', () => {
  const f3 = rScript({ kind: 'f3', outgroup: 'Mbuti.DG', target: 'Sardinian', right: ['A', 'B'] });
  assert.match(f3, /qp3pop\(blocks, pop1 = outgroup, pop2 = target, pop3 = others\)/);
  const q = rScript({ kind: 'f4', quad: ['W', 'X', 'Y', 'Z'] });
  assert.match(q, /res <- f4\(blocks, "W", "X", "Y", "Z"\)/);
  assert.match(q, /\|Z\| >= 3/);
});

console.log(`\n${pass} checks passed\n`);
process.exitCode = failed ? 1 : 0;
