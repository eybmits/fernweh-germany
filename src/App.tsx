import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Heart,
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

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<'stars' | 'stars_x_reviews'>('stars_x_reviews');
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
      else if (drawTool !== 'none') setDrawTool('none');
      else if (savedOpen) setSavedOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bilderbuchOpen, drawTool, savedOpen]);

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

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#F6F4EF] text-[#171715]">
      {/* Ultra-Clean Top Bar — ONLY Wordmark, Search, Bilderbuch, Saved */}
      <header className="z-[600] flex h-13 shrink-0 items-center justify-between gap-3 border-b border-[#E5E1D8] bg-white px-4">
        <button
          type="button"
          onClick={() => {
            setActiveCategory('all');
            setSearchQuery('');
            setAreaSelection(null);
            setDrawTool('none');
            setFocusTarget({ lat: 51.1657, lng: 10.4515, zoom: 6, nonce: Date.now() });
          }}
          className="font-display shrink-0 text-[26px] leading-none tracking-[-0.015em] text-[#171715] transition hover:opacity-75"
        >
          Fernweh
        </button>

        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8C877E]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search castles, lakes, spas, Bogenschießen, cities…"
            className="h-9 w-full rounded-lg border border-[#E5E1D8] bg-[#F6F4EF] pr-8 pl-9 text-xs text-[#171715] outline-none transition placeholder:text-[#8C877E] focus:border-[#171715] focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-[#78716C] hover:text-[#171715]"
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
            className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#171715] px-3 text-xs font-medium text-white transition hover:bg-[#1C3D32] disabled:opacity-40"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Bilderbuch</span>
          </button>

          <button
            type="button"
            onClick={() => setSavedOpen((o) => !o)}
            className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
              savedOpen || savedIds.size > 0
                ? 'border-[#171715] bg-[#FAF9F6] text-[#171715]'
                : 'border-[#DDD8CE] bg-white text-[#57534E] hover:border-[#171715] hover:text-[#171715]'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${savedIds.size > 0 ? 'fill-[#171715] text-[#171715]' : ''}`}
            />
            <span className="font-mono-num">{savedIds.size}</span>
          </button>
        </div>
      </header>

      {/* Mobile Grid / Map Toggle */}
      <div className="flex shrink-0 items-center justify-between border-b border-[#E5E1D8] bg-white px-3 py-1.5 md:hidden">
        <span className="font-mono-num text-[11px] text-[#6B6860]">
          {rankedSpots.length.toLocaleString()} places
        </span>
        <div className="flex rounded-lg border border-[#E5E1D8] bg-[#F6F4EF] p-0.5">
          <button
            type="button"
            onClick={() => setMobilePane('grid')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
              mobilePane === 'grid' ? 'bg-white text-[#171715] shadow-2xs' : 'text-[#6B6860]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Photos
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('map')}
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium ${
              mobilePane === 'map' ? 'bg-white text-[#171715] shadow-2xs' : 'text-[#6B6860]'
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Map
          </button>
        </div>
      </div>

      {/* Main Split Workspace: Visual Photo Grid + 60fps Map */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Visual Inspiration Panel */}
        <section
          className={`${
            mobilePane === 'grid' ? 'flex' : 'hidden md:flex'
          } h-full w-full shrink-0 flex-col border-r border-[#E5E1D8] bg-[#F6F4EF] md:w-[410px] lg:w-[450px]`}
        >
          {/* Single Clean Category Strip */}
          <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[#E5E1D8] bg-white px-3 py-2.5">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                activeCategory === 'all'
                  ? 'bg-[#171715] text-white'
                  : 'text-[#57534E] hover:bg-[#F6F4EF] hover:text-[#171715]'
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
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-[#171715] text-white'
                      : 'text-[#57534E] hover:bg-[#F6F4EF] hover:text-[#171715]'
                  }`}
                >
                  <CategoryIcon category={cat.id} className="h-3.5 w-3.5 opacity-80" />
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Slim Sort Bar: Count + Stars / Stars × Reviews */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#E5E1D8] bg-[#FAF9F6] px-3 py-1.5">
            <span className="font-mono-num text-[11px] text-[#6B6860]">
              {rankedSpots.length.toLocaleString()} places
            </span>
            <div className="inline-flex rounded-lg border border-[#E5E1D8] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setSortMode('stars')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars'
                    ? 'bg-[#171715] text-white'
                    : 'text-[#57534E] hover:text-[#171715]'
                }`}
              >
                ★ Stars
              </button>
              <button
                type="button"
                onClick={() => setSortMode('stars_x_reviews')}
                className={`rounded-md px-2 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars_x_reviews'
                    ? 'bg-[#171715] text-white'
                    : 'text-[#57534E] hover:text-[#171715]'
                }`}
              >
                ★ × Reviews
              </button>
            </div>
          </div>

          {/* 2-Column Visual Photo Grid — Zero Text Overload */}
          <div className="flex-1 overflow-y-auto p-3">
            {loading ? (
              <div className="grid grid-cols-2 gap-2.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="aspect-[4/3] animate-pulse rounded-xl bg-[#EAE6DD]" />
                ))}
              </div>
            ) : rankedSpots.length === 0 ? (
              <div className="mt-12 text-center">
                <p className="text-sm font-medium text-[#171715]">No places in this selection</p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCategory('all');
                    setAreaSelection(null);
                    setSearchQuery('');
                  }}
                  className="mt-3 rounded-lg bg-[#171715] px-3.5 py-1.5 text-xs font-medium text-white"
                >
                  Reset
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2.5">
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
                        className="group cursor-pointer overflow-hidden rounded-xl border border-[#E5E1D8] bg-white transition hover:border-[#171715]"
                      >
                        <div className="relative aspect-[16/11] w-full">
                          <SpotPhoto spot={spot} className="h-full w-full" />

                          {spot.rating > 0 && (
                            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/72 px-1.5 py-0.5 font-mono-num text-[10px] font-semibold text-white backdrop-blur-xs">
                              <Star className="h-2.5 w-2.5 fill-[#EAB308] text-[#EAB308]" />
                              <span>{spot.rating.toFixed(1)}</span>
                              {spot.reviewCount > 0 && (
                                <span className="font-normal text-white/70">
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
                            className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-xs transition ${
                              isSaved
                                ? 'bg-[#171715] text-white'
                                : 'bg-white/85 text-[#171715] hover:bg-white'
                            }`}
                          >
                            <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-white' : ''}`} />
                          </button>
                        </div>

                        <div className="px-2.5 py-2">
                          <h3 className="truncate text-xs font-semibold text-[#171715]">
                            {spot.name}
                          </h3>
                          <p className="mt-0.5 truncate text-[11px] text-[#78716C]">{spot.city}</p>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {rankedSpots.length > visibleCount && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + 40)}
                    className="mt-3 w-full rounded-xl border border-[#DDD8CE] bg-white py-2.5 text-xs font-medium text-[#171715] transition hover:border-[#171715]"
                  >
                    Show more ({visibleCount} of {rankedSpots.length.toLocaleString()})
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

        {/* Minimal Saved Drawer */}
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
