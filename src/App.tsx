import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Heart,
  Info,
  List,
  Map as MapIcon,
  Search,
  Star,
  TrendingUp,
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
import {
  formatAnnualReaders,
  formatReviewCount,
  isSpotInArea,
  rankSpots,
} from './utils/ranking';
import { loadGermanyAtlas } from './utils/atlasLoader';
import {
  fetchLiveAreaRatings,
  getRatingsProxyUrl,
  type LiveRatingPatch,
} from './utils/liveRatingsProxy';
import {
  CATEGORY_TAB_LABELS,
  formatCityDisplay,
  formatNumber,
  LS_LANG,
  readInitialLang,
  TRANSLATIONS,
  type Lang,
} from './i18n';
import { StartPage } from './components/StartPage';
import { MapCanvas } from './components/MapCanvas';
import { BilderbuchDeck } from './components/BilderbuchDeck';
import { SavedDrawer } from './components/SavedDrawer';
import { SpotPhoto } from './components/SpotPhoto';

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
  const [lang, setLang] = useState<Lang>(readInitialLang);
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
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [liveRatingsById, setLiveRatingsById] = useState<Record<string, LiveRatingPatch>>({});
  const proxyInFlightRef = useRef<{
    key: string;
    promise: Promise<Record<string, LiveRatingPatch>>;
  } | null>(null);
  const lastProxyKeyRef = useRef<string>('');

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

  const t = TRANSLATIONS[lang];
  const catLabels = CATEGORY_TAB_LABELS[lang];
  const savedIds = useMemo(() => new Set(savedIdsList), [savedIdsList]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TRANSLATIONS[lang].docTitle;
    try {
      localStorage.setItem(LS_LANG, lang);
    } catch {
      // ignore
    }
  }, [lang]);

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
        const hay = `${s.name} ${s.city} ${s.subtitle} ${CATEGORIES[s.category].label} ${CATEGORIES[s.category].germanLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [spots, areaSelection, searchQuery]);

  // Debounce text search before checking optional hidden live-ratings proxy
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 450);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const filteredCandidatesRef = useRef<Spot[]>(filteredByAreaAndSearch);
  filteredCandidatesRef.current = filteredByAreaAndSearch;
  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;

  const proxyAreaKey = areaSelection
    ? areaSelection.type === 'radius'
      ? `r:${areaSelection.center[0].toFixed(3)},${areaSelection.center[1].toFixed(3)},${areaSelection.radiusKm}`
      : `p:${areaSelection.points.map(([a, b]) => `${a.toFixed(3)},${b.toFixed(3)}`).join(';')}`
    : 'none';
  const proxyRequestKey = `${lang}|${activeCategory}|${proxyAreaKey}|${debouncedSearch}`;

  // Optional live Google ★ enrichment via hidden Cloudflare Worker proxy (never stores ratings to disk;
  // never auto-retries on 429/403; falls back silently to static atlas if proxy is unset or capped)
  useEffect(() => {
    if (!getRatingsProxyUrl()) return;
    if (!areaSelectionRef.current && debouncedSearch.length < 3) return;
    if (lastProxyKeyRef.current === proxyRequestKey) return;

    let cancelled = false;
    let promise: Promise<Record<string, LiveRatingPatch>>;
    if (proxyInFlightRef.current?.key === proxyRequestKey) {
      promise = proxyInFlightRef.current.promise;
    } else {
      promise = fetchLiveAreaRatings({
        areaSelection: areaSelectionRef.current,
        category: activeCategory,
        searchQuery: debouncedSearch,
        lang,
        candidateSpots: filteredCandidatesRef.current,
      });
      proxyInFlightRef.current = { key: proxyRequestKey, promise };
    }

    promise
      .then((patches) => {
        if (cancelled) return;
        lastProxyKeyRef.current = proxyRequestKey;
        if (Object.keys(patches).length > 0) {
          setLiveRatingsById((prev) => ({ ...prev, ...patches }));
        }
      })
      .catch(() => {
        // Latch on 429 / 403 / network error so we never auto-retry; static atlas stays visible
        if (!cancelled) lastProxyKeyRef.current = proxyRequestKey;
      })
      .finally(() => {
        if (proxyInFlightRef.current?.key === proxyRequestKey) {
          proxyInFlightRef.current = null;
        }
      });

    return () => {
      cancelled = true;
    };
  }, [proxyRequestKey, lang, activeCategory, debouncedSearch]);

  const rankedSpots: RankedSpot[] = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? filteredByAreaAndSearch
        : filteredByAreaAndSearch.filter((s) => s.category === activeCategory);
    const enriched =
      Object.keys(liveRatingsById).length > 0
        ? base.map((s) => {
            const live = liveRatingsById[s.id];
            if (!live) return s;
            return {
              ...s,
              rating: live.rating,
              reviewCount: live.reviewCount,
              googleMapsUrl: live.googleMapsUrl || s.googleMapsUrl,
            };
          })
        : base;
    return rankSpots(enriched, sortMode);
  }, [filteredByAreaAndSearch, activeCategory, sortMode, liveRatingsById]);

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
        lang={lang}
        onLangChange={setLang}
        totalCount={spots.length}
        spots={spots}
        onEnterMap={(initialTool) => {
          setShowStart(false);
          if (initialTool === 'radius') {
            setDrawTool('radius');
            setAreaSelection({
              type: 'radius',
              center: [47.62, 11.42],
              radiusKm: 95,
            });
            setFocusTarget({ lat: 47.62, lng: 11.42, zoom: 8, nonce: Date.now() });
          }
        }}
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
    <div className="h-dvh-screen flex w-screen flex-col overflow-hidden bg-white text-[#111318] md:flex-row">
      {/* Mobile Compact Header (iPhone Dynamic Island & 44px touch targets) */}
      <div className="pt-safe flex shrink-0 items-center justify-between gap-2 border-b border-[#EFEFEF] bg-white px-4 py-2 md:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowStart(true)}
            className="py-1 text-[17px] font-semibold tracking-[-0.03em] text-[#111318]"
          >
            fernweh
          </button>
          <button
            type="button"
            onClick={() => setLang((l) => (l === 'de' ? 'en' : 'de'))}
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

      {/* Left Clean Self-Contained Panel (No Top Bilderbuch Button, No API Key Required) */}
      <aside
        className={`${
          mobilePane === 'grid' ? 'flex min-h-0 flex-1 md:flex-none' : 'hidden md:flex'
        } z-[500] w-full shrink-0 flex-col border-r border-[#EFEFEF] bg-white md:h-full md:w-[436px] lg:w-[476px]`}
      >
        {/* Top Row inside Sidebar: Brand + DE/EN + Saved */}
        <div className="hidden items-center justify-between px-5 pt-4 pb-3 md:flex">
          <div className="flex items-baseline gap-3">
            <button
              type="button"
              onClick={() => setShowStart(true)}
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
                onClick={() => setLang('de')}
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
                onClick={() => setLang('en')}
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

        {/* Clean Soft Search Input (16px on mobile prevents iOS Safari auto-zoom) */}
        <div className="px-4 pt-3 pb-2 md:px-5 md:pt-0 md:pb-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
            <input
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.workspace.searchPlaceholder}
              className="h-11 w-full rounded-xl bg-[#F3F4F6] pr-9 pl-10 text-[16px] text-[#111318] outline-none transition placeholder:text-[#9CA3AF] focus:bg-[#F8F9FB] focus:shadow-[0_0_0_2px_rgba(17,19,24,0.08)] md:h-10 md:text-[13px]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.workspace.clearSearch}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-[#9CA3AF] hover:text-[#111318]"
              >
                <X className="h-4 w-4 md:h-3.5 md:w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Minimalist Underline Category Tabs (18 Categories) */}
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

        {/* Scrollable Photo Feed (No 'Bewertet' Toggle) */}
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
                <p className="mt-1.5">
                  <strong className="font-semibold text-[#111318]">
                    {t.workspace.rankingReadersTitle}
                  </strong>{' '}
                  {t.workspace.rankingReadersBody}
                </p>
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-5">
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
                  setSearchQuery('');
                }}
                className="mt-3 rounded-xl bg-[#111318] px-4 py-2 text-xs font-medium text-white"
              >
                {t.workspace.reset}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-5">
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
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-[#F3F4F6]">
                        <SpotPhoto spot={spot} className="h-full w-full" />

                        {spot.rating > 0 ? (
                          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-black/62 px-2 py-0.5 text-[10.5px] font-medium text-white tabular-nums backdrop-blur-md">
                            <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                            <span>{spot.rating.toFixed(1)}</span>
                            {spot.reviewCount > 0 && (
                              <span className="text-white/70">
                                · {formatReviewCount(spot.reviewCount)}
                              </span>
                            )}
                          </span>
                        ) : spot.wikiViews && spot.wikiViews > 0 ? (
                          <span
                            title={t.workspace.annualReadersTooltip(
                              formatNumber(spot.wikiViews, lang)
                            )}
                            className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-black/52 px-2 py-0.5 text-[10.5px] font-medium text-white/95 tabular-nums backdrop-blur-md"
                          >
                            <TrendingUp className="h-2.5 w-2.5 text-white/80" />
                            <span>{formatAnnualReaders(spot.wikiViews, lang)}</span>
                          </span>
                        ) : spot.wikiSitelinks && spot.wikiSitelinks > 0 ? (
                          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-black/50 px-2 py-0.5 text-[10.5px] font-medium text-white/90 tabular-nums backdrop-blur-md">
                            <TrendingUp className="h-2.5 w-2.5 text-white/75" />
                            <span>{t.workspace.langsSuffix(spot.wikiSitelinks)}</span>
                          </span>
                        ) : null}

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
                      </div>
                    </article>
                  );
                })}
              </div>

              {rankedSpots.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 40)}
                  className="mt-6 h-11 w-full rounded-xl bg-[#F3F4F6] text-xs font-medium text-[#111318] transition hover:bg-[#E7E9EE] md:h-auto md:py-2.5"
                >
                  {t.workspace.showMore(
                    formatNumber(visibleCount, lang),
                    formatNumber(rankedSpots.length, lang)
                  )}
                </button>
              )}
            </>
          )}
        </div>
      </aside>

      {/* Right 100% Full-Bleed Map */}
      <main
        className={`${mobilePane === 'map' ? 'block' : 'hidden md:block'} relative min-h-0 flex-1`}
      >
        <MapCanvas
          lang={lang}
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
        lang={lang}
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
