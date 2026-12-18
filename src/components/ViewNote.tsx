/**
 * The caveat panel each view carries.
 *
 * These notes say what a view does NOT mean -- that tree branches are not
 * dates, that a map pin is not a dig site -- so they open by default and the
 * first read is unavoidable. But they are five lines of prose sitting on top
 * of the data, so once dismissed they stay dismissed, per view, across visits.
 */
import { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';

const KEY = 'genexpert.viewnote.dismissed';

const dismissed = (): string[] => {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    // Private browsing, or a corrupt value: showing the note is the safe side.
    return [];
  }
};

export default function ViewNote({
  id,
  title,
  children,
}: {
  /** Stable per view, so dismissing one note does not silence the others. */
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(true);

  useEffect(() => setOpen(!dismissed().includes(id)), [id]);

  const close = () => {
    setOpen(false);
    try {
      localStorage.setItem(KEY, JSON.stringify([...new Set([...dismissed(), id])]));
    } catch {
      // Not being able to remember the dismissal is not worth an error here.
    }
  };

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-400 backdrop-blur transition hover:bg-white/10 hover:text-slate-200"
      >
        <Info size={13} />
        What this shows
      </button>
    );
  }

  return (
    <div className="pointer-events-auto relative z-20 max-h-[38svh] max-w-md overflow-y-auto overscroll-contain rounded-xl border border-white/10 bg-slate-900/85 p-3 pr-9 text-xs leading-relaxed text-slate-400 shadow-2xl backdrop-blur">
      <span className="mb-1 flex items-center gap-1.5 font-semibold text-slate-200">
        <Info size={13} />
        {title}
      </span>
      {children}
      <button
        onClick={close}
        aria-label="Hide this note"
        className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-md text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
      >
        <X size={13} />
      </button>
    </div>
  );
}
