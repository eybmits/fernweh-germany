import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudRain,
  Heart,
  Info,
  List,
  LocateFixed,
  Map as MapIcon,
  Plus,
  Search,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AreaSelection,
  CategoryId,
  CommunitySpotSummary,
  HomeCity,
  MapDrawTool,
  RankedSpot,
  Spot,
} from './types';
import { CATEGORIES, CATEGORY_LIST, GERMAN_CITIES } from './data/presets';
import {
  formatAnnualReaders,
  formatReviewCount,
  isSpotInArea,
  rankSpots,
} from './utils/ranking';
import { loadGermanyAtlas } from './utils/atlasLoader';
import {
  fetchLiveAreaRatings,
  fetchMoreLiveAreaRatings,
  getRatingsProxyUrl,
  MIN_QUALITY_RATING,
  type LiveAreaResult,
  type LiveRatingPatch,
  type LiveTextPageCursor,
} from './utils/liveRatingsProxy';
import { fetchCommunityRatings, submitCommunityRating } from './utils/communityApi';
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

function findMatchingGermanCity(query: string): HomeCity | null {
  const q = query
    .trim()
    .toLowerCase()
    .replace(/ü/g, 'ue')
    .replace(/ö/g, 'oe')
    .replace(/ä/g, 'ae');
  if (q.length < 3) return null;
  for (const city of GERMAN_CITIES) {
    const cn = city.name
      .toLowerCase()
      .replace(/ü/g, 'ue')
      .replace(/ö/g, 'oe')
      .replace(/ä/g, 'ae');
    if (cn === q || cn.startsWith(q) || city.id === q) return city;
  }
  return null;
}

