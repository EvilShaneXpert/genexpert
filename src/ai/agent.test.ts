/** AI helper: name matching, lookups and the conversation loop. Run: `node src/ai/agent.test.ts`. */
import assert from 'node:assert/strict';
import { GRAMMAR, ask, parse, shorten, unsupported } from './agent.ts';
import type { Message } from './agent.ts';
import { COMMANDS, onScreen, runCommand } from './lookups.ts';
import { findGroup, similar } from './names.ts';
import { useAtlas } from '../store/useAtlas.ts';

let pass = 0;
const ok = (name: string, fn: () => void | Promise<void>) => {
  const fail = (e: unknown) => {
    console.error('  FAIL ' + name + '\n       ' + (e as Error).message);
    process.exitCode = 1;
  };
  try {
    const out = fn();
    const done = () => {
      pass++;
      console.log('  ok   ' + name);
    };
    if (out) return out.then(done, fail);
    done();
  } catch (e) {
    fail(e);
  }
  return undefined;
};

const name = (q: string) => findGroup(q)?.entity.name;

await ok('resolves the words people use for a group', () => {
  assert.equal(name('finns'), 'Finnish (southwest)');
  assert.equal(name('the Sámi people'), 'Sámi');
  assert.equal(name('Bavarians'), 'German (Bavarian)');
  assert.equal(name('china'), 'China');
  assert.equal(name('yamnaya'), 'Yamnaya (Steppe_EMBA)');
  assert.equal(name('Kerala'), 'Malayali');
  assert.equal(name('Māori'), 'Māori');
  // mod_MALAY is Malayali and mod_MALAYS is Malay, so these must not swap.
  assert.equal(name('Malay'), 'Malay');
  assert.equal(name('Malayali'), 'Malayali');
});

await ok('the words left over pick the right branch', () => {
  assert.equal(name('northern german'), 'German (northern)');
  assert.equal(name('southern italians'), 'South Italian (Campanian/Calabrian)');
  assert.equal(name('Cretan Greeks'), 'Greek (Cretan)');
});

await ok('invents nothing for groups the atlas leaves out', () => {
  for (const q of ['Rajput', 'Jatt', 'Ashkenazi Jews', 'Mexicans', 'vikings', 'Turkic'])
    assert.equal(findGroup(q), null, q);
  assert.deepEqual(similar('kalsh'), ['Kalash']);
});

await ok('a partial match is reported as one', () => {
  const m = findGroup('ancient Egyptians')!;
  assert.equal(m.entity.name, 'Egyptian');
  assert.equal(m.exact, false);
  assert.ok(runCommand('profile', ['ancient Egyptians']).text.startsWith('Note: the atlas has no entry called'));
});

await ok('every lookup answers, and says where the figures stand', () => {
  for (const [command, { args, example }] of Object.entries(COMMANDS)) {
    const result = runCommand(command, example ? example.split('; ') : []);
    assert.ok(result.text.length > 3, command);
    assert.equal(result.title.length > 3, true, command);
    const required = args.filter((a) => typeof a !== 'string' || !a.endsWith('?')).length;
    assert.equal(required, example ? example.split('; ').length : 0, command + ' example does not match its arguments');
  }
  assert.match(runCommand('compare', ['Finnish', 'Greek']).text, /0\.0156 \(close\)/);
  assert.match(runCommand('model', ['Punjabi', 'best']).text, /exploratory fit with no statistical test/);
  assert.match(runCommand('profile', ['Yoruba']).text, /same ancestry as Igbo/);
  assert.match(runCommand('profile', ['Breton']).text, /figures for the surrounding region/);
  assert.match(runCommand('rank', ['lactose tolerance', 'most', 'world']).text, /Groups with a published figure: 18/);
  assert.match(runCommand('mydna', []).text, /has not added any DNA yet/);
});

