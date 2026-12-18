import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Heart,
  Info,
  List,
  Map as MapIcon,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  AreaSelection,
  CategoryId,
  MapDrawTool,
  RankedSpot,
  Spot,
} from './types';
import { CATEGORIES, CATEGORY_LIST } from './data/presets';
import { formatReviewCount, isSpotInArea, rankSpots } from './utils/ranking';
import { loadGermanyAtlas } from './utils/atlasLoader';
import { StartPage } from './components/StartPage';
import { MapCanvas } from './components/MapCanvas';
import { BilderbuchDeck } from './components/BilderbuchDeck';
import { SavedDrawer } from './components/SavedDrawer';
import { SpotPhoto } from './components/SpotPhoto';
import { CategoryIcon } from './components/CategoryIcon';

const LS_SAVED = 'fernweh_de_saved_v2';

function readSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_SAVED);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [loading, setLoading] = useState(true);
  const [showStart, setShowStart] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<'stars' | 'stars_x_reviews'>('stars_x_reviews');
  const [rankingInfoOpen, setRankingInfoOpen] = useState(false);

  const [drawTool, setDrawTool] = useState<MapDrawTool>('none');
  const [areaSelection, setAreaSelection] = useState<AreaSelection | null>(null);
  const [visibleCount, setVisibleCount] = useState(40);

  const [savedIdsList, setSavedIdsList] = useState<string[]>(readSavedIds);
  const [savedOpen, setSavedOpen] = useState(false);

  const [bilderbuchOpen, setBilderbuchOpen] = useState(false);
  const [bilderbuchStartIdx, setBilderbuchStartIdx] = useState(0);

  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(null);
  const [mobilePane, setMobilePane] = useState<'grid' | 'map'>('map');

  const savedIds = useMemo(() => new Set(savedIdsList), [savedIdsList]);

  // Preload all 10,000 spots immediately while StartPage is visible so entering is instant
  useEffect(() => {
    let active = true;
    loadGermanyAtlas()
      .then((baseSpots) => {
        if (!active) return;
        setSpots(baseSpots);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_SAVED, JSON.stringify(savedIdsList));
    } catch {
      // ignore
    }
  }, [savedIdsList]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (bilderbuchOpen) setBilderbuchOpen(false);
      else if (rankingInfoOpen) setRankingInfoOpen(false);
      else if (drawTool !== 'none') setDrawTool('none');
      else if (savedOpen) setSavedOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bilderbuchOpen, rankingInfoOpen, drawTool, savedOpen]);

  const spotsById = useMemo(() => {
    const m = new Map<string, Spot>();
    spots.forEach((s) => m.set(s.id, s));
    return m;
  }, [spots]);

  const savedSpots = useMemo(
    () => savedIdsList.map((id) => spotsById.get(id)).filter((s): s is Spot => Boolean(s)),
    [savedIdsList, spotsById]
  );

  const filteredByAreaAndSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return spots.filter((s) => {
      if (areaSelection && !isSpotInArea(s, areaSelection)) return false;
      if (q) {
        const hay = `${s.name} ${s.city} ${s.subtitle} ${CATEGORIES[s.category].label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, areaSelection, searchQuery]);

  const rankedSpots: RankedSpot[] = useMemo(() => {
    const list =
      activeCategory === 'all'
        ? filteredByAreaAndSearch
        : filteredByAreaAndSearch.filter((s) => s.category === activeCategory);
    return rankSpots(list, sortMode);
  }, [filteredByAreaAndSearch, activeCategory, sortMode]);

  useEffect(() => {
    setVisibleCount(40);
  }, [activeCategory, areaSelection, searchQuery, sortMode]);

  const handleToggleSave = useCallback((spotId: string, forceSave?: boolean) => {
    setSavedIdsList((prev) => {
      const exists = prev.includes(spotId);
      if (forceSave) return exists ? prev : [...prev, spotId];
      return exists ? prev.filter((id) => id !== spotId) : [...prev, spotId];
    });
  }, []);

  const handleOpenSpotInBilderbuch = useCallback(
    (spotId: string) => {
      const idx = rankedSpots.findIndex((s) => s.id === spotId);
      setBilderbuchStartIdx(idx >= 0 ? idx : 0);
      setBilderbuchOpen(true);
    },
    [rankedSpots]
  );

  const handleUseGpsForRadius = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const radiusKm = areaSelection?.type === 'radius' ? areaSelection.radiusKm : 80;
        setAreaSelection({
          type: 'radius',
          center: [pos.coords.latitude, pos.coords.longitude],
          radiusKm,
        });
        setFocusTarget({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          zoom: 8,
          nonce: Date.now(),
        });
      },
      () => {
        // user can click map to set center
      },
      { timeout: 6000 }
    );
  };

  if (showStart) {
    return (
      <StartPage
        totalCount={spots.length}
        spots={spots}
        sortMode={sortMode}
        onSortModeChange={setSortMode}
        onEnterMap={() => setShowStart(false)}
        onEnterBilderbuch={(spotId) => {
          setShowStart(false);
          if (spotId) {
            const idx = rankedSpots.findIndex((s) => s.id === spotId);
            setBilderbuchStartIdx(idx >= 0 ? idx : 0);
          } else {
            setBilderbuchStartIdx(0);
          }
          setBilderbuchOpen(true);
        }}
      />
    );
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-white text-[#0B0D12]">
      {/* Modern Minimal Top Navigation */}
      <header className="z-[600] flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#EEF0F4] bg-white px-4 sm:px-5">
        <button
          type="button"
          onClick={() => setShowStart(true)}
          title="Back to overview"
          className="shrink-0 text-[18px] font-bold tracking-[-0.035em] text-[#0B0D12] transition hover:opacity-70"
        >
          fernweh<span className="text-[#94A3B8]">.de</span>
        </button>

        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-3.5 w-3.5 -translate-y-1/2 text-[#8A91A0]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search castles, lakes, spas, Bogenschießen, cities…"
            className="h-9.5 w-full rounded-full bg-[#F4F5F7] pr-9 pl-9.5 text-[13px] text-[#0B0D12] outline-none transition placeholder:text-[#8A91A0] focus:bg-white focus:ring-1 focus:ring-[#0B0D12]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 -translate-y-1/2 text-[#6B7280] hover:text-[#0B0D12]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={rankedSpots.length === 0}
            onClick={() => {
              setBilderbuchStartIdx(0);
              setBilderbuchOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#0B0D12] px-4 text-xs font-medium text-white transition hover:bg-[#232733] disabled:opacity-40"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Bilderbuch</span>
          </button>

          <button
            type="button"
            onClick={() => setSavedOpen((o) => !o)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition ${
              savedOpen || savedIds.size > 0
                ? 'border-[#0B0D12] bg-[#F7F8FA] text-[#0B0D12]'
                : 'border-[#E6E8EE] bg-white text-[#5B6270] hover:border-[#0B0D12] hover:text-[#0B0D12]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${savedIds.size > 0 ? 'fill-[#0B0D12] text-[#0B0D12]' : ''}`}
            />
            <span className="tabular-nums">{savedIds.size}</span>
          </button>
        </div>
      </header>

      {/* Mobile Grid / Map Toggle */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#EEF0F4] bg-white px-4 py-2 md:hidden">
        <span className="text-xs font-medium text-[#6B7280] tabular-nums">
          {rankedSpots.length.toLocaleString()} places
        </span>
        <div className="flex rounded-full bg-[#F4F5F7] p-0.5">
          <button
            type="button"
            onClick={() => setMobilePane('grid')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              mobilePane === 'grid' ? 'bg-white text-[#0B0D12] shadow-xs' : 'text-[#6B7280]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Photos
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('map')}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
              mobilePane === 'map' ? 'bg-white text-[#0B0D12] shadow-xs' : 'text-[#6B7280]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Map
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Clean Visual Gallery Panel */}
        <section
          className={`${
            mobilePane === 'grid' ? 'flex' : 'hidden md:flex'
          } h-full w-full shrink-0 flex-col border-r border-[#EEF0F4] bg-white md:w-[440px] lg:w-[488px]`}
        >
          {/* Single Airy Category Pill Row */}
          <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#F1F3F6] px-4 py-2.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                activeCategory === 'all'
                  ? 'bg-[#0B0D12] text-white'
                  : 'text-[#5B6270] hover:bg-[#F4F5F7] hover:text-[#0B0D12]'
              }`}
            >
              All
            </button>
            {CATEGORY_LIST.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveCategory(active ? 'all' : cat.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? 'bg-[#0B0D12] text-white'
                      : 'text-[#5B6270] hover:bg-[#F4F5F7] hover:text-[#0B0D12]'
                  }`}
                >
                  <CategoryIcon category={cat.id} className="h-3.5 w-3.5 opacity-80" />
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Visual Feed (Inline Sort Header + Borderless Photo Cards) */}
          <div className="flex-1 overflow-y-auto px-4 pt-3 pb-6">
            {/* Inline Minimal Sort Controls */}
            <div className="relative mb-3.5 flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#6B7280] tabular-nums">
                {rankedSpots.length.toLocaleString()} places
              </span>

              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-full bg-[#F4F5F7] p-0.5">
                  <button
                    type="button"
                    onClick={() => setSortMode('stars_x_reviews')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      sortMode === 'stars_x_reviews'
                        ? 'bg-white text-[#0B0D12] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#0B0D12]'
                    }`}
                  >
                    Consensus
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortMode('stars')}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      sortMode === 'stars'
                        ? 'bg-white text-[#0B0D12] shadow-xs'
                        : 'text-[#6B7280] hover:text-[#0B0D12]'
                    }`}
                  >
                    Stars only
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setRankingInfoOpen((v) => !v)}
                  aria-label="How ranking works"
                  className="flex h-6.5 w-6.5 items-center justify-center rounded-full text-[#8A91A0] transition hover:bg-[#F4F5F7] hover:text-[#0B0D12]"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </div>

              {rankingInfoOpen && (
                <div className="absolute top-9 right-0 z-30 w-72 rounded-2xl border border-[#E6E8EE] bg-white p-3.5 text-xs leading-relaxed text-[#5B6270] shadow-xl shadow-black/10">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#0B0D12]">How ranking works</span>
                    <button
                      type="button"
                      onClick={() => setRankingInfoOpen(false)}
                      className="rounded-full p-0.5 text-[#8A91A0] hover:text-[#0B0D12]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1.5">
                    <strong className="font-semibold text-[#0B0D12]">Consensus:</strong> Bayesian
                    star score × log(reviews). Rewards landmarks with both high stars and wide
                    agreement.
                  </p>
                  <p className="mt-1.5">
                    <strong className="font-semibold text-[#0B0D12]">Stars only:</strong> Pure
                    star order (4.9★ down) to uncover quieter hidden gems.
                  </p>
                </div>
              )}
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-x-3.5 gap-y-5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n}>
                    <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#F2F4F7]" />
                    <div className="mt-2 h-3.5 w-3/4 animate-pulse rounded bg-[#F2F4F7]" />
                    <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-[#F2F4F7]" />
                  </div>
                ))}
              </div>
            ) : rankedSpots.length === 0 ? (
              <div className="mt-16 text-center">
                <p className="text-sm font-semibold text-[#0B0D12]">No places in this selection</p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    setAreaSelection(null);
                    setSearchQuery('');
                  }}
                  className="mt-3 rounded-full bg-[#0B0D12] px-4 py-2 text-xs font-medium text-white"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {/* Borderless Modern 2-Column Photo Grid */}
                <div className="grid grid-cols-2 gap-x-3.5 gap-y-5">
                  {rankedSpots.slice(0, visibleCount).map((spot, idx) => {
                    const isSaved = savedIds.has(spot.id);
                    return (
                      <article
                        key={spot.id}
                        onMouseEnter={() => setHoveredSpotId(spot.id)}
                        onMouseLeave={() => setHoveredSpotId(null)}
                        onClick={() => {
                          setBilderbuchStartIdx(idx);
                          setBilderbuchOpen(true);
                        }}
                        className="group cursor-pointer"
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F2F4F7]">
                          <SpotPhoto spot={spot} className="h-full w-full" />

                          {spot.rating > 0 && (
                            <span className="absolute bottom-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/68 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums backdrop-blur-md">
                              <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                              <span>{spot.rating.toFixed(1)}</span>
                              {spot.reviewCount > 0 && (
                                <span className="text-white/70">
                                  · {formatReviewCount(spot.reviewCount)}
                                </span>
                              )}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSave(spot.id);
                            }}
                            aria-label={isSaved ? 'Unsave' : 'Save'}
                            className={`absolute top-2.5 right-2.5 flex h-7.5 w-7.5 items-center justify-center rounded-full backdrop-blur-md transition ${
                              isSaved
                                ? 'bg-[#0B0D12] text-white'
                                : 'bg-white/88 text-[#0B0D12] opacity-90 hover:bg-white hover:opacity-100'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-white' : ''}`} />
                          </button>
                        </div>

                        <div className="mt-2 px-0.5">
                          <h3 className="truncate text-[13px] font-semibold tracking-[-0.01em] text-[#0B0D12]">
                            {spot.name}
                          </h3>
                          <p className="mt-0.5 truncate text-xs text-[#6B7280]">{spot.city}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {rankedSpots.length > visibleCount && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 40)}
                    className="mt-6 w-full rounded-full border border-[#E2E5EC] bg-white py-2.5 text-xs font-medium text-[#0B0D12] transition hover:border-[#0B0D12] hover:bg-[#F7F8FA]"
                  >
                    Show more ({visibleCount.toLocaleString()} of{' '}
                    {rankedSpots.length.toLocaleString()})
                  </button>
                )}
              </>
            )}
          </div>
        </section>

        {/* Full-Bleed 60fps Map */}
        <main
          className={`${mobilePane === 'map' ? 'block' : 'hidden md:block'} relative h-full flex-1`}
        >
          <MapCanvas
            spots={rankedSpots}
            savedSpots={savedSpots}
            savedIds={savedIds}
            hoveredSpotId={hoveredSpotId}
            focusTarget={focusTarget}
            drawTool={drawTool}
            areaSelection={areaSelection}
            onToggleSave={(id) => handleToggleSave(id)}
            onOpenSpotInBilderbuch={handleOpenSpotInBilderbuch}
            onDrawToolChange={setDrawTool}
            onAreaSelectionChange={setAreaSelection}
            onUseGpsForRadius={handleUseGpsForRadius}
            onOpenBilderbuch={() => {
              setBilderbuchStartIdx(0);
              setBilderbuchOpen(true);
            }}
          />
        </main>

        {/* Clean Saved Drawer */}
        <SavedDrawer
          isOpen={savedOpen}
          savedSpots={savedSpots}
          onClose={() => setSavedOpen(false)}
          onRemove={(id) => handleToggleSave(id)}
          onClearAll={() => setSavedIdsList([])}
          onFocusSpot={(spot) => {
            setFocusTarget({ lat: spot.lat, lng: spot.lng, zoom: 11, nonce: Date.now() });
            setMobilePane('map');
          }}
        />
      </div>

      {/* Full-Screen Visual Bilderbuch */}
      <BilderbuchDeck
        isOpen={bilderbuchOpen}
        spots={rankedSpots}
        startIndex={bilderbuchStartIdx}
        areaSelection={areaSelection}
        activeCategory={activeCategory}
        sortMode={sortMode}
        onSortModeChange={(mode) => {
          setSortMode(mode);
          setBilderbuchStartIdx(0);
        }}
        savedIds={savedIds}
        onClose={() => setBilderbuchOpen(false)}
        onToggleSave={handleToggleSave}
        onOpenSaved={() => setSavedOpen(true)}
      />
    </div>
  );
}
