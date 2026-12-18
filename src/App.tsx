import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  ExternalLink,
  Heart,
  Info,
  KeyRound,
  List,
  Map as MapIcon,
  RefreshCw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type {
  AreaSelection,
  CategoryId,
  MapBounds,
  MapDrawTool,
  RankedSpot,
  Spot,
} from './types';
import { CATEGORY_LIST } from './data/presets';
import { formatReviewCount, rankSpots } from './utils/ranking';
import {
  CATEGORY_TAB_LABELS,
  formatCityDisplay,
  formatNumber,
  LS_LANG,
  readInitialLang,
  TRANSLATIONS,
  type Lang,
} from './i18n';
import {
  getActiveGoogleMapsApiKey,
  getEnvGoogleMapsApiKey,
  MAPS_DEMO_KEY_URL,
  setSessionGoogleMapsApiKey,
} from './utils/googleMapsConfig';
import { hydrateSavedPlaceIds, searchLiveGooglePlaces } from './utils/googlePlacesLive';
import { StartPage } from './components/StartPage';
import { GoogleMapCanvas } from './components/GoogleMapCanvas';
import { BilderbuchDeck } from './components/BilderbuchDeck';
import { SavedDrawer } from './components/SavedDrawer';
import { SpotPhoto } from './components/SpotPhoto';

// Store ONLY Google Place IDs indefinitely (permitted under Google Maps Platform Terms of Service).
// Never cache Google ratings, review counts, or photo URIs in localStorage.
const LS_SAVED_PLACE_IDS = 'fernweh_saved_place_ids_v1';

