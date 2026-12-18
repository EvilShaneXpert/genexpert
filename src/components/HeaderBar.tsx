/** Top bar: the view switcher and Plot my DNA. */
import { FlaskConical, BookOpen, Dna, Share2, ScatterChart, Globe2, GitBranch, ImageDown } from 'lucide-react';
import { useAtlas } from '../store/useAtlas.ts';
import { BY_ID, neighbours } from '../data/index.ts';
import { exportComparison, exportPopulation, exportUserSample } from '../utils/shareCard.ts';
import { userSampleNeighbours, verdictFor } from './PlotMyDnaModal.tsx';
import type { Population } from '../types/genetics.ts';
import type { ViewMode } from '../store/useAtlas.ts';

const VIEWS: Array<{ id: ViewMode; label: string; icon: typeof Share2; hint: string }> = [
  { id: 'network', label: 'Network', icon: Share2, hint: 'Force-directed web of genetic distance' },
  { id: 'pca', label: 'PCA plot', icon: ScatterChart, hint: 'Fixed axes; position is the coordinates themselves' },
  { id: 'map', label: 'World map', icon: Globe2, hint: 'Approximate homeland of each population' },
  { id: 'tree', label: 'Tree', icon: GitBranch, hint: 'Neighbour-joining tree of the visible populations' },
];

export default function HeaderBar() {
  const view = useAtlas((s) => s.view);
  const setView = useAtlas((s) => s.setView);
  const openDna = useAtlas((s) => s.openDna);
  const userSamples = useAtlas((s) => s.userSamples);
  const activeUserId = useAtlas((s) => s.activeUserId);
  const selectedId = useAtlas((s) => s.selectedId);
  const comparisonA = useAtlas((s) => s.comparisonA);
  const comparisonB = useAtlas((s) => s.comparisonB);

  /**
   * What an export would capture, in the order the user most likely means:
   * an open comparison, then their own sample, then the selected population.
   * No target means no button, rather than a button that does nothing.
   */
  const comparison =
    comparisonA && comparisonB
      ? ([BY_ID.get(comparisonA), BY_ID.get(comparisonB)] as [Population?, Population?])
      : null;
  const activeSample = activeUserId ? userSamples.find((u) => u.id === activeUserId) : undefined;
  const selected = selectedId ? (BY_ID.get(selectedId) as Population | undefined) : undefined;

  const cardTarget = comparison?.[0] && comparison[1] ? 'comparison' : activeSample ? 'sample' : selected ? 'population' : null;
  const cardLabel =
    cardTarget === 'comparison'
      ? 'Save this comparison as an image'
      : cardTarget === 'sample'
        ? 'Save your sample matches as an image'
        : 'Save this population as an image';

  const openTour = useAtlas((s) => s.openTour);
  const openResearch = useAtlas((s) => s.openResearch);
  const exportCard = () => {
    if (comparison?.[0] && comparison[1]) {
      exportComparison(comparison[0], comparison[1]);
      return;
    }
    if (activeSample) {
      const near = userSampleNeighbours(activeSample);
      // The nearest population is the sample's best fit, so that is the figure
      // the card leads with, matching what the modal shows.
      const best = near[0]?.d ?? 0;
      exportUserSample(
        activeSample.name,
        verdictFor(best),
        best,
        near.map((m) => ({ name: m.name, distance: m.d })),
      );
      return;
    }
    if (selected) {
      exportPopulation(selected, neighbours(selected).slice(0, 6));
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-3 p-3">
      <div className="pointer-events-auto flex rounded-xl border border-white/10 bg-slate-900/80 p-1 backdrop-blur">
        {VIEWS.map((v) => {
          const Icon = v.icon;
          const active = view === v.id;
          return (
            <button
              key={v.id}
              onClick={() => setView(v.id)}
              title={v.hint}
              aria-pressed={active}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs transition ${
                active ? 'bg-white/15 text-white shadow-sm' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
              }`}
            >
              <Icon size={14} />
              {v.label}
            </button>
          );
        })}
      </div>

      <div className="flex items-start gap-2">
      <button
        onClick={openResearch}
        title="qpAdm against real AADR genotypes, or the R script to run it"
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-100 backdrop-blur transition hover:bg-emerald-500/20"
      >
        <FlaskConical size={14} />
        Research
      </button>

      <button
        onClick={openTour}
        title="Guided walkthroughs of four major population histories"
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur transition hover:bg-white/10"
      >
        <BookOpen size={14} />
        Tours
      </button>

      {cardTarget && (
        <button
          onClick={exportCard}
          title={cardLabel}
          className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 backdrop-blur transition hover:bg-white/10"
        >
          <ImageDown size={14} />
          Export card
        </button>
      )}

      <button
        onClick={openDna}
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-fuchsia-400/30 bg-fuchsia-500/15 px-3.5 py-2 text-xs font-medium text-fuchsia-100 backdrop-blur transition hover:bg-fuchsia-500/25"
      >
        <Dna size={14} />
        Plot my DNA
        {userSamples.length > 0 && (
          <span className="rounded-full bg-fuchsia-400/30 px-1.5 text-[11px] font-semibold">{userSamples.length}</span>
        )}
      </button>
      </div>
    </div>
  );
}