export default function App() {
  const [lang, setLang] = useState<Lang>(readInitialLang);
  const [spots, setSpots] = useState<Spot[]>([]);
  const [loading, setLoading] = useState(true);
  const [showStart, setShowStart] = useState(() => {
    try {
      return !new URLSearchParams(window.location.search).get('trip');
    } catch {
      return true;
    }
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId | 'all'>('all');
  const [sortMode, setSortMode] = useState<'stars' | 'stars_x_reviews' | 'hidden_gems'>(
    'stars_x_reviews'
  );
  const [rainSafeOnly, setRainSafeOnly] = useState(false);
  const [rankingInfoOpen, setRankingInfoOpen] = useState(false);

  const [drawTool, setDrawTool] = useState<MapDrawTool>('none');
  const [areaSelection, setAreaSelection] = useState<AreaSelection | null>(null);
  const [startCity, setStartCity] = useState<HomeCity | null>(null);
  const [visibleCount, setVisibleCount] = useState(40);
  const [showUnratedInArea, setShowUnratedInArea] = useState(false);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  // Live Google Places API (New) state (in memory only — never written to localStorage)
  const [liveRatingsById, setLiveRatingsById] = useState<Record<string, LiveRatingPatch>>({});
  const [liveExtraSpots, setLiveExtraSpots] = useState<Spot[]>([]);
  const [nextTextCursor, setNextTextCursor] = useState<LiveTextPageCursor | null>(null);
  const [loadingMoreGoogle, setLoadingMoreGoogle] = useState(false);
  const proxyInFlightRef = useRef<{
    key: string;
    promise: Promise<LiveAreaResult>;
  } | null>(null);
  const lastProxyKeyRef = useRef<string>('');

  // Fernweh's own persistent Community ★ ratings & 1-line tips (Firestore Free Tier)
  const [communityById, setCommunityById] = useState<Record<string, CommunitySpotSummary>>({});

  const [savedIdsList, setSavedIdsList] = useState<string[]>(readSavedIds);
  const [savedOpen, setSavedOpen] = useState(false);
  const [sharedTripBanner, setSharedTripBanner] = useState<number | null>(null);
  const appliedUrlTripRef = useRef(false);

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

  // Fast instant atlas load + non-blocking community summary fetch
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

    fetchCommunityRatings().then((summary) => {
      if (active && Object.keys(summary).length > 0) {
        setCommunityById(summary);
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Load shared trip link (?trip=id1,id2&from=munich) seamlessly on arrival
  useEffect(() => {
    if (appliedUrlTripRef.current || spots.length === 0) return;
    appliedUrlTripRef.current = true;
    try {
      const params = new URLSearchParams(window.location.search);
      const rawTrip = params.get('trip');
      if (!rawTrip) return;

      const byId = new Map(spots.map((s) => [s.id, s]));
      const ids = rawTrip
        .split(',')
        .map((s) => s.trim())
        .filter((id) => byId.has(id));
      if (ids.length === 0) return;

      setSavedIdsList((prev) => Array.from(new Set([...ids, ...prev])));
      setShowStart(false);
      setSavedOpen(true);
      setSharedTripBanner(ids.length);
      window.setTimeout(() => setSharedTripBanner(null), 4500);

      const fromId = params.get('from');
      if (fromId) {
        const foundCity = GERMAN_CITIES.find((c) => c.id === fromId) || null;
        if (foundCity) setStartCity(foundCity);
      }

      const first = byId.get(ids[0]);
      if (first) {
        setFocusTarget({ lat: first.lat, lng: first.lng, zoom: 9, nonce: Date.now() });
      }
    } catch {
      // ignore invalid URL params
    }
  }, [spots]);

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

  const allCombinedSpots = useMemo(() => {
    if (liveExtraSpots.length === 0) return spots;
    return [...spots, ...liveExtraSpots];
  }, [spots, liveExtraSpots]);

  const spotsById = useMemo(() => {
    const m = new Map<string, Spot>();
    allCombinedSpots.forEach((s) => m.set(s.id, s));
    return m;
  }, [allCombinedSpots]);

  const savedSpots = useMemo(
    () => savedIdsList.map((id) => spotsById.get(id)).filter((s): s is Spot => Boolean(s)),
    [savedIdsList, spotsById]
  );

  const filteredByAreaAndSearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allCombinedSpots.filter((s) => {
      if (areaSelection && !isSpotInArea(s, areaSelection)) return false;
      if (rainSafeOnly && s.weather === 'outdoor') return false;
      if (q) {
        const hay = `${s.name} ${s.city} ${s.subtitle} ${CATEGORIES[s.category].label} ${CATEGORIES[s.category].germanLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCombinedSpots, areaSelection, rainSafeOnly, searchQuery]);

  // Debounce text search before invoking hidden live-ratings proxy
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchQuery.trim()), 450);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const atlasCandidatesRef = useRef<Spot[]>(spots);
  atlasCandidatesRef.current = useMemo(() => {
    if (!areaSelection) return spots;
    return spots.filter((s) => isSpotInArea(s, areaSelection));
  }, [spots, areaSelection]);
  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;

  const proxyAreaKey = areaSelection
    ? areaSelection.type === 'radius'
      ? `r:${areaSelection.center[0].toFixed(3)},${areaSelection.center[1].toFixed(3)},${areaSelection.radiusKm}`
      : `p:${areaSelection.points.map(([a, b]) => `${a.toFixed(3)},${b.toFixed(3)}`).join(';')}`
    : 'none';
  const proxyRequestKey = `${lang}|${activeCategory}|${proxyAreaKey}|${debouncedSearch}`;

  // Reset Google-First unrated toggle & extra spots when area changes
  useEffect(() => {
    setShowUnratedInArea(false);
    setLiveExtraSpots([]);
    setNextTextCursor(null);
  }, [proxyAreaKey]);

  // Live Google ★ discovery via hidden Cloud Run proxy (never stores ratings to disk;
  // never auto-retries on 429/403; falls back silently to static atlas if capped)
  useEffect(() => {
    if (!getRatingsProxyUrl()) return;
    if (!areaSelectionRef.current && debouncedSearch.length < 3) return;
    if (lastProxyKeyRef.current === proxyRequestKey) return;

    let cancelled = false;
    let promise: Promise<LiveAreaResult>;
    if (proxyInFlightRef.current?.key === proxyRequestKey) {
      promise = proxyInFlightRef.current.promise;
    } else {
      promise = fetchLiveAreaRatings({
        areaSelection: areaSelectionRef.current,
        category: activeCategory,
        searchQuery: debouncedSearch,
        lang,
        candidateSpots: atlasCandidatesRef.current,
      });
      proxyInFlightRef.current = { key: proxyRequestKey, promise };
    }

    promise
      .then((res) => {
        if (cancelled) return;
        lastProxyKeyRef.current = proxyRequestKey;
        if (Object.keys(res.patches).length > 0) {
          setLiveRatingsById((prev) => ({ ...prev, ...res.patches }));
        }
        if (res.extraSpots.length > 0) {
          setLiveExtraSpots((prev) => {
            const byId = new Map(prev.map((s) => [s.id, s]));
            res.extraSpots.forEach((s) => byId.set(s.id, s));
            return Array.from(byId.values());
          });
        }
        setNextTextCursor(res.nextTextPage);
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

  const handleLoadMoreGoogle = useCallback(async () => {
    if (!nextTextCursor || loadingMoreGoogle) return;
    setLoadingMoreGoogle(true);
    try {
      const res = await fetchMoreLiveAreaRatings({
        cursor: nextTextCursor,
        areaSelection,
        category: activeCategory,
        candidateSpots: atlasCandidatesRef.current,
      });
      if (Object.keys(res.patches).length > 0) {
        setLiveRatingsById((prev) => ({ ...prev, ...res.patches }));
      }
      if (res.extraSpots.length > 0) {
        setLiveExtraSpots((prev) => {
          const byId = new Map(prev.map((s) => [s.id, s]));
          res.extraSpots.forEach((s) => byId.set(s.id, s));
          return Array.from(byId.values());
        });
      }
      setNextTextCursor(res.nextTextPage);
    } catch {
      // Stop pagination silently on 429/403 (never auto-retry)
      setNextTextCursor(null);
    } finally {
      setLoadingMoreGoogle(false);
    }
  }, [nextTextCursor, loadingMoreGoogle, areaSelection, activeCategory]);

  const rankedSpots: RankedSpot[] = useMemo(() => {
    const base =
      activeCategory === 'all'
        ? filteredByAreaAndSearch
        : filteredByAreaAndSearch.filter((s) => s.category === activeCategory);

    const hasLive = Object.keys(liveRatingsById).length > 0;
    const hasCommunity = Object.keys(communityById).length > 0;

    const enriched =
      hasLive || hasCommunity
        ? base.map((s) => {
            const live = liveRatingsById[s.id];
            const comm = communityById[s.id];
            if (!live && !comm) return s;

            // Live Google ★ takes precedence when present; otherwise Fernweh Community ★ shines cleanly
            const rating = live
              ? live.rating
              : s.rating > 0
                ? s.rating
                : comm
                  ? comm.avg
                  : 0;
            const reviewCount = live
              ? live.reviewCount
              : s.rating > 0
                ? s.reviewCount
                : comm
                  ? comm.count
                  : 0;
            const ratingSource = live
              ? 'google'
              : s.ratingSource
                ? s.ratingSource
                : comm
                  ? 'community'
                  : undefined;

            return {
              ...s,
              rating,
              reviewCount,
              ratingSource,
              googleMapsUrl: live?.googleMapsUrl || s.googleMapsUrl,
              communityRating: comm?.avg,
              communityCount: comm?.count,
              communityTips: comm?.tips,
            };
          })
        : base;

    // Strict 4.5★+ quality gate: hide any rated spot (Google or Community) scoring below 4.5★
    const qualityFiltered = enriched.filter(
      (s) => s.rating === 0 || s.rating >= MIN_QUALITY_RATING
    );

    return rankSpots(qualityFiltered, sortMode);
  }, [filteredByAreaAndSearch, activeCategory, sortMode, liveRatingsById, communityById]);

  // Google-First 4.5★+ Discovery Mode inside drawn areas: show only 4.5★+ rated spots cleanly,
  // tucking unrated Wikidata spots behind a 1-tap toggle as soon as live 4.5★+ spots exist
  const { displayedSpots, ratedCountInView, unratedHiddenCount } = useMemo(() => {
    const rated = rankedSpots.filter((s) => s.rating >= MIN_QUALITY_RATING);
    const shouldFoldUnrated =
      Boolean(areaSelection) && !showUnratedInArea && rated.length >= 1;
    if (shouldFoldUnrated) {
      return {
        displayedSpots: rated,
        ratedCountInView: rated.length,
        unratedHiddenCount: rankedSpots.length - rated.length,
      };
    }
    return {
      displayedSpots: rankedSpots,
      ratedCountInView: rated.length,
      unratedHiddenCount: 0,
    };
  }, [rankedSpots, areaSelection, showUnratedInArea]);

  useEffect(() => {
    setVisibleCount(40);
  }, [activeCategory, areaSelection, searchQuery, sortMode, rainSafeOnly, showUnratedInArea]);

  const matchedSearchCity = useMemo(() => findMatchingGermanCity(searchQuery), [searchQuery]);

  const handleToggleSave = useCallback((spotId: string, forceSave?: boolean) => {
    setSavedIdsList((prev) => {
      const exists = prev.includes(spotId);
      if (forceSave) return exists ? prev : [...prev, spotId];
      return exists ? prev.filter((id) => id !== spotId) : [...prev, spotId];
    });
  }, []);

  const handleOpenSpotInBilderbuch = useCallback(
    (spotId: string) => {
      const idx = displayedSpots.findIndex((s) => s.id === spotId);
      if (idx >= 0) {
        setBilderbuchStartIdx(idx);
      } else {
        setShowUnratedInArea(true);
        const fullIdx = rankedSpots.findIndex((s) => s.id === spotId);
        setBilderbuchStartIdx(fullIdx >= 0 ? fullIdx : 0);
      }
      setBilderbuchOpen(true);
    },
    [displayedSpots, rankedSpots]
  );

  const handleSelectStartCity = useCallback(
    (city: HomeCity | null) => {
      setStartCity(city);
      if (!city) return;
      const radiusKm = areaSelection?.type === 'radius' ? areaSelection.radiusKm : 75;
      setAreaSelection({
        type: 'radius',
        center: [city.lat, city.lng],
        radiusKm,
        label: city.name,
      });
      setDrawTool('none');
      setFocusTarget({ lat: city.lat, lng: city.lng, zoom: 8, nonce: Date.now() });
    },
    [areaSelection]
  );

  const handleUseGpsForRadius = useCallback(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const radiusKm = areaSelection?.type === 'radius' ? areaSelection.radiusKm : 75;
        const gpsCity: HomeCity = {
          id: 'gps',
          name: lang === 'de' ? 'Mein Standort' : 'My GPS',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setStartCity(gpsCity);
        setAreaSelection({
          type: 'radius',
          center: [pos.coords.latitude, pos.coords.longitude],
          radiusKm,
          label: gpsCity.name,
        });
        setFocusTarget({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          zoom: 8,
          nonce: Date.now(),
        });
      },
      () => {
        // user can pick city or click map to set center
      },
      { timeout: 6000 }
    );
  }, [areaSelection, lang]);

  const handleSubmitCommunityRating = useCallback(
    async (spotId: string, rating: number, tip: string) => {
      const res = await submitCommunityRating({ spotId, rating, tip });
      if (res.ok && res.summary) {
        setCommunityById((prev) => ({ ...prev, [spotId]: res.summary! }));
      }
      return { ok: res.ok, error: res.error };
    },
    []
  );

  if (showStart) {
    return (
      <StartPage
        lang={lang}
        onLangChange={setLang}
        totalCount={spots.length}
        spots={spots}
        onEnterMap={(initialTool) => {
          setShowStart(false);
          if (initialTool === 'draw') {
            setDrawTool('draw');
            setFocusTarget({ lat: 47.76, lng: 11.48, zoom: 8, nonce: Date.now() });
          } else if (initialTool === 'radius') {
            setDrawTool('radius');
            setAreaSelection({
              type: 'radius',
              center: [47.62, 11.42],
              radiusKm: 75,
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
      {/* Subtle Shared Trip Toast */}
      {sharedTripBanner !== null && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-[900] -translate-x-1/2 rounded-xl bg-[#111318] px-4 py-2 text-xs font-medium text-white shadow-xl">
          {t.workspace.sharedTripLoaded(sharedTripBanner)}
        </div>
      )}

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

      {/* Left Clean Self-Contained Panel */}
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

        {/* Clean Soft Search Input + Instant 1h Drive Shortcut When Typing a German City */}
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

          {matchedSearchCity && (
            <button
              type="button"
              onClick={() => {
                handleSelectStartCity(matchedSearchCity);
                setSearchQuery('');
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#111318] px-3 py-1.5 text-[11.5px] font-medium text-white transition hover:bg-[#262933]"
            >
              <LocateFixed className="h-3 w-3" />
              <span>{t.workspace.driveFromCity(matchedSearchCity.name)}</span>
            </button>
          )}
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

        {/* Scrollable Photo Feed */}
        <div className="touch-scroll pb-safe-lg flex-1 overflow-y-auto px-4 pt-3.5 md:px-5 md:pb-6">
          <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-[#717784] tabular-nums">
                {unratedHiddenCount > 0
                  ? t.workspace.liveRatedHeader(formatNumber(ratedCountInView, lang))
                  : t.workspace.placesCount(formatNumber(displayedSpots.length, lang))}
              </span>

              <button
                type="button"
                onClick={() => setRainSafeOnly((v) => !v)}
                title={t.workspace.rainSafeTitle}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-medium transition ${
                  rainSafeOnly
                    ? 'bg-[#111318] text-white'
                    : 'bg-[#F3F4F6] text-[#6B7280] hover:text-[#111318]'
                }`}
              >
                <CloudRain className="h-3 w-3" />
                <span>{t.workspace.rainSafe}</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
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
                onClick={() => setSortMode('hidden_gems')}
                className={`transition ${
                  sortMode === 'hidden_gems'
                    ? 'font-semibold text-[#111318]'
                    : 'text-[#8A909E] hover:text-[#111318]'
                }`}
              >
                {t.workspace.hiddenGems}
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
                    {t.workspace.rankingGemsTitle}
                  </strong>{' '}
                  {t.workspace.rankingGemsBody}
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
          ) : displayedSpots.length === 0 ? (
            <div className="mt-16 text-center">
              <p className="text-sm font-medium text-[#111318]">{t.workspace.noMatches}</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setAreaSelection(null);
                  setSearchQuery('');
                  setRainSafeOnly(false);
                }}
                className="mt-3 rounded-xl bg-[#111318] px-4 py-2 text-xs font-medium text-white"
              >
                {t.workspace.reset}
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 sm:gap-y-5">
                {displayedSpots.slice(0, visibleCount).map((spot, idx) => {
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
                            {spot.ratingSource === 'community' ? (
                              <span className="text-white/75">· {t.workspace.communityBadge}</span>
                            ) : spot.reviewCount > 0 ? (
                              <span className="text-white/70">
                                · {formatReviewCount(spot.reviewCount)}
                              </span>
                            ) : null}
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

              {/* Load next 20 live Google ★ places via nextPageToken */}
              {nextTextCursor && (
                <button
                  type="button"
                  disabled={loadingMoreGoogle}
                  onClick={handleLoadMoreGoogle}
                  className="mt-5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#111318] text-xs font-medium text-white transition hover:bg-[#262933] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>
                    {loadingMoreGoogle
                      ? t.workspace.loadingMoreGoogle
                      : t.workspace.loadMoreGoogle}
                  </span>
                </button>
              )}

              {/* Google-First Unrated Expand/Collapse Toggle */}
              {unratedHiddenCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowUnratedInArea(true)}
                  className="mt-3 h-10 w-full rounded-xl bg-[#F3F4F6] text-xs font-medium text-[#525866] transition hover:bg-[#E7E9EE] hover:text-[#111318]"
                >
                  {t.workspace.showUnratedToggle(formatNumber(unratedHiddenCount, lang))}
                </button>
              )}

              {Boolean(areaSelection) && showUnratedInArea && ratedCountInView >= 1 && (
                <button
                  type="button"
                  onClick={() => setShowUnratedInArea(false)}
                  className="mt-3 h-9 w-full rounded-xl border border-[#ECEEF2] bg-white text-xs font-medium text-[#6B7280] transition hover:text-[#111318]"
                >
                  {t.workspace.hideUnratedToggle}
                </button>
              )}

              {displayedSpots.length > visibleCount && (
                <button
                  type="button"
                  onClick={() => setVisibleCount((c) => c + 40)}
                  className="mt-4 h-11 w-full rounded-xl bg-[#F3F4F6] text-xs font-medium text-[#111318] transition hover:bg-[#E7E9EE] md:h-auto md:py-2.5"
                >
                  {t.workspace.showMore(
                    formatNumber(visibleCount, lang),
                    formatNumber(displayedSpots.length, lang)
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
          spots={displayedSpots}
          savedSpots={savedSpots}
          savedIds={savedIds}
          hoveredSpotId={hoveredSpotId}
          focusTarget={focusTarget}
          drawTool={drawTool}
          areaSelection={areaSelection}
          startCity={startCity}
          onToggleSave={(id) => handleToggleSave(id)}
          onOpenSpotInBilderbuch={handleOpenSpotInBilderbuch}
          onDrawToolChange={setDrawTool}
          onAreaSelectionChange={setAreaSelection}
          onSelectStartCity={handleSelectStartCity}
          onUseGpsForRadius={handleUseGpsForRadius}
          onOpenBilderbuch={() => {
            setBilderbuchStartIdx(0);
            setBilderbuchOpen(true);
          }}
        />
      </main>

      {/* Clean Saved Drawer (Optimized Multi-Stop Route + 1-Tap Shareable Trip Link) */}
      <SavedDrawer
        lang={lang}
        isOpen={savedOpen}
        savedSpots={savedSpots}
        startCity={startCity}
        onClose={() => setSavedOpen(false)}
        onRemove={(id) => handleToggleSave(id)}
        onClearAll={() => setSavedIdsList([])}
        onFocusSpot={(spot) => {
          setFocusTarget({ lat: spot.lat, lng: spot.lng, zoom: 11, nonce: Date.now() });
          setMobilePane('map');
        }}
      />

      {/* Full-Screen Visual Bilderbuch (With 1-Tap Community ★ Rating & Roadtrip Tip) */}
      <BilderbuchDeck
        lang={lang}
        isOpen={bilderbuchOpen}
        spots={displayedSpots}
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
        onSubmitCommunityRating={handleSubmitCommunityRating}
      />
    </div>
  );
}
