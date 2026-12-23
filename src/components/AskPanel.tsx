/**
 * The AI helper: a chat panel over the atlas, answering from the atlas's own numbers.
 *
 * It starts as a button and stays that way until the visitor opts in, because the model is a
 * download of a gigabyte or more. Everything it says is backed by the lookups listed under the
 * answer, which open the same thing in the app, so nothing has to be taken on trust.
 */
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, Loader2, Power, Send, Sparkles, Square, Trash2, X } from 'lucide-react';
import { useAtlas } from '../store/useAtlas.ts';
import { ask, shorten } from '../ai/agent.ts';
import type { Message } from '../ai/agent.ts';
import type { Looked } from '../ai/lookups.ts';
import { FATAL, MODELS, adviceFor, checkGpu, isDownloaded, removeDownload, start } from '../ai/engine.ts';
import type { Engine, Model } from '../ai/engine.ts';

interface Turn {
  question: string;
  answer: string;
  looked: Looked[];
  unsupported: string[];
  failed?: string;
}

const STARTERS = [
  'How related are Finns and Greeks?',
  'Which Europeans have the most steppe ancestry?',
  'Tell me about the Kalash',
  'Where is haplogroup R1b common?',
];

/** Keeps the conversation inside the model's memory: two exchanges, then older ones drop out. */
const LIMIT = 5200;