await ok('a lookup that cannot be answered explains itself instead of throwing', () => {
  assert.match(runCommand('profile', ['Atlantis']).text, /no entry for "Atlantis"/);
  assert.match(runCommand('haplogroup', ['zzz']).text, /no figures for haplogroup "zzz"/);
  assert.match(runCommand('model', ['Greek', 'Yamnaya']).text, /at least two different sources/);
  assert.match(runCommand('filter', ['Atlantis']).text, /no region called "Atlantis"/);
  // A branch nobody has typed falls back to the branch above it rather than failing.
  assert.match(runCommand('haplogroup', ['R1b-U106']).text, /wider branch R1b/);
});

await ok('app commands move the app and nothing else', () => {
  runCommand('show', ['Finnish', 'Greek']);
  assert.equal(useAtlas.getState().comparisonA, 'mod_FINSW');
  runCommand('view', ['map']);
  runCommand('highlight', ['steppe']);
  runCommand('filter', ['South Asia']);
  assert.deepEqual([...useAtlas.getState().regions], ['South Asia']);
  assert.match(onScreen(), /map view, comparing Finnish \(southwest\) with Greek \(mainland\)/);
  runCommand('reset', []);
  assert.equal(useAtlas.getState().regions.size, 9);
  assert.equal(useAtlas.getState().activeLayers.size, 0);
});

await ok('reads back what the model wrote, and ignores a half-written line', () => {
  assert.deepEqual(parse('<think>\n\n</think>\n\ncompare: Finns; Greeks'), {
    calls: [{ line: 'compare: Finns; Greeks', name: 'compare', args: ['Finns', 'Greeks'] }],
  });
  assert.deepEqual(parse('ANSWER: Hello'), { answer: 'Hello' });
  // Cut off mid-line, or a word that is not a command: treated as text, not a lookup.
  assert.deepEqual(parse('rank: steppe; mo'), { answer: 'rank: steppe; mo' });
  assert.deepEqual(parse('summarise: Finns'), { answer: 'summarise: Finns' });
});

await ok('the grammar offers the commands it should', () => {
  assert.ok(GRAMMAR.lookups.includes('"compare: "'));
  assert.ok(!GRAMMAR.lookups.includes('"view: "'), 'lookup-only turns must not be able to move the app');
  assert.ok(GRAMMAR.commands.includes('"view: "'));
  assert.ok(GRAMMAR.answer.startsWith('root ::= answer'));
  for (const g of Object.values(GRAMMAR)) assert.ok(g.includes('"ANSWER: " [^\\0]+'));
});

await ok('flags figures the atlas did not supply', () => {
  const given = 'distance 0.0156 and 87% across 59 groups';
  assert.deepEqual(unsupported('It is 0.0156, about 87% of 59 groups, and 3 of them', given), []);
  // Rounding is fine; a figure that is nowhere in the results is not.
  assert.deepEqual(unsupported('roughly 0.016', given), []);
  assert.deepEqual(unsupported('about 42% in 1500 BCE', given), ['42', '1500']);
  assert.deepEqual(unsupported('haplogroup R1b and E-M81 at 87%', given), []);
});

await ok('answers from the results, and only looks up what it needs', async () => {
  const seen: string[][] = [];
  const said = ['compare: Finnish; Greek', 'ANSWER: They are close, at 0.0156.'];
  const reply = await ask('How close are Finns and Greeks?', [], async (messages, grammar) => {
    seen.push([grammar.split('\n')[0], messages.at(-1)!.content]);
    return said[seen.length - 1];
  });
  assert.equal(reply.answer, 'They are close, at 0.0156.');
  assert.deepEqual(reply.looked.map((l) => l.title), ['Compared Finnish (southwest) with Greek (mainland)']);
  assert.deepEqual(reply.unsupported, []);
  // The question names a group, so the first turn can only look something up.
  assert.equal(seen[0][0], 'root ::= calls');
  assert.match(seen[1][1], /RESULTS\n\[compare: Finnish; Greek\]\n/);
  assert.equal(reply.history.at(-1)!.content, said[1], 'the raw reply is kept, so the model can reuse the conversation');
});

await ok('a model that only moves the app does not get to narrate it', async () => {
  const reply = await ask('show me the basques', [], async () => 'show: Basque');
  assert.equal(reply.answer, 'Opened Basque.');
  assert.equal(useAtlas.getState().selectedId, 'mod_BASQU');
  useAtlas.getState().select(null);
});

