import { useEffect } from 'react';
import { PanelLeft } from 'lucide-react';
import NetworkCanvas from './components/NetworkCanvas.tsx';
import FilterSidebar from './components/FilterSidebar.tsx';
import InspectorDrawer from './components/InspectorDrawer.tsx';
import ComparisonBar, { PickBanner } from './components/ComparisonBar.tsx';
import AdmixtureLabModal from './components/AdmixtureLabModal.tsx';
import PlotMyDnaModal from './components/PlotMyDnaModal.tsx';
import HeaderBar from './components/HeaderBar.tsx';
import PcaPlot from './components/PcaPlot.tsx';
import WorldMapView from './components/WorldMapView.tsx';
import TreeView from './components/TreeView.tsx';
import TimelineScrubber from './components/TimelineScrubber.tsx';
import ResearchPanel from './components/ResearchPanel.tsx';
import StoryTourOverlay from './components/StoryTourOverlay.tsx';
import OffspringModal from './components/OffspringModal.tsx';
import ComponentLegend from './components/ComponentLegend.tsx';
import AskPanel from './components/AskPanel.tsx';
import { useAtlas } from './store/useAtlas.ts';

export default function App() {
  const toggleSidebar = useAtlas((s) => s.toggleSidebar);
  const select = useAtlas((s) => s.select);
  const clearComparison = useAtlas((s) => s.clearComparison);
  const closeLab = useAtlas((s) => s.closeLab);
  const closeDna = useAtlas((s) => s.closeDna);
  const closeOffspring = useAtlas((s) => s.closeOffspring);
  const closeTour = useAtlas((s) => s.closeTour);
  const closeResearch = useAtlas((s) => s.closeResearch);
  const closeAsk = useAtlas((s) => s.closeAsk);
  const view = useAtlas((s) => s.view);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA';

      if (e.key === 'Escape') {
        // Close whatever is open, innermost first, and only then drop the
        // selection: Escape in a modal should not also wipe what is behind it.
        const search = document.getElementById('atlas-search') as HTMLInputElement | null;
        if (typing) {
          search?.blur();
          return;
        }
        // One layer per press. These all fired at once before, so Escape in a
        // modal closed it and wiped the selection behind it in the same stroke.
        const st = useAtlas.getState();
        if (st.researchOpen) return closeResearch();
        if (st.tourOpen) return closeTour();
        if (st.offspringOpen) return closeOffspring();
        if (st.dnaOpen) return closeDna();
        if (st.labOpen) return closeLab();
        if (st.askOpen) return closeAsk();
        if (st.comparisonA || st.comparisonB) return clearComparison();
        select(null);
      }

      // Cmd/Ctrl-K is the near-universal "jump to search".
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        const search = document.getElementById('atlas-search') as HTMLInputElement | null;
        search?.focus();
        search?.select();
        return;
      }

      if (e.key === '/' && !typing) {
        e.preventDefault();
        document.getElementById('atlas-search')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [closeLab, closeDna, closeOffspring, closeTour, closeResearch, closeAsk, clearComparison, select]);

  return (
    <div
      className="relative flex h-full overflow-hidden"
      style={{
        background:
          'radial-gradient(1200px 700px at 28% 18%, #0f2740 0%, transparent 60%),' +
          'radial-gradient(900px 600px at 82% 88%, #2a1235 0%, transparent 60%), #020617',
      }}
    >
      <FilterSidebar />
      <main className="relative h-full min-w-0 flex-1">
        {view === 'network' && <NetworkCanvas />}
        {view === 'pca' && <PcaPlot />}
        {view === 'map' && <WorldMapView />}
        {view === 'tree' && <TreeView />}
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 -translate-x-1/2">
          <ComponentLegend />
        </div>

        {/* Era scrubbing only makes sense where position means something. */}
        {(view === 'map' || view === 'network') && (
          <div className="pointer-events-none absolute inset-x-0 top-14 flex justify-center">
            <TimelineScrubber />
          </div>
        )}
        <HeaderBar />
        <button
          onClick={toggleSidebar}
          aria-label="Toggle sidebar"
          className="absolute left-4 top-16 z-20 grid h-11 w-11 place-items-center rounded-lg border border-white/10 bg-slate-900/70 backdrop-blur hover:bg-white/10"
        >
          <PanelLeft size={17} />
        </button>
        <PickBanner />
        <AskPanel />
      </main>
      <InspectorDrawer />
      <ComparisonBar />
      <AdmixtureLabModal />
      <PlotMyDnaModal />
      <ResearchPanel />
      <StoryTourOverlay />
      <OffspringModal />
    </div>
  );
}