export default function AskPanel() {
  const open = useAtlas((s) => s.askOpen);
  const openAsk = useAtlas((s) => s.openAsk);
  const closeAsk = useAtlas((s) => s.closeAsk);

  const [gpu, setGpu] = useState<{ ok: boolean; f16: boolean; why?: string } | null>(null);
  const [model, setModel] = useState<Model>(MODELS[0]);
  const [downloaded, setDownloaded] = useState<Model[]>([]);
  const [progress, setProgress] = useState<{ text: string; done: number } | null>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<Message[]>([]);
  const [pending, setPending] = useState<Turn | null>(null);
  const [draft, setDraft] = useState('');
  /** Shown when a question arrives before there is a model to answer it. */
  const [needsModel, setNeedsModel] = useState(false);

  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  // Set while a load is being cancelled, so its engine is closed the moment it arrives.
  const abandoned = useRef(false);

  useEffect(() => {
    if (!open || gpu) return;
    void checkGpu().then(async (g) => {
      setGpu(g);
      if (g.ok) setDownloaded((await Promise.all(MODELS.map((m) => isDownloaded(m, g.f16)))).flatMap((has, i) => (has ? [MODELS[i]] : [])));
    });
  }, [open, gpu]);

  useEffect(() => {
    if (open) field.current?.focus();
  }, [open, engine]);

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
  }, [turns, pending, progress]);

  // The model holds graphics memory, so it goes when the page does rather than at the next reload.
  useEffect(() => () => engine?.close(), [engine]);

  const load = async (chosen: Model): Promise<Engine | null> => {
    setProblem(null);
    setNeedsModel(false);
    setModel(chosen);
    abandoned.current = false;
    setProgress({ text: 'Starting', done: 0 });
    try {
      const started = await start(chosen, gpu!.f16, (text, done) => setProgress({ text, done }));
      if (abandoned.current) {
        started.close();
        return null;
      }
      setEngine(started);
      setDownloaded((d) => (d.includes(chosen) ? d : [...d, chosen]));
      return started;
    } catch (e) {
      if (!abandoned.current) setProblem((e as Error).message);
      return null;
    } finally {
      setProgress(null);
    }
  };

  const send = async (question: string, using = engine) => {
    const q = question.trim();
    if (!q || pending) return;
    if (!using) {
      setDraft(q);
      setNeedsModel(true);
      field.current?.focus();
      return;
    }
    setDraft('');
    const live: Turn = { question: q, answer: '', looked: [], unsupported: [] };
    setPending(live);
    // Older exchanges are dropped once the conversation outgrows the model's memory.
    const context = history.length && JSON.stringify(history).length > LIMIT ? shorten(history) : history;
    try {
      const reply = await ask(q, context, using.generate, {
        looked: (looked) => setPending({ ...live, looked: (live.looked = looked) }),
        answer: (soFar) => setPending({ ...live, answer: (live.answer = soFar) }),
      });
      setTurns((t) => [...t, { question: q, answer: reply.answer, looked: reply.looked, unsupported: reply.unsupported }]);
      setHistory(reply.history);
    } catch (e) {
      const message = (e as Error).message;
      setTurns((t) => [...t, { ...live, failed: adviceFor(message) ?? message }]);
      // The model is gone after one of these, so stop offering a chat that cannot answer.
      if (FATAL.test(message)) {
        using.close();
        setEngine(null);
      }
    } finally {
      setPending(null);
    }
  };

  const turnOff = () => {
    engine?.close();
    setEngine(null);
    setTurns([]);
    setHistory([]);
  };

  const remove = async (m: Model) => {
    if (engine && m === model) turnOff();
    setDownloaded((d) => d.filter((x) => x !== m));
    await removeDownload(m, gpu!.f16).catch((e: Error) => setProblem(e.message));
  };

  /** Starting the model is the visitor's decision, so a question asked first waits for it. */
  const startWith = async (chosen: Model) => {
    const started = await load(chosen);
    if (started && draft.trim()) void send(draft, started);
  };

  if (!open)
    return (
      <button
        onClick={openAsk}
        className="pointer-events-auto absolute bottom-4 left-4 z-30 flex items-center gap-2 rounded-xl border border-sky-400/30 bg-sky-500/15 px-3.5 py-2 text-xs font-medium text-sky-100 backdrop-blur transition hover:bg-sky-500/25"
      >
        <Sparkles size={14} />
        Ask AI
        {engine && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Model loaded" />}
      </button>
    );

  const busy = Boolean(pending || progress);
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 32 }}
      aria-label="Ask the atlas"
      className="pointer-events-auto absolute inset-x-3 bottom-3 z-30 flex max-h-[min(78svh,44rem)] flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950/90 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[25rem]"
    >
      <header className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
        <Sparkles size={15} className="text-sky-300" />
        <h2 className="flex-1 text-sm font-semibold text-white">Ask the atlas</h2>
        {engine && (
          <>
            {turns.length > 0 && !busy && (
              <button onClick={() => { setTurns([]); setHistory([]); }} className="rounded-lg px-2 py-1 text-xs text-slate-400 hover:bg-white/10 hover:text-slate-200">
                New chat
              </button>
            )}
            <button onClick={turnOff} title="Unload the model and free graphics memory" aria-label="Turn the helper off"
              className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-200">
              <Power size={14} />
            </button>
          </>
        )}
        <button onClick={closeAsk} aria-label="Close" className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-slate-200">
          <X size={15} />
        </button>
      </header>

      <div ref={box} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
        {!engine && !progress && <Intro gpu={gpu} downloaded={downloaded} needsModel={needsModel} onStart={startWith} onRemove={remove} />}

        {turns.length === 0 && !pending && gpu?.ok !== false && (
          <div className="mt-3 space-y-1.5">
            {STARTERS.map((q) => (
              <button key={q} onClick={() => void send(q)} disabled={busy}
                className="block w-full rounded-lg border border-white/10 px-3 py-2 text-left text-xs text-slate-300 transition hover:bg-white/5 disabled:opacity-40">
                {q}
              </button>
            ))}
          </div>
        )}

        {[...turns, ...(pending ? [pending] : [])].map((t, i) => (
          <article key={i} className="mt-4 first:mt-0">
            <p className="ml-6 rounded-lg bg-sky-500/15 px-3 py-2 text-sm text-sky-50">{t.question}</p>
            {t.looked.length > 0 && <Chips looked={t.looked} />}
            {t.failed ? (
              <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/[.07] p-2.5 text-xs leading-relaxed text-amber-200/90">{t.failed}</p>
            ) : (
              <Answer text={t.answer} waiting={t === pending} />
            )}
            {t.unsupported.length > 0 && (
              <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-500/[.07] p-2.5 text-[11px] leading-relaxed text-amber-200/90">
                The atlas did not supply {t.unsupported.length > 1 ? 'these figures' : 'this figure'}: {t.unsupported.join(', ')}. Check them against what was looked up.
              </p>
            )}
          </article>
        ))}

        {progress && (
          <div className="mt-4">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <Loader2 size={13} className="animate-spin" />
              <span className="flex-1 truncate">{progress.text}</span>
              <button onClick={() => { abandoned.current = true; setProgress(null); }} className="underline hover:text-sky-300">cancel</button>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-sky-400 transition-[width] duration-300" style={{ width: `${Math.round((progress.done || 0) * 100)}%` }} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              The first load downloads {model.size} and takes a few minutes. After that it starts from the browser's own
              storage, and the atlas keeps working normally while it loads.
            </p>
          </div>
        )}

        {problem && (
          <p className="mt-4 rounded-lg border border-rose-400/25 bg-rose-500/[.08] p-2.5 text-xs leading-relaxed text-rose-200/90">
            {adviceFor(problem) ?? problem}
          </p>
        )}
      </div>

      {gpu?.ok !== false && (
        <form
          onSubmit={(e) => { e.preventDefault(); void send(draft); }}
          className="flex items-end gap-2 border-t border-white/10 p-3"
        >
          <label className="sr-only" htmlFor="ask-field">Your question</label>
          <textarea
            id="ask-field"
            ref={field}
            rows={1}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              // The app's own Escape only blurs a focused field, so the panel closes itself.
              if (e.key === 'Escape') {
                e.stopPropagation();
                closeAsk();
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(draft);
              }
            }}
            placeholder={engine ? 'Ask about any group, or say what to show' : 'Type a question, then pick a model above'}
            className="max-h-28 min-h-[2.5rem] flex-1 resize-y rounded-lg border border-white/10 bg-slate-800/70 px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-400"
          />
          {pending ? (
            <button type="button" onClick={() => engine?.stop()} title="Stop"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
              <Square size={14} />
            </button>
          ) : (
            <button type="submit" disabled={!draft.trim() || busy} aria-label="Send"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-sky-500/90 text-white transition hover:bg-sky-500 disabled:bg-white/10 disabled:text-slate-500">
              <Send size={14} />
            </button>
          )}
        </form>
      )}
    </motion.section>
  );
}

