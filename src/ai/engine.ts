/**
 * Runs a small language model on the visitor's own graphics card, through WebLLM.
 *
 * Nothing here loads until the visitor asks for it, because it is a download of a gigabyte or two.
 * After that the model lives in a worker and the questions never leave the computer: the only
 * requests are for the model itself, and they go to jsDelivr, Hugging Face and GitHub.
 *
 * The library is fetched as source, checked against the hash below, and only then run, inside a
 * worker with no access to the page. Pinning it this way is what makes running someone else's code
 * acceptable in a page that otherwise ships as one self-contained file.
 */
import type { Generate, Message } from './agent.ts';

const LIB = 'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.89/lib/index.js';
const LIB_HASH = 'sha384-Ref84b4rj3w459Bs/OGwaU2/d/XWiolN9Bp7MM/4sEPtBCVvkEGEHGmJ5NbiNj/A';
/** The commit that added these compiled libraries, so the URL cannot change under us. */
const LIBS = 'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/146ed9cd4b4062e967b017fd2291f7106b50599f/web-llm-models/v0_2_87/base/';
const TOKENIZER = 'sha384-igR9/MiPCdHa2wRfMgG669isKHEYkl0+nUjYuN+aewjckDzMClaZIO90RSMVdUpy';

/** How much of the conversation the model can hold. Two questions and their results fit in 8k. */
const WINDOW = 8192;

interface Build {
  /** Pinned so the files cannot change after the hashes below were taken. */
  revision: string;
  config: string;
  lib: string;
}

export interface Model {
  name: string;
  /** Qwen3.5, Apache-2.0. Half-precision where the card supports it, else the larger 32-bit build. */
  id: string;
  size: string;
  needsMB: number;
  f16: Build;
  f32: Build;
}

/**
 * Only one model is offered. Qwen3.5-2B was measured answering "where is R1b common?" from steppe
 * percentages, worded as confidently as a right answer, which is worse than no helper at all.
 * shortcut: a smaller model would reach weaker machines; add one only if it survives that test.
 */
export const MODELS: Model[] = [
  {
    name: 'Start the helper',
    id: 'Qwen3.5-4B',
    size: '2.4 GB',
    needsMB: 3868,
    f16: {
      revision: '44b42469f9e192814bfd90440e3b377d89ba7a13',
      config: 'sha384-mY+Jt8Yb3Qk4WXt/pASBneD61ycSXH2z3sJ4DEigtPcT/uQ8pvRyAuOlopjk+mzr',
      lib: 'sha384-rdnmw/J0kRkKlmwTsogXCckIkvLx2CgUfPakihpnC+HBaXk8o8dKJ5NZHTiIN14H',
    },
    f32: {
      revision: 'ce39652c7b493d59331e40ef9c7a87de5a47abe3',
      config: 'sha384-iXApG6YoCRyhgUY9DBs80/A5F3WnoSBW7/Fb+sWR7BxfQ2CV+9PMKkuqn7TJe32O',
      lib: 'sha384-usV+vL9JZOJ2F0cs6XrIWXw8z+ZvFIXRNwZd26teWNYz1CGYi7Ar69En8GwFsTG2',
    },
  },
];

/** Qwen3.5 needs these: its own config carries the wrong end-of-turn tokens, and a 262k window will not fit. */
const OVERRIDES = { context_window_size: WINDOW, max_history_size: 1, conv_config: { stop_token_ids: [248046, 248044] } };

const variant = (model: Model, f16: boolean) => `${model.id}-${f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`;

function record(model: Model, f16: boolean) {
  const id = variant(model, f16);
  const build = f16 ? model.f16 : model.f32;
  return {
    model_id: id,
    model: `https://huggingface.co/mlc-ai/${id}/resolve/${build.revision}/`,
    model_lib: `${LIBS}${variant(model, f16).replace('-MLC', '')}_cs1k-webgpu.wasm`,
    overrides: OVERRIDES,
    integrity: { config: build.config, model_lib: build.lib, tokenizer: { 'tokenizer.json': TOKENIZER } },
  };
}

// --------------------------------------------------------------- the worker

