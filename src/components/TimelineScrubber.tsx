/**
 * Era scrubber: reveal the dataset one horizon at a time.
 *
 * It drives the same `eras` filter the sidebar checkboxes do, so the two never
 * disagree -- dragging to Neolithic is exactly ticking Paleolithic and
 * Neolithic. Revealing is cumulative, because that is what the data means: the
 * Bronze Age did not replace the Neolithic, it was added on top of it.
 */
import { useEffect, useState } from 'react';
import { Play, Pause, RotateCcw } from 'lucide-react';
import { ERA_ORDER, useAtlas } from '../store/useAtlas.ts';
import { POPULATIONS } from '../data/index.ts';
import type { Era } from '../types/genetics.ts';

/**
 * Only the horizons the dataset actually has samples from.
 *
 * `Era` includes Iron Age, but no population in the atlas carries it, so
 * offering it as a stop would give the scrubber a step that reveals nothing.
 * Deriving this from the data keeps the control honest if samples are added.
 */
const STOPS: Era[] = ERA_ORDER.filter((e) => POPULATIONS.some((p) => p.era === e));

/** Roughly when each horizon's samples sit, for the caption only. */
const WHEN: Record<Era, string> = {
  Paleolithic: 'before ~12,000 BCE',
  Neolithic: '~10,000–4,500 BCE',
  'Bronze Age': '~3,300–1,200 BCE',
  'Iron Age': '~1,200 BCE–500 CE',
  Modern: 'present day',
};

export default function TimelineScrubber() {
  const eras = useAtlas((s) => s.eras);
  const setEras = useAtlas((s) => s.setEras);
  const [playing, setPlaying] = useState(false);

  // The scrubber's position is whatever the furthest ticked era is, so it stays
  // honest when the sidebar is used instead.
  const stop = STOPS.reduce((acc, e, i) => (eras.has(e) ? i : acc), -1);
  const everything = eras.size >= STOPS.length;

  const goTo = (i: number) => setEras(STOPS.slice(0, i + 1));

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const next = stop + 1;
      if (next >= STOPS.length) {
        setPlaying(false);
        return;
      }
      goTo(next);
    }, 1100);
    return () => clearInterval(t);
    // `stop` drives each step, so it must be a dependency.
  }, [playing, stop]);

  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-white/10 bg-slate-900/85 px-3 py-2 backdrop-blur">
      <button
        onClick={() => {
          // Restart from the beginning if it is already at the end.
          if (!playing && stop >= STOPS.length - 1) goTo(0);
          setPlaying((v) => !v);
        }}
        title={playing ? 'Pause' : 'Play through the horizons'}
        className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/15"
      >
        {playing ? <Pause size={13} /> : <Play size={13} />}
      </button>

      <div className="flex items-center gap-1">
        {STOPS.map((e, i) => {
          const on = i <= stop;
          return (
            <button
              key={e}
              onClick={() => {
                setPlaying(false);
                goTo(i);
              }}
              title={`${e} — ${WHEN[e]}`}
              aria-pressed={on}
              className="group flex flex-col items-center gap-1 px-1.5"
            >
              <span
                className={`h-1.5 w-12 rounded-full transition ${
                  on ? 'bg-sky-400' : 'bg-white/15 group-hover:bg-white/30'
                }`}
              />
              <span
                className={`whitespace-nowrap text-[10px] transition ${
                  i === stop ? 'font-medium text-sky-200' : on ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {e}
              </span>
            </button>
          );
        })}
      </div>

      <div className="min-w-[9rem] border-l border-white/10 pl-3 text-[10px] leading-tight text-slate-400">
        {stop < 0 ? (
          <span className="text-amber-300/80">No horizon shown</span>
        ) : (
          <>
            <span className="text-slate-200">{STOPS[stop]}</span>
            <br />
            {WHEN[STOPS[stop]]}
          </>
        )}
      </div>

      {!everything && (
        <button
          onClick={() => {
            setPlaying(false);
            setEras([...STOPS]);
          }}
          title="Show every era again"
          className="rounded-md border border-white/10 bg-white/5 p-1.5 text-slate-300 hover:bg-white/15"
        >
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  );
}
