import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  Images,
  RotateCcw,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import type { AreaSelection, CategoryId, RankedSpot } from '../types';
import { CATEGORIES } from '../data/presets';
import { formatAnnualReaders, formatReviewCount } from '../utils/ranking';
import {
  getCardThumbUrl,
  getInstantBilderbuchPhotos,
  preloadImageUrl,
  preloadSpotGalleries,
  resolveSpotGallery,
  STATIC_CATEGORY_FALLBACKS,
  STATIC_CATEGORY_THUMB_FALLBACKS,
  toFastThumbUrl,
  type ResolvedGallery,
} from '../utils/photos';

import {
  CATEGORY_TAB_LABELS,
  formatCityDisplay,
  formatNumber,
  TRANSLATIONS,
  type Lang,
} from '../i18n';

interface BilderbuchDeckProps {
  lang: Lang;
  isOpen: boolean;
  spots: RankedSpot[];
  startIndex?: number;
  areaSelection: AreaSelection | null;
  activeCategory?: CategoryId | 'all';
  sortMode?: 'stars' | 'stars_x_reviews' | 'hidden_gems';
  onSortModeChange?: (mode: 'stars' | 'stars_x_reviews' | 'hidden_gems') => void;
  savedIds: Set<string>;
  onClose: () => void;
  onToggleSave: (spotId: string, forceSave?: boolean) => void;
  onOpenSaved: () => void;
  onSubmitCommunityRating?: (
    spotId: string,
    rating: number,
    tip: string
  ) => Promise<{ ok: boolean; error?: string }>;
}