function readSavedPlaceIds(): string[] {
  try {
    const raw = localStorage.getItem(LS_SAVED_PLACE_IDS);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function serializeArea(area: AreaSelection | null): string {
  if (!area) return 'none';
  if (area.type === 'radius') {
    return `r:${area.center[0].toFixed(3)},${area.center[1].toFixed(3)},${area.radiusKm}`;
  }
  return `p:${area.points.map(([lat, lng]) => `${lat.toFixed(3)},${lng.toFixed(3)}`).join(';')}`;
}

function serializeBounds(b: MapBounds | null): string {
  if (!b) return 'de';
  return `${b.south.toFixed(3)},${b.west.toFixed(3)},${b.north.toFixed(3)},${b.east.toFixed(3)}`;
}

interface LiveWorkspaceProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  onBackToStart: () => void;
  canChangeKey: boolean;
  onResetKey: () => void;
  initialRadiusTool?: boolean;
}

function LiveWorkspace({
  lang,
  onLangChange,
  onBackToStart,
  canChangeKey,
  onResetKey,
  initialRadiusTool = false,
}: LiveWorkspaceProps) {
  const placesLib = useMapsLibrary('places');

  const [spots, setSpots] = useState<Spot[]>([]);
  const [isSearching, setIsSearching] = useState(true);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<'stars' | 'stars_x_reviews'>('stars_x_reviews');
  const [rankingInfoOpen, setRankingInfoOpen] = useState(false);

  const [drawTool, setDrawTool] = useState<MapDrawTool>(initialRadiusTool ? 'radius' : 'none');
  const [areaSelection, setAreaSelection] = useState<AreaSelection | null>(() =>
    initialRadiusTool
      ? { type: 'radius', center: [47.62, 11.42], radiusKm: 50 }
      : null
  );
  const [searchViewport, setSearchViewport] = useState<MapBounds | null>(null);
  const [areaDirty, setAreaDirty] = useState(false);

  const [savedIdsList, setSavedIdsList] = useState<string[]>(readSavedPlaceIds);
  const [hydratedSavedById, setHydratedSavedById] = useState<Record<string, Spot>>({});
  const [savedOpen, setSavedOpen] = useState(false);

  const [bilderbuchOpen, setBilderbuchOpen] = useState(false);
  const [bilderbuchStartIdx, setBilderbuchStartIdx] = useState(0);

  const [hoveredSpotId, setHoveredSpotId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom: number;
    nonce: number;
  } | null>(() =>
    initialRadiusTool ? { lat: 47.62, lng: 11.42, zoom: 8, nonce: Date.now() } : null
  );
  const [mobilePane, setMobilePane] = useState<'grid' | 'map'>('map');

  // Request-loop & quota guardrails (shared across React StrictMode double-mounts; no auto-retry on errors)
  const inFlightRef = useRef<{ key: string; promise: Promise<Spot[]> } | null>(null);
  const lastFetchedKeyRef = useRef<string>('');
  const hydratedKeysRef = useRef<Record<string, boolean>>({});
  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;
  const searchViewportRef = useRef(searchViewport);
  searchViewportRef.current = searchViewport;

  const t = TRANSLATIONS[lang];
  const catLabels = CATEGORY_TAB_LABELS[lang];
  const savedIds = useMemo(() => new Set(savedIdsList), [savedIdsList]);
  const savedIdsRef = useRef(savedIds);
  savedIdsRef.current = savedIds;
  const searchErrorFallbackRef = useRef(t.workspace.searchError);
  searchErrorFallbackRef.current = t.workspace.searchError;

  // Debounce text search input (>= 450ms) so typing never spams billable Places API requests
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 450);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Persist ONLY Google Place IDs to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LS_SAVED_PLACE_IDS, JSON.stringify(savedIdsList));
    } catch {
      // ignore
    }
  }, [savedIdsList]);

  // Escape key closes overlays cleanly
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

  // Primitive serialized requestKey for live Places API (New) search
  const areaKey = serializeArea(areaSelection);
  const viewportKey = serializeBounds(searchViewport);
  const requestKey = `${lang}|${activeCategory}|${debouncedQuery}|${areaKey}|${viewportKey}|${retryNonce}`;

  useEffect(() => {
    if (!placesLib) return;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    setIsSearching(true);
    setSearchError(null);

    let promise: Promise<Spot[]>;
    if (inFlightRef.current && inFlightRef.current.key === requestKey) {
      promise = inFlightRef.current.promise;
    } else {
      promise = searchLiveGooglePlaces({
        placesLib,
        lang,
        category: activeCategory,
        searchQuery: debouncedQuery,
        areaSelection: areaSelectionRef.current,
        viewportBounds: searchViewportRef.current,
      });
      inFlightRef.current = { key: requestKey, promise };
    }

    promise
      .then((liveSpots) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setSpots(liveSpots);
        setAreaDirty(false);
        setIsSearching(false);

        // Keep live in-memory map updated for any already-saved place IDs
        setHydratedSavedById((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const s of liveSpots) {
            if (savedIdsRef.current.has(s.id) && !next[s.id]) {
              next[s.id] = s;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        // Latch key on error so failed / 429 / 403 requests NEVER auto-retry in a loop
        lastFetchedKeyRef.current = requestKey;
        setIsSearching(false);
        setSearchError(err instanceof Error ? err.message : searchErrorFallbackRef.current);
      })
      .finally(() => {
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, requestKey, lang, activeCategory, debouncedQuery]);

  // Re-hydrate any saved Google Place IDs that aren't in the current search result yet
  const savedIdsKey = savedIdsList.join(',');
  useEffect(() => {
    if (!placesLib || !savedIdsKey) return;
    const ids = savedIdsKey.split(',').filter(Boolean);
    const missing = ids.filter((id) => !hydratedKeysRef.current[id]);
    if (missing.length === 0) return;
    missing.forEach((id) => {
      hydratedKeysRef.current[id] = true;
    });

    let cancelled = false;
    hydrateSavedPlaceIds(placesLib, missing, lang)
      .then((fetched) => {
        if (cancelled || fetched.length === 0) return;
        setHydratedSavedById((prev) => {
          const next = { ...prev };
          fetched.forEach((s) => {
            next[s.id] = s;
          });
          return next;
        });
      })
      .catch(() => {
        // never auto-retry on error
      });

    return () => {
      cancelled = true;
    };
  }, [placesLib, savedIdsKey, lang]);

  const rankedSpots: RankedSpot[] = useMemo(() => rankSpots(spots, sortMode), [spots, sortMode]);

  const liveById = useMemo(() => {
    const dict: Record<string, Spot> = { ...hydratedSavedById };
    spots.forEach((s) => {
      dict[s.id] = s;
    });
    return dict;
  }, [spots, hydratedSavedById]);

  const savedSpots = useMemo(
    () => savedIdsList.map((id) => liveById[id]).filter((s): s is Spot => Boolean(s)),
    [savedIdsList, liveById]
  );

  const handleToggleSave = useCallback(
    (spotId: string, forceSave?: boolean) => {
      const found = liveById[spotId];
      if (found) {
        setHydratedSavedById((prev) => (prev[spotId] ? prev : { ...prev, [spotId]: found }));
      }
      setSavedIdsList((prev) => {
        const exists = prev.includes(spotId);
        if (forceSave) return exists ? prev : [...prev, spotId];
        return exists ? prev.filter((id) => id !== spotId) : [...prev, spotId];
      });
    },
    [liveById]
  );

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
        const radiusKm = areaSelection?.type === 'radius' ? areaSelection.radiusKm : 45;
        setAreaSelection({
          type: 'radius',
          center: [pos.coords.latitude, pos.coords.longitude],
          radiusKm,
        });
        setFocusTarget({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          zoom: 9,
          nonce: Date.now(),
        });
      },
      () => {
        // user can click map to set center
      },
      { timeout: 6000 }
    );
  };

  const handleSearchViewport = useCallback((bounds: MapBounds) => {
    setAreaSelection(null);
    setSearchViewport(bounds);
    setAreaDirty(false);
  }, []);

  const handleViewportMoved = useCallback(() => {
    setAreaDirty(true);
  }, []);

  return (
    <div className="h-dvh-screen flex w-screen flex-col overflow-hidden bg-white text-[#111318] md:flex-row">
      {/* Mobile Compact Header (iPhone Dynamic Island & 44px touch targets) */}
      <div className="pt-safe flex shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF] bg-white px-4 py-2 md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToStart}
            className="py-1 text-[17px] font-semibold tracking-[-0.03em] text-[#111318]"
          >
            fernweh
          </button>
          <button
            type="button"
            onClick={() => onLangChange(lang === 'de' ? 'en' : 'de')}
            aria-label="Switch language"
            className="rounded-md bg-[#F3F4F6] px-2 py-1 text-[11px] font-semibold text-[#525866] uppercase"
          >
            {lang === 'de' ? 'DE' : 'EN'}
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-xl bg-[#F3F4F6] p-0.5">
            <button
              type="button"
              onClick={() => setMobilePane('grid')}
              className={`inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-medium transition ${
                mobilePane === 'grid' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              {t.workspace.list}
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('map')}
              className={`inline-flex h-8 items-center gap-1 rounded-[9px] px-2.5 text-[12px] font-medium transition ${
                mobilePane === 'map' ? 'bg-white text-[#111318] shadow-xs' : 'text-[#6B7280]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              {t.workspace.map}
            </button>
          </div>

          {canChangeKey && (
            <button
              type="button"
              onClick={onResetKey}
              aria-label={t.workspace.changeKey}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#6B7280]"
            >
              <KeyRound className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSavedOpen((o) => !o)}
            aria-label={t.workspace.savedAria(savedIds.size)}
            className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#F3F4F6] px-2.5 text-xs font-medium text-[#111318]"
          >
            <Heart className={`h-3.5 w-3.5 ${savedIds.size > 0 ? 'fill-[#111318]' : ''}`} />
            <span className="tabular-nums">{savedIds.size}</span>
          </button>
        </div>
      </div>

      {/* Left Self-Contained Sidebar */}
      <aside
        className={`${
          mobilePane === 'grid' ? 'flex min-h-0 flex-1 md:flex-none' : 'hidden md:flex'
        } z-[500] w-full shrink-0 flex-col border-r border-[#EFEFEF] bg-white md:h-full md:w-[436px] lg:w-[476px]`}
      >
        {/* Top Row inside Sidebar */}
        <div className="hidden items-center justify-between px-5 pt-4 pb-3 md:flex">
          <div className="flex items-baseline gap-3">
            <button
              type="button"
              onClick={onBackToStart}
              title={t.workspace.backToStart}
              className="text-[19px] font-semibold tracking-[-0.035em] text-[#111318] transition hover:opacity-65"
            >
              fernweh
            </button>

            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center gap-1 text-[11px] tracking-[0.02em]"
            >
              <button
                type="button"
                onClick={() => onLangChange('de')}
                className={`transition ${
                  lang === 'de'
                    ? 'font-semibold text-[#111318]'
                    : 'text-[#9CA3AF] hover:text-[#111318]'
                }`}
              >
                DE
              </button>
              <span className="text-[#D1D5DB]">/</span>
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`transition ${
                  lang === 'en'
                    ? 'font-semibold text-[#111318]'
                    : 'text-[#9CA3AF] hover:text-[#111318]'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {canChangeKey && (
              <button
                type="button"
                onClick={onResetKey}
                title={t.workspace.changeKey}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg px-2 text-[11px] font-medium text-[#8A909E] transition hover:bg-[#F3F4F6] hover:text-[#111318]"
              >
                <KeyRound className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSavedOpen((o) => !o)}
              aria-label={t.workspace.savedAria(savedIds.size)}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition ${
                savedOpen || savedIds.size > 0
                  ? 'bg-[#F3F4F6] text-[#111318]'
                  : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111318]'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${savedIds.size > 0 ? 'fill-[#111318] text-[#111318]' : ''}`}
              />
              {savedIds.size > 0 && <span className="tabular-nums">{savedIds.size}</span>}
            </button>
          </div>
        </div>

        {/* Clean Soft Search Input (16px on mobile prevents iOS Safari auto-zoom) */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setDebouncedQuery(searchInput.trim());
          }}
          className="px-4 pt-3 pb-2 md:px-5 md:pt-0 md:pb-2.5"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              enterKeyHint="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t.workspace.searchPlaceholder}
              className="h-11 w-full rounded-xl bg-[#F3F4F6] pr-9 pl-10 text-[16px] text-[#111318] outline-none transition placeholder:text-[#9CA3AF] focus:bg-[#F8F9FB] focus:shadow-[0_0_0_2px_rgba(17,19,24,0.08)] md:h-10 md:text-[13px]"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                aria-label={t.workspace.clearSearch}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#9CA3AF] hover:text-[#111318]"
              >
                <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
              </button>
            )}
          </div>
        </form>

        {/* Minimalist Underline Category Tabs */}
        <div className="scroll-fade-x no-scrollbar touch-scroll flex shrink-0 items-center gap-5 overflow-x-auto border-b border-[#EFEFEF] px-4 md:px-5">
          <button
            type="button"
            onClick={() => setActiveCategory('all')}
            className={`relative shrink-0 py-3 text-[13px] font-medium transition md:py-2.5 md:text-[12.5px] ${
              activeCategory === 'all' ? 'text-[#111318]' : 'text-[#717784] hover:text-[#111318]'
            }`}
          >
            {catLabels.all}
            {activeCategory === 'all' && (
              <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#111318]" />
            )}
          </button>

          {CATEGORY_LIST.map((cat) => {
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(active ? 'all' : cat.id)}
                className={`relative shrink-0 py-3 text-[13px] font-medium transition md:py-2.5 md:text-[12.5px] ${
                  active ? 'text-[#111318]' : 'text-[#717784] hover:text-[#111318]'
                }`}
              >
                {catLabels[cat.id]}
                {active && (
                  <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-[#111318]" />
                )}
              </button>
            );
          })}
          <span className="w-4 shrink-0" aria-hidden="true" />
        </div>

        {/* Scrollable Photo Feed — 100% Live Google ★ Rated */}
        <div className="touch-scroll pb-safe-lg flex-1 overflow-y-auto px-4 pt-3.5 md:px-5 md:pb-6">
          <div className="relative mb-4 flex items-center justify-between gap-2 text-xs">
            <span className="text-[#717784] tabular-nums">
              {t.workspace.placesCount(formatNumber(rankedSpots.length, lang))}
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setSortMode('stars_x_reviews')}
                className={`transition ${
                  sortMode === 'stars_x_reviews'
                    ? 'font-semibold text-[#111318]'
                    : 'text-[#8A909E] hover:text-[#111318]'
                }`}
              >
                {t.workspace.consensus}
              </button>

              <button
                type="button"
                onClick={() => setSortMode('stars')}
                className={`transition ${
                  sortMode === 'stars'
                    ? 'font-semibold text-[#111318]'
                    : 'text-[#8A909E] hover:text-[#111318]'
                }`}
              >
                {t.workspace.stars}
              </button>

              <button
                type="button"
                onClick={() => setRankingInfoOpen((v) => !v)}
                aria-label={t.workspace.rankingInfoAria}
                className="text-[#9CA3AF] transition hover:text-[#111318]"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </div>

            {rankingInfoOpen && (
              <div className="absolute top-7 right-0 z-30 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#ECEEF2] bg-white p-4 text-xs leading-relaxed text-[#5B6270] shadow-[0_16px_40px_rgba(17,19,24,0.12)]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#111318]">{t.workspace.rankingTitle}</span>
                  <button
                    type="button"
                    onClick={() => setRankingInfoOpen(false)}
                    className="rounded-full p-0.5 text-[#9CA3AF] hover:text-[#111318]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-2">
                  <strong className="font-semibold text-[#111318]">
                    {t.workspace.rankingConsensusTitle}
                  </strong>{' '}
                  {t.workspace.rankingConsensusBody}
                </p>
                <p className="mt-1.5">
                  <strong className="font-semibold text-[#111318]">
                    {t.workspace.rankingStarsTitle}
                  </strong>{' '}
                  {t.workspace.rankingStarsBody}
                </p>
                <p className="mt-1.5 text-[11px] text-[#717784]">{t.workspace.rankingLiveBody}</p>
              </div>
            )}
          </div>

          {searchError ? (
            <div className="mt-12 rounded-2xl border border-red-100 bg-red-50/50 p-5 text-center">
              <AlertCircle className="mx-auto h-5 w-5 text-red-600" />
              <p className="mt-2 text-xs font-medium text-red-900">{t.workspace.searchError}</p>
              <p className="mt-1 text-[11px] text-red-700/80">{searchError}</p>
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRetryNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#111318] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#262933]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{t.workspace.retry}</span>
                </button>
                {canChangeKey && (
                  <button
                    type="button"
                    onClick={onResetKey}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-medium text-[#111318] ring-1 ring-black/10 hover:bg-[#F3F4F6]"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>{t.workspace.changeKey}</span>
                  </button>
                )}
              </div>
            </div>
          ) : isSearching && rankedSpots.length === 0 ? (
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n}>
                  <div className="aspect-[4/3] animate-pulse rounded-2xl bg-[#F3F4F6]" />
                  <div className="mt-2.5 h-3.5 w-3/4 animate-pulse rounded bg-[#F3F4F6]" />
                  <div className="mt-1.5 h-3 w-1/2 animate-pulse rounded bg-[#F3F4F6]" />
                </div>
              ))}
            </div>
          ) : rankedSpots.length === 0 ? (
            <div className="mt-16 text-center">
              <p className="text-sm font-medium text-[#111318]">{t.workspace.noMatches}</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setAreaSelection(null);
                  setSearchViewport(null);
                  setSearchInput('');
                  setDebouncedQuery('');
                }}
                className="mt-3 rounded-xl bg-[#111318] px-4 py-2 text-xs font-medium text-white"
              >
                {t.workspace.reset}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-5">
              {rankedSpots.map((spot, idx) => {
                const isSaved = savedIds.has(spot.id);
                const photoAttr = spot.photoAttributions?.[0];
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
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F3F4F6]">
                      <SpotPhoto spot={spot} className="h-full w-full" />

                      <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-black/68 px-2 py-0.5 text-[10.5px] font-medium text-white tabular-nums backdrop-blur-md">
                        <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                        <span>{spot.rating.toFixed(1)}</span>
                        <span className="text-white/75">
                          · {formatReviewCount(spot.reviewCount)}
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleSave(spot.id);
                        }}
                        aria-label={isSaved ? t.workspace.unsave : t.workspace.save}
                        className={`absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-lg backdrop-blur-md transition md:h-7 md:w-7 ${
                          isSaved
                            ? 'bg-[#111318] text-white'
                            : 'bg-white/88 text-[#111318] opacity-100 hover:bg-white md:opacity-0 md:group-hover:opacity-100'
                        }`}
                      >
                        <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-white' : ''}`} />
                      </button>
                    </div>

                    <div className="mt-2">
                      <h3 className="truncate text-[13px] font-medium tracking-[-0.01em] text-[#111318]">
                        {spot.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[12px] text-[#717784]">
                        {formatCityDisplay(spot.city, lang)}
                      </p>
                      {photoAttr && (
                        <p className="mt-0.5 truncate text-[10px] text-[#A0A6B4]">
                          {photoAttr.uri ? (
                            <a
                              href={photoAttr.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="hover:text-[#525866] hover:underline"
                            >
                              © {photoAttr.displayName}
                            </a>
                          ) : (
                            `© ${photoAttr.displayName}`
                          )}
                        </p>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Right Full-Bleed Live Google Map */}
      <main
        className={`${mobilePane === 'map' ? 'block' : 'hidden md:block'} relative min-h-0 flex-1`}
      >
        <GoogleMapCanvas
          lang={lang}
          spots={rankedSpots}
          savedSpots={savedSpots}
          savedIds={savedIds}
          hoveredSpotId={hoveredSpotId}
          focusTarget={focusTarget}
          drawTool={drawTool}
          areaSelection={areaSelection}
          isSearching={isSearching}
          areaDirty={areaDirty}
          onSearchViewport={handleSearchViewport}
          onViewportMoved={handleViewportMoved}
          onToggleSave={(id) => handleToggleSave(id)}
          onOpenSpotInBilderbuch={handleOpenSpotInBilderbuch}
          onDrawToolChange={setDrawTool}
          onAreaSelectionChange={(area) => {
            setAreaSelection(area);
            if (area) setSearchViewport(null);
          }}
          onUseGpsForRadius={handleUseGpsForRadius}
          onOpenBilderbuch={() => {
            setBilderbuchStartIdx(0);
            setBilderbuchOpen(true);
          }}
        />
      </main>

      {/* Clean Saved Drawer */}
      <SavedDrawer
        lang={lang}
        isOpen={savedOpen}
        savedSpots={savedSpots}
        onClose={() => setSavedOpen(false)}
        onRemove={(id) => handleToggleSave(id)}
        onClearAll={() => setSavedIdsList([])}
        onFocusSpot={(spot) => {
          setFocusTarget({ lat: spot.lat, lng: spot.lng, zoom: 12, nonce: Date.now() });
          setMobilePane('map');
        }}
      />

      {/* Full-Screen Visual Bilderbuch */}
      <BilderbuchDeck
        lang={lang}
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

export default function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang);
  const [showStart, setShowStart] = useState(true);
  const [initialRadiusTool, setInitialRadiusTool] = useState(false);

  const envKey = getEnvGoogleMapsApiKey();
  const [apiKey, setApiKey] = useState<string>(getActiveGoogleMapsApiKey);
  const [keyDraft, setKeyDraft] = useState('');

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang].docTitle;
    try {
      localStorage.setItem(LS_LANG, lang);
    } catch {
      // ignore
    }
  }, [lang]);

  if (showStart) {
    return (
      <StartPage
        lang={lang}
        onLangChange={setLang}
        onEnterMap={(tool) => {
          setInitialRadiusTool(tool === 'radius');
          setShowStart(false);
        }}
      />
    );
  }

  // Clean session-scoped API key setup screen when VITE_GOOGLE_MAPS_API_KEY is not bundled
  if (!apiKey) {
    return (
      <div className="min-h-dvh-screen pt-safe pb-safe flex w-full flex-col bg-white text-[#111318]">
        <header className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5 sm:h-16 sm:px-10">
          <button
            type="button"
            onClick={() => setShowStart(true)}
            className="text-[19px] font-semibold tracking-[-0.035em] text-[#111318] transition hover:opacity-65"
          >
            fernweh
          </button>

          <div className="inline-flex items-center gap-1.5 text-[12px] tracking-[0.02em]">
            <button
              type="button"
              onClick={() => setLang('de')}
              className={
                lang === 'de'
                  ? 'font-semibold text-[#111318]'
                  : 'text-[#9CA3AF] hover:text-[#111318]'
              }
            >
              DE
            </button>
            <span className="text-[#D1D5DB]">/</span>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={
                lang === 'en'
                  ? 'font-semibold text-[#111318]'
                  : 'text-[#9CA3AF] hover:text-[#111318]'
              }
            >
              EN
            </button>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center px-6 pb-16">
          <div className="rounded-2xl border border-[#ECEEF2] bg-white p-6 shadow-[0_18px_48px_-24px_rgba(17,19,24,0.14)] sm:p-8">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#111318]">
              <KeyRound className="h-5 w-5" />
            </div>

            <h1 className="mt-4 text-xl font-semibold tracking-[-0.03em] text-[#111318]">
              {t.workspace.connectKeyTitle}
            </h1>
            <p className="mt-2 text-[13.5px] leading-relaxed text-[#525866]">
              {t.workspace.connectKeyDesc}
            </p>

            <ol className="mt-5 space-y-2 border-y border-[#EFEFEF] py-4 text-[13px] text-[#374151]">
              {t.workspace.connectKeySteps.map((stepText, idx) => (
                <li key={stepText} className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[11px] font-semibold text-[#8A909E] tabular-nums">
                    0{idx + 1}
                  </span>
                  <span>{stepText}</span>
                </li>
              ))}
            </ol>

            <a
              href={MAPS_DEMO_KEY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F3F4F6] px-4 text-[13px] font-medium text-[#111318] transition hover:bg-[#E7E9EE]"
            >
              <span>{t.workspace.getDemoKey}</span>
              <ExternalLink className="h-3.5 w-3.5 text-[#525866]" />
            </a>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = keyDraft.trim();
                if (!clean) return;
                setSessionGoogleMapsApiKey(clean);
                setApiKey(clean);
              }}
              className="mt-4 flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={t.workspace.keyPlaceholder}
                autoComplete="off"
                className="h-11 flex-1 rounded-xl bg-[#F3F4F6] px-3.5 text-[16px] text-[#111318] outline-none placeholder:text-[#9CA3AF] focus:bg-[#F8F9FB] focus:shadow-[0_0_0_2px_rgba(17,19,24,0.10)] sm:h-10.5 sm:text-[13px]"
              />
              <button
                type="submit"
                disabled={!keyDraft.trim()}
                className="h-11 rounded-xl bg-[#111318] px-5 text-[14px] font-medium text-white transition hover:bg-[#262933] disabled:opacity-35 sm:h-10.5 sm:text-[13px]"
              >
                {t.workspace.connect}
              </button>
            </form>

            <p className="mt-4 text-[11.5px] leading-relaxed text-[#8A909E]">
              {t.workspace.demoKeyDisclaimer}
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <APIProvider
      key={apiKey}
      apiKey={apiKey}
      language={lang}
      region="DE"
      libraries={['maps', 'marker', 'places', 'geometry']}
    >
      <LiveWorkspace
        lang={lang}
        onLangChange={setLang}
        onBackToStart={() => setShowStart(true)}
        canChangeKey={!envKey}
        onResetKey={() => {
          setSessionGoogleMapsApiKey('');
          setKeyDraft('');
          setApiKey('');
        }}
        initialRadiusTool={initialRadiusTool}
      />
    </APIProvider>
  );
}