function Intro({
  gpu, downloaded, needsModel, onStart, onRemove,
}: {
  gpu: { ok: boolean; f16: boolean; why?: string } | null;
  downloaded: Model[];
  needsModel: boolean;
  onStart: (m: Model) => void;
  onRemove: (m: Model) => void;
}) {
  if (!gpu) return <p className="text-xs text-slate-500">Checking what this browser can run…</p>;
  if (!gpu.ok)
    return (
      <p className="rounded-lg border border-amber-400/25 bg-amber-500/[.07] p-2.5 text-xs leading-relaxed text-amber-200/90">
        {gpu.why} Everything else in the atlas works without it.
      </p>
    );
  return (
    <>
      <p className="text-xs leading-relaxed text-slate-400">
        A small AI model runs <b className="text-slate-300">inside this browser</b>, on your own graphics card. It looks
        figures up in the atlas and explains them. Your questions never leave the computer and there is no account or
        key: the one-time download comes from jsDelivr, Hugging Face and GitHub, and is kept for next time.
      </p>
      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        It is far smaller than a cloud assistant, so it keeps to what the atlas holds and can still word things wrongly.
        Every answer lists what it looked up, and a figure the atlas did not supply is flagged.
      </p>
      {needsModel && (
        <p className="mt-3 rounded-lg border border-sky-400/30 bg-sky-500/10 p-2.5 text-xs text-sky-100">
          Pick a model to start. Your question is kept and asked as soon as it has loaded.
        </p>
      )}
      <div className="mt-3 space-y-1.5">
        {MODELS.map((m) => (
          <div key={m.id} className="flex items-stretch gap-1.5">
            <button
              onClick={() => onStart(m)}
              className="flex flex-1 items-baseline gap-2 rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-left text-xs text-sky-100 transition hover:bg-sky-500/20"
            >
              <span className="font-medium">{m.name}</span>
              <span className="flex-1 text-[11px] text-sky-200/60">
                {downloaded.includes(m) ? 'already downloaded' : `${m.size} download`}
              </span>
            </button>
            {downloaded.includes(m) && (
              <button onClick={() => void onRemove(m)} title={`Delete the ${m.size} download`} aria-label={`Delete the ${m.name} download`}
                className="grid w-9 shrink-0 place-items-center rounded-lg border border-white/10 text-slate-500 transition hover:bg-white/5 hover:text-rose-300">
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Needs about {(MODELS[0].needsMB / 1024).toFixed(1)} GB of free graphics memory. Smaller models were tried and dropped: they
        answered confidently from the wrong figures.
      </p>
    </>
  );
}

/** What the helper looked up, each opening the same thing in the app. */
function Chips({ looked }: { looked: Looked[] }) {
  const [shown, setShown] = useState<number | null>(null);
  return (
    <div className="mt-2 space-y-1">
      {looked.map((l, i) => (
        <div key={i}>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShown(shown === i ? null : i)}
              aria-expanded={shown === i}
              className="flex min-w-0 items-center gap-1 rounded-full border border-white/10 bg-white/[.03] px-2 py-0.5 text-[11px] text-slate-400 transition hover:bg-white/10 hover:text-slate-200"
            >
              <ChevronDown size={11} className={`shrink-0 transition ${shown === i ? 'rotate-180' : ''}`} />
              <span className="truncate">{l.title}</span>
            </button>
            {l.open && (
              <button onClick={l.open} className="shrink-0 rounded-full border border-sky-400/25 bg-sky-500/10 px-2 py-0.5 text-[11px] text-sky-200 transition hover:bg-sky-500/20">
                Show me
              </button>
            )}
          </div>
          {shown === i && (
            <p className="mt-1 whitespace-pre-line rounded-lg border border-white/10 bg-slate-900/70 p-2.5 text-[11px] leading-relaxed text-slate-400">
              {l.text}
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

/** The answer, with **bold** and bullet lines as elements. Never as HTML: the model writes this. */
function Answer({ text, waiting }: { text: string; waiting: boolean }) {
  if (!text)
    return (
      <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
        <Loader2 size={12} className="animate-spin" /> {waiting ? 'Looking it up…' : ''}
      </p>
    );
  return (
    <div className="mt-2 space-y-2 text-sm leading-relaxed text-slate-200">
      {text.split('\n').filter((l) => l.trim()).map((line, i) => {
        const bullet = /^\s*([-*•]|\d+[.)])\s+/.exec(line);
        const body = bullet ? line.slice(bullet[0].length) : line;
        return (
          <p key={i} className={bullet ? 'ml-4 list-item list-disc' : ''}>
            {body.split(/\*\*(.+?)\*\*/g).map((part, k) => (k % 2 ? <b key={k} className="font-semibold text-white">{part}</b> : part))}
          </p>
        );
      })}
      {waiting && <Loader2 size={12} className="animate-spin text-slate-500" />}
    </div>
  );
}