/**
 * Runs inside the worker, after the library's own source. It talks in the four messages below and
 * nothing else, so the library's API stays on that side of the boundary.
 */
const GLUE = `
const engine = new MLCEngine();
engine.setInitProgressCallback((p) => postMessage({ type: 'progress', text: p.text, done: p.progress }));
let app;
onmessage = async ({ data: { id, op, args } }) => {
  try {
    let result;
    if (op === 'load') {
      app = { model_list: [args.record], cacheBackend: 'cache' };
      engine.setAppConfig(app);
      await engine.reload(args.record.model_id, args.opts);
    }
    if (op === 'ask') {
      const stream = await engine.chat.completions.create({ ...args, stream: true });
      let text = '';
      for await (const chunk of stream) {
        const piece = chunk.choices[0]?.delta?.content;
        if (piece) postMessage({ id, type: 'text', text: (text += piece) });
      }
      result = text;
    }
    if (op === 'stop') await engine.interruptGenerate();
    postMessage({ id, type: 'done', result });
  } catch (e) {
    postMessage({ id, type: 'failed', message: String((e && e.message) || e) });
  }
};
postMessage({ type: 'progress', text: 'Starting', done: 0 });`;

export interface Engine {
  generate: Generate;
  /** Cuts the answer short; the text so far still comes back. */
  stop: () => void;
  /** Frees the graphics memory. The download stays for next time. */
  close: () => void;
}

export class AiError extends Error {}

/** What a visitor can be told to do about it, or null when they cannot. */
/** Errors that mean the model is gone: the engine has to be thrown away, not asked again. */
export const FATAL = /device was lost|device lost|DEVICE_HUNG|compatible GPU|deleted object|GrammarMatcher|unreachable/i;

export function adviceFor(message: string): string | null {
  if (/deleted object|GrammarMatcher|unreachable/i.test(message))
    return 'This graphics card could not keep the model running, which usually means too little graphics memory. On a laptop with two graphics chips the browser may be using the weaker one; Windows Graphics settings can point it at the faster card.';
  if (/device was lost|device lost|DEVICE_HUNG|compatible GPU/i.test(message))
    return 'The graphics driver dropped the model. Reload the page to try again.';
  if (/quota|storage|QuotaExceeded/i.test(message))
    return 'There is not enough free storage in this browser for the model. Clear some space and try again.';
  if (/integrity|IntegrityError/i.test(message))
    return 'A downloaded file did not match its expected contents, so it was not used. Try again later.';
  if (/NetworkError|Failed to fetch|network/i.test(message))
    return 'The download was interrupted. Check the connection and try again; finished parts are kept.';
  if (/out of memory|OOM|allocat/i.test(message))
    return 'The graphics card ran out of memory. Close other tabs and programs that use the card, then try again.';
  return null;
}

/** Only what this file touches of WebGPU, so the app needs no extra type package for one call. */
type Gpu = {
  requestAdapter: () => Promise<{ features: { has: (f: string) => boolean }; limits: { maxBufferSize?: number } } | null>;
};

/** Whether this browser can run a model at all, and which build it needs. */
export async function checkGpu(): Promise<{ ok: boolean; f16: boolean; why?: string; maxMB?: number }> {
  if (!('gpu' in navigator)) return { ok: false, f16: false, why: 'This browser has no WebGPU, which the model needs. Chrome, Edge or a recent Safari can run it.' };
  const adapter = await (navigator.gpu as Gpu).requestAdapter().catch(() => null);
  if (!adapter) return { ok: false, f16: false, why: 'No usable graphics card was found. On a laptop this is often a browser setting rather than the hardware.' };
  // WebGPU hides total memory, so this is only the largest single allocation: a hint for the
  // failure message, never a gate — a card that reports little may still run the model.
  const maxMB = adapter.limits.maxBufferSize ? Math.round(adapter.limits.maxBufferSize / 1048576) : undefined;
  return { ok: true, f16: adapter.features.has('shader-f16'), maxMB };
}

/** True when the model is already downloaded, so the visitor is not warned about a download twice. */
/** Where the library keeps a downloaded model. */
const CACHES = ['webllm/model', 'webllm/config', 'webllm/wasm'];