// A card that gives out mid-answer reported a WebAssembly message to the visitor, so the words
// it maps to, and the engine being thrown away, are both checked.
await ok('a card that drops the model is explained in plain words', async () => {
  const { FATAL, adviceFor } = await import('./engine.ts');
  const real = 'Cannot pass deleted object as a pointer of type GrammarMatcher';
  assert.ok(FATAL.test(real), 'the error that ends a model must count as fatal');
  assert.ok(FATAL.test('Device was lost'));
  assert.ok(!FATAL.test('Failed to fetch'), 'a failed download is not fatal: the engine can be kept');
  const said = adviceFor(real) ?? '';
  assert.ok(/graphics memory/.test(said) && !/GrammarMatcher|deleted/.test(said), 'no WebAssembly wording: ' + said);
  assert.equal(adviceFor('something else entirely'), null);
});

// Deleting a download is the one engine path that runs without a graphics card, so it is checked here.
await ok('deleting a download clears every file of that model', async () => {
  const files = new Map<string, Set<string>>();
  const fake = {
    open: async (name: string) => {
      const held = files.get(name)!;
      return {
        keys: async () => [...held].map((url) => ({ url })),
        delete: async (r: { url: string }) => held.delete(r.url),
        match: async (url: string) => (held.has(url) ? {} : undefined),
      };
    },
  };
  (globalThis as { caches?: unknown }).caches = fake;
  const { MODELS, isDownloaded, removeDownload } = await import('./engine.ts');
  const base = 'https://huggingface.co/mlc-ai/' + MODELS[0].id + '-q4f16_1-MLC/resolve/' + MODELS[0].f16.revision + '/';
  files.set('webllm/model', new Set([base + 'tensor-cache.json', base + 'params_shard_0.bin', 'https://example.com/other.bin']));
  files.set('webllm/config', new Set([base + 'mlc-chat-config.json']));
  files.set('webllm/wasm', new Set(['https://raw.githubusercontent.com/keep/me.wasm']));
  assert.equal(await isDownloaded(MODELS[0], true), true);
  await removeDownload(MODELS[0], true);
  assert.equal(await isDownloaded(MODELS[0], true), false, 'the file that marks a model downloaded must go');
  assert.equal(files.get('webllm/model')!.size, 1, 'other files stay');
  assert.equal(files.get('webllm/config')!.size, 0);
});

await ok('runs a repeated command once', async () => {
  const reply = await ask('tell me about finns', [], async (_m, grammar) =>
    grammar.startsWith('root ::= answer') ? 'ANSWER: ok' : 'profile: Finnish\nprofile: Finnish\ncompare: Finnish; Greek',
  );
  assert.deepEqual(reply.looked.map((l) => l.title), ['Looked up Finnish (southwest)', 'Compared Finnish (southwest) with Greek (mainland)']);
});

await ok('stops looking things up and answers in the end', async () => {
  let turns = 0;
  const reply = await ask('tell me about finns', [], async (_m, grammar) => {
    turns++;
    return grammar.startsWith('root ::= answer') ? 'ANSWER: Done.' : 'profile: Finnish';
  });
  // Repeating a lookup is treated as stuck, so it has to answer on the next turn.
  assert.equal(turns, 3);
  assert.equal(reply.answer, 'Done.');
  assert.equal(reply.looked.length, 1);
});

await ok('keeps the last two exchanges when the conversation gets long', () => {
  const history: Message[] = [{ role: 'system', content: 'S' }];
  for (const q of ['one', 'two', 'three'])
    history.push(
      { role: 'user', content: `On screen: x.\nVisitor: ${q}` },
      { role: 'assistant', content: 'profile: Finnish' },
      { role: 'user', content: 'RESULTS' },
      { role: 'assistant', content: `ANSWER: ${q} answered` },
    );
  assert.deepEqual(shorten(history).map((m) => m.content), [
    'S',
    'On screen: x.\nVisitor: two',
    'ANSWER: two answered',
    'On screen: x.\nVisitor: three',
    'ANSWER: three answered',
  ]);
});

console.log(`\n${pass} checks passed`);
