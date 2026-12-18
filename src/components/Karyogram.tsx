/**
 * Ancestral mosaic ribbon.
 *
 * IMPORTANT, and said again in the UI: this is a *schematic*, not chromosome
 * painting. Real local-ancestry inference assigns each stretch of each
 * chromosome to a source population from phased genotypes; this app has
 * genome-wide ancestry *proportions* and nothing else. So the only honest
 * claims this picture makes are:
 *
 *   - how much of each ancestry there is (the widths are exact), and
 *   - that ancestry comes in interleaved blocks rather than one solid run.
 *
 * Where the block boundaries fall is illustrative. Drawing it any other way --
 * with plausible-looking tract lengths -- would invent data that looks like a
 * measurement, which is exactly what this dataset refuses to do elsewhere.
 *
 * The block pattern is derived deterministically from the population id, so a
 * given population always looks the same and nobody reads a re-render as new
 * information.
 */
import { useMemo } from 'react';
import { COMPONENT_META } from '../data/index.ts';
import type { Component, Population } from '../types/genetics.ts';

/** Small deterministic PRNG so the mosaic is stable per population. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 100000) / 100000;
  };
}

interface Block {
  comp: Component;
  /** Fraction of the chromosome's width. */
  frac: number;
}

const CHROMOSOMES = 8;

export default function Karyogram({ pop }: { pop: Population }) {
  const rows = useMemo(() => {
    const rnd = seeded(pop.id);
    const parts = Object.entries(pop.mix)
      .filter(([, v]) => (v as number) > 0)
      .sort((a, b) => (b[1] as number) - (a[1] as number)) as Array<[Component, number]>;

    // Lay out each chromosome as a run of blocks whose total share across all
    // rows matches the real proportions.
    const out: Block[][] = [];
    for (let c = 0; c < CHROMOSOMES; c++) {
      const row: Block[] = [];
      // Interleave: walk the components repeatedly, taking a slice each time.
      let remaining = 1;
      const pool = parts.map(([comp, pct]) => ({ comp, left: (pct as number) / 100 }));
      let guard = 0;
      while (remaining > 0.001 && guard++ < 60) {
        // Pick a component still owed share, biased to the larger ones.
        const live = pool.filter((x) => x.left > 0.0005);
        if (!live.length) break;
        const pick = live[Math.floor(rnd() * live.length)];
        const want = Math.min(pick.left, remaining, (0.06 + rnd() * 0.22));
        if (want <= 0.0005) {
          pick.left = 0;
          continue;
        }
        // Merge with the previous block if it is the same ancestry.
        const prev = row[row.length - 1];
        if (prev && prev.comp === pick.comp) prev.frac += want;
        else row.push({ comp: pick.comp, frac: want });
        pick.left -= want;
        remaining -= want;
      }
      // Any rounding leftover goes to the largest component.
      if (remaining > 0.001 && parts.length) {
        const prev = row[row.length - 1];
        if (prev && prev.comp === parts[0][0]) prev.frac += remaining;
        else row.push({ comp: parts[0][0], frac: remaining });
      }
      out.push(row);
    }
    return out;
  }, [pop]);

  return (
    <div>
      <div className="space-y-[3px]">
        {rows.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-right text-[9px] tabular-nums text-slate-600">
              {i + 1}
            </span>
            <div className="flex h-3 flex-1 overflow-hidden rounded-[3px] ring-1 ring-black/40">
              {row.map((b, k) => (
                <span
                  key={k}
                  style={{
                    width: `${b.frac * 100}%`,
                    background: COMPONENT_META[b.comp]?.color ?? '#475569',
                  }}
                  title={`${COMPONENT_META[b.comp]?.label ?? b.comp}`}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-2 rounded-lg border border-amber-400/25 bg-amber-400/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/90">
        <b>Schematic, not chromosome painting.</b> The proportions of each colour are real; where
        the blocks begin and end is illustrative. Showing true ancestry tracts needs phased
        genotypes and local-ancestry inference, which this dataset does not contain — so the
        pattern is drawn from the population&rsquo;s name, not measured, and the row numbers stand
        for chromosomes only as a visual convention.
      </p>
    </div>
  );
}