export function BilderbuchDeck({
  lang,
  isOpen,
  spots,
  startIndex = 0,
  areaSelection,
  activeCategory = 'all',
  sortMode = 'stars_x_reviews',
  onSortModeChange,
  savedIds,
  onClose,
  onToggleSave,
  onOpenSaved,
  onSubmitCommunityRating,
}: BilderbuchDeckProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [galleryById, setGalleryById] = useState<Record<string, ResolvedGallery>>({});
  const [brokenUrls, setBrokenUrls] = useState<Set<string>>(new Set());
  const [photoReady, setPhotoReady] = useState(false);

  const [rateOpen, setRateOpen] = useState(false);
  const [draftStars, setDraftStars] = useState(5);
  const [draftTip, setDraftTip] = useState('');
  const [rateBusy, setRateBusy] = useState(false);
  const [rateDone, setRateDone] = useState(false);
  const [rateErr, setRateErr] = useState('');

  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [flyOutDir, setFlyOutDir] = useState<'left' | 'right' | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; pointerId: number; moved: boolean } | null>(
    null
  );

  useEffect(() => {
    if (!isOpen) return;
    setCurrentIndex(Math.max(0, Math.min(startIndex, Math.max(0, spots.length - 1))));
    setPhotoIndex(0);
    setHistory([]);
    setDragOffset({ x: 0, y: 0 });
    setFlyOutDir(null);
  }, [isOpen, startIndex, spots.length, sortMode]);

  useEffect(() => {
    setPhotoIndex(0);
    setRateOpen(false);
    setRateDone(false);
    setRateErr('');
    setDraftTip('');
    setDraftStars(5);
  }, [currentIndex]);

  const currentSpot = spots[currentIndex] || null;
  const prevSpot = spots.length > 1 ? spots[(currentIndex - 1 + spots.length) % spots.length] : null;
  const nextSpot = spots.length > 1 ? spots[(currentIndex + 1) % spots.length] : null;

  // Instant photo + preload next 3 and previous spot
  useEffect(() => {
    if (!isOpen || spots.length === 0) return;
    let active = true;

    const upcoming = [
      spots[currentIndex],
      spots[(currentIndex + 1) % spots.length],
      spots[(currentIndex + 2) % spots.length],
      spots[(currentIndex + 3) % spots.length],
      spots[(currentIndex - 1 + spots.length) % spots.length],
    ].filter((s): s is RankedSpot => Boolean(s));

    preloadSpotGalleries(upcoming);
    upcoming.forEach((spot) => {
      if (galleryById[spot.id]) return;
      resolveSpotGallery(spot).then((gal) => {
        if (!active) return;
        setGalleryById((prev) => (prev[spot.id] ? prev : { ...prev, [spot.id]: gal }));
      });
    });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, currentIndex, spots]);

  const currentPhotos = useMemo(() => {
    if (!currentSpot) return [];
    const gal = galleryById[currentSpot.id]?.photos || getInstantBilderbuchPhotos(currentSpot);
    const valid = gal.filter((u) => !brokenUrls.has(u));
    return valid.length > 0 ? valid : [STATIC_CATEGORY_FALLBACKS[currentSpot.category]];
  }, [currentSpot, galleryById, brokenUrls]);

  const safePhotoIdx = Math.min(photoIndex, Math.max(0, currentPhotos.length - 1));
  const activePhotoUrl = currentPhotos[safePhotoIdx];
  const activeAttribution = currentSpot?.photoAttributions?.[safePhotoIdx] || null;

  // Preload all angles of the active location so thumbnail taps feel instantaneous
  useEffect(() => {
    if (!isOpen || currentPhotos.length <= 1) return;
    currentPhotos.forEach((u) => preloadImageUrl(u));
  }, [isOpen, currentPhotos]);

  useEffect(() => {
    setPhotoReady(false);
  }, [activePhotoUrl]);

  const cycleSubPhoto = useCallback(
    (delta: -1 | 1) => {
      if (currentPhotos.length <= 1) return;
      setPhotoIndex((prev) => (prev + delta + currentPhotos.length) % currentPhotos.length);
    },
    [currentPhotos.length]
  );

  const stepPlace = useCallback(
    (delta: -1 | 1) => {
      if (spots.length === 0) return;
      setCurrentIndex((prev) => (prev + delta + spots.length) % spots.length);
    },
    [spots.length]
  );

  const commitSwipe = useCallback(
    (action: 'save' | 'skip') => {
      if (!currentSpot || flyOutDir) return;
      setFlyOutDir(action === 'save' ? 'right' : 'left');

      window.setTimeout(() => {
        setHistory((prev) => [...prev.slice(-25), currentIndex]);
        if (action === 'save') {
          onToggleSave(currentSpot.id, true);
        }
        setFlyOutDir(null);
        setDragOffset({ x: 0, y: 0 });
        setCurrentIndex((prev) => (prev + 1) % spots.length);
      }, 190);
    },
    [currentSpot, flyOutDir, currentIndex, onToggleSave, spots.length]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const prevIdx = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCurrentIndex(prevIdx);
  }, [history]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') setRateOpen(false);
        return;
      }
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepPlace(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepPlace(-1);
      } else if (e.key === 'Enter' || e.key === 'ArrowUp') {
        e.preventDefault();
        commitSwipe('save');
      } else if (e.key === 'Backspace' || e.key.toLowerCase() === 'x') {
        e.preventDefault();
        commitSwipe('skip');
      } else if (e.key === ' ' || e.key === 'Tab') {
        e.preventDefault();
        cycleSubPhoto(1);
      } else if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose, stepPlace, commitSwipe, cycleSubPhoto, handleUndo]);

  if (!isOpen || !currentSpot) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('button, a, input, textarea')) return;
    if (flyOutDir) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = (e.clientY - dragStartRef.current.y) * 0.18;
    if (Math.abs(dx) > 8) dragStartRef.current.moved = true;
    setDragOffset({ x: dx, y: dy });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const { x: startX, moved } = dragStartRef.current;
    const dx = e.clientX - startX;
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (dx > 90) {
      commitSwipe('save');
      return;
    }
    if (dx < -90) {
      commitSwipe('skip');
      return;
    }

    setDragOffset({ x: 0, y: 0 });
    if (!moved && currentPhotos.length > 1) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      cycleSubPhoto(relX < 0.35 ? -1 : 1);
    }
  };

  const t = TRANSLATIONS[lang].bilderbuch;
  const catLabels = CATEGORY_TAB_LABELS[lang];
  const cat = CATEGORIES[currentSpot.category];
  const isSaved = savedIds.has(currentSpot.id);
  const translateX = flyOutDir === 'right' ? 680 : flyOutDir === 'left' ? -680 : dragOffset.x;
  const translateY = flyOutDir ? -30 : dragOffset.y;
  const rotationDeg =
    flyOutDir === 'right' ? 10 : flyOutDir === 'left' ? -10 : dragOffset.x * 0.025;
  const saveOpacity =
    flyOutDir === 'right' ? 1 : Math.max(0, Math.min(1, (dragOffset.x - 24) / 80));
  const skipOpacity =
    flyOutDir === 'left' ? 1 : Math.max(0, Math.min(1, (-dragOffset.x - 24) / 80));

  const areaLabel =
    areaSelection?.type === 'radius'
      ? t.radiusLabel(areaSelection.radiusKm)
      : areaSelection?.type === 'polygon'
        ? t.drawnArea
        : t.germany;
  const scopeLabel =
    activeCategory !== 'all' ? `${areaLabel} · ${catLabels[activeCategory]}` : areaLabel;

  const prevThumb = prevSpot
    ? getCardThumbUrl(prevSpot) || STATIC_CATEGORY_THUMB_FALLBACKS[prevSpot.category]
    : null;
  const nextThumb = nextSpot
    ? getCardThumbUrl(nextSpot) || STATIC_CATEGORY_THUMB_FALLBACKS[nextSpot.category]
    : null;

  return (
    <div className="h-dvh-screen fixed inset-0 z-[1300] flex flex-col overflow-hidden bg-[#0F1512] text-[#FBF8F1] select-none">
      {/* Soft Ambient Color Halo from Current Photograph */}
      {activePhotoUrl && (
        <div
          className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-22 blur-3xl transition-all duration-500"
          style={{ backgroundImage: `url(${activePhotoUrl})` }}
        />
      )}

      {/* Minimal Glass Top Bar (iPhone Dynamic Island safe-area aware) */}
      <header className="pt-safe relative z-20 flex shrink-0 items-center justify-between gap-2 px-3 py-2.5 sm:h-14 sm:px-6 sm:py-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#FBF8F1]/12 px-3.5 text-xs font-medium text-[#FBF8F1] backdrop-blur-md transition hover:bg-[#FBF8F1]/22 sm:h-auto sm:px-3.5 sm:py-1.5"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{t.map}</span>
        </button>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="truncate text-xs font-medium text-white/75 tabular-nums">
            <span className="hidden sm:inline">{scopeLabel} · </span>
            {formatNumber(currentIndex + 1, lang)} / {formatNumber(spots.length, lang)}
          </div>
          {onSortModeChange && (
            <div className="hidden items-center rounded-full bg-[#FBF8F1]/10 p-0.5 backdrop-blur-md sm:inline-flex">
              <button
                type="button"
                onClick={() => onSortModeChange('stars_x_reviews')}
                className={`rounded-full px-3 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars_x_reviews'
                    ? 'bg-[#FBF8F1] text-[#18241E]'
                    : 'text-[#FBF8F1]/75 hover:text-[#FBF8F1]'
                }`}
              >
                {t.consensus}
              </button>
              <button
                type="button"
                onClick={() => onSortModeChange('stars')}
                className={`rounded-full px-3 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars'
                    ? 'bg-[#FBF8F1] text-[#18241E]'
                    : 'text-[#FBF8F1]/75 hover:text-[#FBF8F1]'
                }`}
              >
                {t.starsOnly}
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSaved();
          }}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[#FBF8F1] px-3.5 text-xs font-medium text-[#18241E] transition hover:bg-[#F6F3EC] sm:h-auto sm:px-3.5 sm:py-1.5"
        >
          <Heart className="h-3.5 w-3.5 fill-[#B85233] text-[#B85233]" />
          <span className="tabular-nums sm:hidden">{savedIds.size}</span>
          <span className="hidden tabular-nums sm:inline">{t.savedCount(savedIds.size)}</span>
        </button>
      </header>

      {/* Main Gallery Stage: Previous Peek | Active Hero Card | Next Place Peek */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center gap-4 px-2.5 py-1 sm:px-5 lg:gap-5 lg:px-6">
        {/* Left Peeking Preview of PREVIOUS Place (Desktop) */}
        {prevSpot && prevThumb && (
          <button
            type="button"
            onClick={() => stepPlace(-1)}
            aria-label={`Previous place: ${prevSpot.name}`}
            className="group relative hidden h-[76%] w-28 shrink-0 overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10 transition duration-300 hover:w-32 hover:ring-white/30 lg:block xl:w-36 xl:hover:w-40"
          >
            <img
              src={prevThumb}
              alt={prevSpot.name}
              className="h-full w-full object-cover opacity-45 transition duration-300 group-hover:scale-105 group-hover:opacity-75"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30" />
            <div className="absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-md transition group-hover:bg-white group-hover:text-[#0B0D12]">
                <ChevronLeft className="h-4.5 w-4.5" />
              </span>
            </div>
            <div className="absolute right-3 bottom-3.5 left-3 text-left">
              <div className="text-[10px] font-medium tracking-[0.04em] text-white/60 uppercase">
                {t.previous}
              </div>
              <div className="mt-0.5 line-clamp-2 text-xs font-semibold text-white/90">
                {prevSpot.name}
              </div>
            </div>
          </button>
        )}

        {/* Active Full-Bleed Location Card */}
        <div
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          style={{
            transform: `translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotationDeg}deg)`,
            transition: isDragging
              ? 'none'
              : 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
            opacity: flyOutDir ? 0.2 : 1,
            touchAction: 'none',
          }}
          className="group/card relative h-full max-h-[820px] w-full max-w-[1100px] cursor-grab overflow-hidden rounded-[24px] bg-[#151D19] shadow-[0_24px_70px_rgba(0,0,0,0.65)] ring-1 ring-[#FBF8F1]/14 active:cursor-grabbing"
        >
          {activePhotoUrl && (
            <img
              key={`${currentSpot.id}-${activePhotoUrl}`}
              src={activePhotoUrl}
              alt={currentSpot.name}
              draggable={false}
              decoding="async"
              onLoad={() => setPhotoReady(true)}
              onError={() => setBrokenUrls((prev) => new Set(prev).add(activePhotoUrl))}
              className={`h-full w-full object-cover transition-opacity duration-250 ${
                photoReady ? 'opacity-100' : 'opacity-85'
              }`}
            />
          )}

          {/* Crisp Top & Bottom Legibility Vignettes (Leaves Center 70% Pure Photo!) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/45 to-transparent" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-black/88 via-black/38 to-transparent" />

          {/* Top Bar inside Photo: Progress Bars + Crisp "Photo X of N" Pill */}
          {currentPhotos.length > 1 && (
            <div className="absolute top-3.5 right-4 left-4 z-20 flex flex-col gap-2">
              <div className="flex gap-1.5">
                {currentPhotos.map((u, idx) => (
                  <button
                    key={`${u}-${idx}`}
                    type="button"
                    aria-label={`Photo ${idx + 1} of ${currentPhotos.length}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoIndex(idx);
                    }}
                    className={`h-1 flex-1 rounded-full transition ${
                      idx === safePhotoIdx ? 'bg-white shadow-xs' : 'bg-white/30 hover:bg-white/60'
                    }`}
                  />
                ))}
              </div>
              <div className="flex justify-end">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-black/48 px-2.5 py-1 text-[11px] font-medium text-white/90 tabular-nums backdrop-blur-md">
                  <Images className="h-3 w-3 text-white/80" />
                  <span>{t.photoCounter(safePhotoIdx + 1, currentPhotos.length)}</span>
                </span>
              </div>
            </div>
          )}

          {/* Subtle In-Photo Angle Switcher Arrows (Clearly for THIS Location's Photos!) */}
          {currentPhotos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cycleSubPhoto(-1);
                }}
                aria-label={t.prevPhotoAria}
                className="absolute top-1/2 left-3.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-black/40 text-white/90 opacity-85 backdrop-blur-md transition hover:bg-white hover:text-[#111318] sm:opacity-0 sm:group-hover/card:opacity-100"
              >
                <ChevronLeft className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  cycleSubPhoto(1);
                }}
                aria-label={t.nextPhotoAria}
                className="absolute top-1/2 right-3.5 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-black/40 text-white/90 opacity-85 backdrop-blur-md transition hover:bg-white hover:text-[#111318] sm:opacity-0 sm:group-hover/card:opacity-100"
              >
                <ChevronRight className="h-4.5 w-4.5" />
              </button>
            </>
          )}

          {/* Swipe Stamps */}
          {saveOpacity > 0.05 && (
            <div
              style={{ opacity: saveOpacity }}
              className="pointer-events-none absolute top-14 left-8 z-20 -rotate-6 rounded-xl border-2 border-white bg-[#111318]/90 px-4 py-1.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              {t.saveStamp}
            </div>
          )}
          {skipOpacity > 0.05 && (
            <div
              style={{ opacity: skipOpacity }}
              className="pointer-events-none absolute top-14 right-8 z-20 rotate-6 rounded-xl border-2 border-white/65 bg-black/75 px-4 py-1.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              {t.skipStamp}
            </div>
          )}

          {/* Bottom Overlay: Clean Location Title + Interactive Multi-Photo Filmstrip + Google Maps */}
          <div className="absolute right-0 bottom-0 left-0 z-20 flex flex-col gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:gap-3.5 sm:p-7">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] font-medium text-white/85 tabular-nums sm:gap-2 sm:text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{catLabels[currentSpot.category]}</span>
                </span>
                <span className="text-white/45">·</span>
                <span>{formatCityDisplay(currentSpot.city, lang)}</span>
                {currentSpot.rating > 0 ? (
                  <>
                    <span className="text-white/45">·</span>
                      <span className="inline-flex items-center gap-1 text-white">
                        <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                        <span>{currentSpot.rating.toFixed(1)}</span>
                        {currentSpot.ratingSource === 'community' ? (
                          <span className="text-white/70">
                            · {t.communityCount(currentSpot.reviewCount)}
                          </span>
                        ) : currentSpot.reviewCount > 0 ? (
                          <span className="text-white/65">
                            ({formatReviewCount(currentSpot.reviewCount)})
                          </span>
                        ) : null}
                      </span>
                  </>
                ) : currentSpot.wikiViews && currentSpot.wikiViews > 0 ? (
                  <>
                    <span className="text-white/45">·</span>
                    <span className="inline-flex items-center gap-1 text-white/90">
                      <TrendingUp className="h-3 w-3 text-white/75" />
                      <span>{t.readersLabel(formatAnnualReaders(currentSpot.wikiViews, lang))}</span>
                    </span>
                  </>
                ) : null}
              </div>

              <h2 className="font-editorial mt-1 line-clamp-2 text-[26px] leading-[1.08] font-normal tracking-[-0.02em] text-[#FBF8F1] sm:mt-1.5 sm:text-[42px] sm:leading-[1.05]">
                {currentSpot.name}
              </h2>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-white/70 sm:text-[13px]">
                {currentSpot.subtitle && (
                  <p className="line-clamp-1 max-w-xl">{currentSpot.subtitle}</p>
                )}
                {activeAttribution && (
                  <span className="text-[11px] text-white/55">
                    {activeAttribution.uri ? (
                      <a
                        href={activeAttribution.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="hover:text-white hover:underline"
                      >
                        {t.photoCredit(activeAttribution.displayName)}
                      </a>
                    ) : (
                      t.photoCredit(activeAttribution.displayName)
                    )}
                  </span>
                )}
              </div>
              {currentSpot.communityTips && currentSpot.communityTips.length > 0 && (
                <p className="mt-1.5 line-clamp-1 max-w-xl text-xs text-amber-200/90">
                  „{currentSpot.communityTips[0].text}“
                </p>
              )}
            </div>

            {/* Right Cluster: Clickable Angle Filmstrip + Google Maps */}
            <div className="flex max-w-full shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end sm:gap-2.5">
              {currentPhotos.length > 1 && (
                <div className="no-scrollbar touch-scroll flex max-w-[65%] items-center gap-1.5 overflow-x-auto rounded-xl bg-black/45 p-1 backdrop-blur-md ring-1 ring-white/15 sm:max-w-none sm:rounded-2xl sm:p-1.5">
                  {currentPhotos.map((u, idx) => {
                    const active = idx === safePhotoIdx;
                    return (
                      <button
                        key={`thumb-${u}-${idx}`}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhotoIndex(idx);
                        }}
                        aria-label={`View photo ${idx + 1}`}
                        className={`relative h-8 w-11 shrink-0 overflow-hidden rounded-lg transition sm:h-10 sm:w-14 ${
                          active
                            ? 'ring-2 ring-white brightness-105'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={toFastThumbUrl(u)}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-2">
                {onSubmitCommunityRating && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRateOpen((o) => !o);
                      setRateErr('');
                    }}
                    className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white hover:text-[#111318] sm:h-auto sm:px-3.5 sm:py-2"
                  >
                    <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                    <span>{t.ratePlace}</span>
                  </button>
                )}
                <a
                  href={currentSpot.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-white/15 px-3.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white hover:text-[#111318] sm:h-auto sm:px-4 sm:py-2"
                >
                  <span>Google Maps</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          {/* Sleek Community ★ Rating & 1-Line Tip Micro-Popover */}
          {rateOpen && onSubmitCommunityRating && (
            <div
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute right-4 bottom-24 z-30 w-[calc(100%-2rem)] max-w-xs rounded-2xl border border-[#FBF8F1]/16 bg-[#151D19]/96 p-4 text-[#FBF8F1] shadow-2xl backdrop-blur-xl sm:right-7 sm:bottom-24"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{t.rateTitle}</span>
                <button
                  type="button"
                  onClick={() => setRateOpen(false)}
                  className="rounded-lg p-1 text-white/60 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {rateDone ? (
                <p className="mt-3 text-xs font-medium text-emerald-300">{t.ratedThanks}</p>
              ) : (
                <>
                  <div className="mt-3 flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setDraftStars(n)}
                        className="rounded-lg p-1 transition hover:scale-110"
                        aria-label={`${n} stars`}
                      >
                        <Star
                          className={`h-6 w-6 ${
                            n <= draftStars
                              ? 'fill-[#F59E0B] text-[#F59E0B]'
                              : 'text-white/30'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <input
                    type="text"
                    maxLength={140}
                    value={draftTip}
                    onChange={(e) => setDraftTip(e.target.value)}
                    placeholder={t.tipPlaceholder}
                    className="mt-3 h-10 w-full rounded-xl border border-white/15 bg-white/10 px-3 text-[16px] text-white outline-none placeholder:text-white/45 focus:border-white/40 sm:h-9 sm:text-xs"
                  />
                  {rateErr && <p className="mt-1.5 text-[11px] text-rose-300">{rateErr}</p>}
                  <button
                    type="button"
                    disabled={rateBusy}
                    onClick={async () => {
                      setRateBusy(true);
                      setRateErr('');
                      const res = await onSubmitCommunityRating(
                        currentSpot.id,
                        draftStars,
                        draftTip
                      );
                      setRateBusy(false);
                      if (res.ok) {
                        setRateDone(true);
                        window.setTimeout(() => setRateOpen(false), 1200);
                      } else {
                        setRateErr(res.error || 'Error');
                      }
                    }}
                    className="mt-3 h-9 w-full rounded-xl bg-white text-xs font-semibold text-[#111318] transition hover:bg-white/90 disabled:opacity-50"
                  >
                    {rateBusy ? t.savingRating : t.submitRating}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Peeking Preview of NEXT Place (Desktop) */}
        {nextSpot && nextThumb && (
          <button
            type="button"
            onClick={() => stepPlace(1)}
            aria-label={`${t.nextPlace}: ${nextSpot.name}`}
            className="group relative hidden h-[76%] w-28 shrink-0 overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10 transition duration-300 hover:w-32 hover:ring-white/30 lg:block xl:w-36 xl:hover:w-40"
          >
            <img
              src={nextThumb}
              alt={nextSpot.name}
              className="h-full w-full object-cover opacity-50 transition duration-300 group-hover:scale-105 group-hover:opacity-80"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30" />
            <div className="absolute inset-x-3 top-1/2 flex -translate-y-1/2 justify-center">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-black/55 text-white backdrop-blur-md transition group-hover:bg-white group-hover:text-[#111318]">
                <ChevronRight className="h-4.5 w-4.5" />
              </span>
            </div>
            <div className="absolute right-3 bottom-3.5 left-3 text-left">
              <div className="text-[10px] font-medium tracking-[0.04em] text-white/60 uppercase">
                {t.nextPlace}
              </div>
              <div className="mt-0.5 line-clamp-2 text-xs font-semibold text-white/90">
                {nextSpot.name}
              </div>
            </div>
          </button>
        )}
      </div>

      {/* Clean Bottom Action Bar (iPhone home-indicator safe area + 44px touch targets) */}
      <footer className="pb-safe relative z-20 flex shrink-0 items-center justify-center gap-2 px-3 pt-2.5 sm:gap-2.5 sm:px-4 sm:py-3.5">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0}
          aria-label={t.undo}
          title={t.undoTitle}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#FBF8F1]/10 text-[#FBF8F1]/80 transition hover:bg-[#FBF8F1]/20 disabled:opacity-25 sm:h-10 sm:w-10"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => commitSwipe('skip')}
          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FBF8F1]/12 px-4 text-xs font-semibold text-[#FBF8F1] transition hover:bg-[#FBF8F1]/22 active:scale-95 sm:h-10.5 sm:flex-none sm:gap-2 sm:px-5"
        >
          <X className="h-4 w-4" />
          <span>{t.skip}</span>
        </button>

        <button
          type="button"
          onClick={() => commitSwipe('save')}
          className={`inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-5 text-xs font-semibold transition active:scale-95 sm:h-10.5 sm:flex-none sm:gap-2 sm:px-6 ${
            isSaved
              ? 'bg-[#B85233] text-white shadow-md'
              : 'bg-[#FBF8F1] text-[#18241E] hover:bg-[#F6F3EC]'
          }`}
        >
          <Heart
            className={`h-4 w-4 ${
              isSaved ? 'fill-white text-white' : 'fill-[#B85233] text-[#B85233]'
            }`}
          />
          <span>{isSaved ? t.saved : t.save}</span>
        </button>

        {spots.length > 1 && (
          <button
            type="button"
            onClick={() => stepPlace(1)}
            aria-label={t.next}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl bg-white/12 px-3.5 text-xs font-medium text-white/90 transition hover:bg-white/22 active:scale-95 sm:h-10.5 sm:px-4 lg:hidden"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}

        <span className="ml-3 hidden text-[11px] text-white/40 xl:inline">
          {t.keyboardHint}
        </span>
      </footer>
    </div>
  );
}
