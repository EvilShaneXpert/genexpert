/**
 * Guided tours.
 *
 * Drives the app the way a visitor would: picks the view, selects the
 * population, turns the relevant ancestry layer on. The existing views already
 * pan and zoom to whatever is selected, so there is no separate camera code
 * here -- the tour just sets `selectedId` and lets the map and the plot do
 * what they do when you click a node.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TOURS, type Tour } from '../data/tours.ts';
import { BY_ID } from '../data/index.ts';
import { useAtlas } from '../store/useAtlas.ts';

export default function StoryTourOverlay() {
  const open = useAtlas((s) => s.tourOpen);
  const closeTour = useAtlas((s) => s.closeTour);
  const select = useAtlas((s) => s.select);
  const setView = useAtlas((s) => s.setView);
  const toggleLayer = useAtlas((s) => s.toggleLayer);

  const [tour, setTour] = useState<Tour | null>(null);
  const [step, setStep] = useState(0);

  // Layers the tour switched on, so leaving puts the sidebar back as it was
  // rather than leaving the user with filters they did not choose.
  const touched = useRef<Set<string>>(new Set());

  const current = tour?.steps[step];

  useEffect(() => {
    if (!current) return;
    setView(current.view);
    select(current.focus);
    const active = useAtlas.getState().activeLayers;
    for (const name of current.layers ?? []) {
      if (!active.has(name)) {
        toggleLayer(name);
        touched.current.add(name);
      }
    }
  }, [current, setView, select, toggleLayer]);

  const leave = () => {
    const active = useAtlas.getState().activeLayers;
    for (const name of touched.current) if (active.has(name)) toggleLayer(name);
    touched.current.clear();
    setTour(null);
    setStep(0);
    closeTour();
  };

  // Arrow keys step through; Escape leaves. Only while a tour is running, so
  // the app's own shortcuts are untouched the rest of the time.
  useEffect(() => {
    if (!tour) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setStep((i) => Math.min(i + 1, tour.steps.length - 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setStep((i) => Math.max(i - 1, 0));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tour]);

  if (!open) return null;

  // --- tour picker ---
  if (!tour) {
    return (
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-900/95 p-5 shadow-2xl"
        >
          <div className="mb-1 flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-sky-300" />
            <h2 className="text-base font-semibold text-slate-100">Genetic story mode</h2>
            <button
              onClick={leave}
              className="ml-auto rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              aria-label="Close tours"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mb-4 text-xs text-slate-400">
            Four walkthroughs. Each step moves the atlas to the populations being discussed.
          </p>

          <div className="space-y-2">
            {TOURS.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTour(t);
                  setStep(0);
                }}
                className="w-full rounded-xl border border-white/10 bg-white/[0.03] p-3 text-left transition hover:border-sky-400/40 hover:bg-white/[0.07]"
              >
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-medium text-slate-100">{t.name}</span>
                  <span className="ml-auto text-[11px] text-slate-500">{t.steps.length} steps</span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-400">{t.blurb}</p>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    );
  }

  // --- a running tour: a card at the bottom, the atlas visible behind it ---
  const pop = current ? BY_ID.get(current.focus) : null;
  const last = step === tour.steps.length - 1;

  return (
    <AnimatePresence>
      <motion.div
        key={step}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.25 }}
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[70] flex justify-center p-4"
      >
        <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900/95 p-4 shadow-2xl backdrop-blur">
          <div className="mb-2 flex items-center gap-2">
            <span className="text-[11px] font-medium uppercase tracking-wide text-sky-300">
              {tour.name}
            </span>
            <span className="text-[11px] text-slate-500">
              {step + 1} / {tour.steps.length}
            </span>
            <button
              onClick={leave}
              className="ml-auto rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-slate-200"
              aria-label="End tour"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h3 className="text-sm font-semibold text-slate-100">{current?.title}</h3>
          {pop && <p className="mt-0.5 text-[11px] text-slate-500">Showing: {pop.name}</p>}
          <p className="mt-2 text-sm leading-relaxed text-slate-300">{current?.body}</p>

          <div className="mt-3 flex items-center gap-2">
            <div className="flex gap-1">
              {tour.steps.map((_, i) => (
                <span
                  key={i}
                  className={`h-1 w-5 rounded-full transition ${
                    i === step ? 'bg-sky-400' : i < step ? 'bg-sky-400/40' : 'bg-white/15'
                  }`}
                />
              ))}
            </div>
            <button
              onClick={() => setStep((i) => Math.max(i - 1, 0))}
              disabled={step === 0}
              className="ml-auto flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-white/10 disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <button
              onClick={() => (last ? leave() : setStep((i) => i + 1))}
              className="flex items-center gap-1 rounded-lg bg-sky-500/90 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-400"
            >
              {last ? 'Finish' : 'Next step'}
              {!last && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
