/**
 * Collapsible legend for the ancestry colours.
 *
 * Every view paints populations by component -- pies on the map, slices in the
 * donut, blocks in the karyogram -- but the only place to look a colour up used
 * to be the inspector, which meant selecting something you did not care about
 * just to read the key.
 *
 * Deliberately not clickable: the sidebar's highlight layers are a different,
 * coarser set than these components (one layer can span several), so wiring
 * clicks here would silently do nothing for half the swatches.
 */
import { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { COMPONENT_META } from '../data/index.ts';
import { COMPONENTS } from '../types/genetics.ts';

export default function ComponentLegend() {
  const [open, setOpen] = useState(false);

  return (
    <div className="pointer-events-auto rounded-xl border border-white/10 bg-slate-900/85 backdrop-blur">
      <button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-slate-300 hover:text-slate-100"
      >
        {open ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        Ancestry colours
        {!open && (
          <span className="ml-1 flex gap-0.5">
            {COMPONENTS.slice(0, 10).map((c) => (
              <span
                key={c}
                className="h-2.5 w-2.5 rounded-sm ring-1 ring-black/40"
                style={{ background: COMPONENT_META[c]?.color ?? '#475569' }}
              />
            ))}
          </span>
        )}
      </button>

      {open && (
        <div className="flex max-w-3xl flex-wrap gap-x-3 gap-y-1.5 px-3 pb-2.5">
          {COMPONENTS.map((c) => (
            <span
              key={c}
              title={`${COMPONENT_META[c]?.label ?? c} — ${COMPONENT_META[c]?.blurb ?? ''}`}
              className="flex items-center gap-1.5 text-[11px] text-slate-400"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-black/40"
                style={{ background: COMPONENT_META[c]?.color ?? '#475569' }}
              />
              {c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