export async function isDownloaded(model: Model, f16: boolean): Promise<boolean> {
  const url = record(model, f16).model + 'tensor-cache.json';
  return (await caches.open('webllm/model').then((c) => c.match(url)).catch(() => undefined)) !== undefined;
}

export async function start(
  model: Model,
  f16: boolean,
  onProgress: (text: string, done: number) => void,
): Promise<Engine> {
  const source = await fetch(LIB, { integrity: LIB_HASH }).then((r) => {
    if (!r.ok) throw new AiError(`Could not fetch the AI library (${r.status}).`);
    return r.text();
  });
  const url = URL.createObjectURL(new Blob([source, '\n', GLUE], { type: 'text/javascript' }));
  const worker = new Worker(url, { type: 'module' });
  URL.revokeObjectURL(url);

  let next = 0;
  const waiting = new Map<number, { ok: (v: string) => void; fail: (e: Error) => void; onText?: (t: string) => void }>();
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress') return onProgress(data.text, data.done);
    const w = waiting.get(data.id);
    if (!w) return;
    if (data.type === 'text') return w.onText?.(data.text);
    waiting.delete(data.id);
    if (data.type === 'done') w.ok(data.result ?? '');
    else w.fail(new AiError(data.message));
  };

  const call = (op: string, args?: unknown, onText?: (t: string) => void) =>
    new Promise<string>((ok, fail) => {
      const id = ++next;
      waiting.set(id, { ok, fail, onText });
      worker.postMessage({ id, op, args });
    });
  // A worker that cannot even start leaves every call hanging, so turn that into the first failure.
  worker.onerror = (e) => {
    const error = new AiError(e.message || 'The AI worker could not start.');
    for (const [id, w] of waiting) {
      waiting.delete(id);
      w.fail(error);
    }
  };

  const rec = record(model, f16);
  try {
    await call('load', { record: rec, opts: { ...OVERRIDES, context_window_size: WINDOW } });
  } catch (e) {
    worker.terminate();
    throw e;
  }

  // A card can report a device, download the model and still die the moment real work starts.
  // Finding that out here rather than on the first question is the difference between "this card
  // cannot run it" and a WebAssembly error in the middle of a conversation.
  // A short request is not enough: a card can pass it and still die on the first real question,
  // whose prompt runs to hundreds of tokens and builds a table over the whole vocabulary. So the
  // check is the same shape and size as a real one, and a card that cannot take it fails here,
  // before anyone has typed anything.
  onProgress('Checking the graphics card', 0.99);
  try {
    await call(
      'ask',
      {
        messages: [{ role: 'user', content: `${'The atlas holds modern and ancient groups, their ancestry and the distances between them. '.repeat(24)}Say ok.` }],
        max_tokens: 2,
        temperature: 0,
        response_format: { type: 'grammar', grammar: 'root ::= "ok"' },
      },
      () => {},
    );
  } catch (e) {
    worker.terminate();
    const why = (e as Error).message;
    if (!FATAL.test(why)) throw new AiError(why);
    throw new AiError(
      'The model downloaded, but this graphics card could not run it. On a laptop with two graphics chips the browser may be using the weaker one; Windows Graphics settings can point it at the faster card.',
    );
  }

  return {
    generate: (messages: Message[], grammar: string, onText) =>
      call('ask', { messages, temperature: 0, max_tokens: 500, response_format: { type: 'grammar', grammar }, extra_body: { enable_thinking: false } }, onText),
    stop: () => void call('stop').catch(() => {}),
    close: () => worker.terminate(),
  };
}

/**
 * Deletes the downloaded model. Needs no graphics card, so it works even when loading failed.
 * The library's own delete left tensor-cache.json behind, which then reads as "still downloaded",
 * so the page clears the entries itself.
 */
export async function removeDownload(model: Model, f16: boolean): Promise<void> {
  const rec = record(model, f16);
  for (const name of CACHES) {
    const cache = await caches.open(name).catch(() => null);
    if (!cache) continue;
    for (const kept of await cache.keys()) {
      if (kept.url.startsWith(rec.model) || kept.url === rec.model_lib) await cache.delete(kept);
    }
  }
}
