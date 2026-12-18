import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Heart,
  RotateCcw,
  Star,
  X,
} from 'lucide-react';
import type { AreaSelection, CategoryId, RankedSpot } from '../types';
import { CATEGORIES } from '../data/presets';
import { formatReviewCount } from '../utils/ranking';
import {
  getInstantBilderbuchPhotos,
  preloadImageUrl,
  preloadSpotGalleries,
  resolveSpotGallery,
  STATIC_CATEGORY_FALLBACKS,
  type ResolvedGallery,
} from '../utils/photos';

interface BilderbuchDeckProps {
  isOpen: boolean;
  spots: RankedSpot[];
  startIndex?: number;
  areaSelection: AreaSelection | null;
  activeCategory?: CategoryId | 'all';
  sortMode?: 'stars' | 'stars_x_reviews';
  onSortModeChange?: (mode: 'stars' | 'stars_x_reviews') => void;
  savedIds: Set<string>;
  onClose: () => void;
  onToggleSave: (spotId: string, forceSave?: boolean) => void;
  onOpenSaved: () => void;
}

export function BilderbuchDeck({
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
}: BilderbuchDeckProps) {
  const [currentIndex, setCurrentIndex] = useState(startIndex);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [history, setHistory] = useState<number[]>([]);
  const [galleryById, setGalleryById] = useState<Record<string, ResolvedGallery>>({});
  const [brokenUrls, setBrokenUrls] = useState<Set<string>>(new Set());
  const [photoReady, setPhotoReady] = useState(false);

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
  }, [currentIndex]);

  const currentSpot = spots[currentIndex] || null;

  // Instant photo + preload next 4 spots
  useEffect(() => {
    if (!isOpen || spots.length === 0) return;
    let active = true;

    const upcoming = [
      spots[currentIndex],
      spots[currentIndex + 1],
      spots[currentIndex + 2],
      spots[currentIndex + 3],
      spots[currentIndex - 1],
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

  // Preload remaining angles of current spot so tapping feels instantaneous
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
    if ((e.target as HTMLElement)?.closest('button, a')) return;
    if (flyOutDir) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId, moved: false };
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = (e.clientY - dragStartRef.current.y) * 0.2;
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

  const cat = CATEGORIES[currentSpot.category];
  const isSaved = savedIds.has(currentSpot.id);
  const translateX = flyOutDir === 'right' ? 680 : flyOutDir === 'left' ? -680 : dragOffset.x;
  const translateY = flyOutDir ? -35 : dragOffset.y;
  const rotationDeg =
    flyOutDir === 'right' ? 12 : flyOutDir === 'left' ? -12 : dragOffset.x * 0.03;
  const saveOpacity =
    flyOutDir === 'right' ? 1 : Math.max(0, Math.min(1, (dragOffset.x - 24) / 80));
  const skipOpacity =
    flyOutDir === 'left' ? 1 : Math.max(0, Math.min(1, (-dragOffset.x - 24) / 80));

  const areaLabel =
    areaSelection?.type === 'radius'
      ? `${areaSelection.radiusKm} km radius`
      : areaSelection?.type === 'polygon'
        ? 'Drawn area'
        : 'Germany';
  const scopeLabel =
    activeCategory !== 'all' ? `${areaLabel} · ${CATEGORIES[activeCategory].shortLabel}` : areaLabel;

  return (
    <div className="fixed inset-0 z-[1300] flex flex-col overflow-hidden bg-[#090A0D] text-white select-none">
      {/* Subtle Ambient Photo Glow */}
      {activePhotoUrl && (
        <div
          className="pointer-events-none absolute inset-0 scale-110 bg-cover bg-center opacity-20 blur-3xl transition-all duration-500"
          style={{ backgroundImage: `url(${activePhotoUrl})` }}
        />
      )}

      {/* Minimal Top Bar */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white/20"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Map</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="text-xs font-medium text-white/70 tabular-nums">
            {scopeLabel} · {(currentIndex + 1).toLocaleString()} / {spots.length.toLocaleString()}
          </div>
          {onSortModeChange && (
            <div className="hidden items-center rounded-full bg-white/10 p-0.5 backdrop-blur-md sm:inline-flex">
              <button
                type="button"
                onClick={() => onSortModeChange('stars_x_reviews')}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars_x_reviews'
                    ? 'bg-white text-[#0B0D12]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Consensus
              </button>
              <button
                type="button"
                onClick={() => onSortModeChange('stars')}
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                  sortMode === 'stars'
                    ? 'bg-white text-[#0B0D12]'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                Stars only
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
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-medium text-[#0B0D12] transition hover:bg-white/90"
        >
          <Heart className="h-3.5 w-3.5 fill-[#0B0D12]" />
          <span className="tabular-nums">Saved ({savedIds.size})</span>
        </button>
      </header>

      {/* Full-Bleed Visual Stage */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-3 py-1.5 sm:px-14">
        <button
          type="button"
          onClick={() => stepPlace(-1)}
          aria-label="Previous"
          className="absolute left-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white hover:text-[#171715] sm:flex"
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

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
          className="relative h-full w-full max-w-5xl cursor-grab overflow-hidden rounded-2xl bg-[#1A1A18] shadow-2xl active:cursor-grabbing"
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
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                photoReady ? 'opacity-100' : 'opacity-85'
              }`}
            />
          )}

          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/82 via-transparent to-black/28" />

          {/* Multi-photo Story Bars */}
          {currentPhotos.length > 1 && (
            <div className="absolute top-3 right-4 left-4 z-20 flex gap-1.5">
              {currentPhotos.map((u, idx) => (
                <button
                  key={`${u}-${idx}`}
                  type="button"
                  aria-label={`Photo ${idx + 1}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIndex(idx);
                  }}
                  className={`h-1 flex-1 rounded-full transition ${
                    idx === safePhotoIdx ? 'bg-white' : 'bg-white/35 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}

          {/* Swipe Stamps */}
          {saveOpacity > 0.05 && (
            <div
              style={{ opacity: saveOpacity }}
              className="pointer-events-none absolute top-10 left-8 z-20 -rotate-6 rounded-full border-2 border-white bg-[#0B0D12]/90 px-4 py-1.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              Save
            </div>
          )}
          {skipOpacity > 0.05 && (
            <div
              style={{ opacity: skipOpacity }}
              className="pointer-events-none absolute top-10 right-8 z-20 rotate-6 rounded-full border-2 border-white/65 bg-black/75 px-4 py-1.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              Skip
            </div>
          )}

          {/* Clean Minimal Caption */}
          <div className="absolute right-0 bottom-0 left-0 z-10 flex items-end justify-between gap-4 p-5 sm:p-8">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs font-medium text-white/80 tabular-nums">
                <span>{cat.shortLabel}</span>
                <span>·</span>
                <span>{currentSpot.city}</span>
                {currentSpot.rating > 0 && (
                  <>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 text-white">
                      <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                      {currentSpot.rating.toFixed(1)}
                      {currentSpot.reviewCount > 0 && (
                        <span className="text-white/65">
                          ({formatReviewCount(currentSpot.reviewCount)})
                        </span>
                      )}
                    </span>
                  </>
                )}
              </div>

              <h2 className="mt-1.5 text-3xl leading-[1.05] font-semibold tracking-[-0.03em] text-white sm:text-[44px]">
                {currentSpot.name}
              </h2>
            </div>

            <a
              href={currentSpot.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-xs font-medium text-white backdrop-blur-md transition hover:bg-white hover:text-[#0B0D12]"
            >
              <span>Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>

        <button
          type="button"
          onClick={() => stepPlace(1)}
          aria-label="Next"
          className="absolute right-3 z-20 hidden h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur-md transition hover:bg-white hover:text-[#171715] sm:flex"
        >
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>

      {/* Minimal Bottom Controls */}
      <footer className="relative z-20 flex shrink-0 items-center justify-center gap-3 px-4 py-3.5">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0}
          aria-label="Undo"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white/80 transition hover:bg-white/20 disabled:opacity-25"
        >
          <RotateCcw className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={() => commitSwipe('skip')}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-white/12 px-6 text-xs font-semibold text-white transition hover:bg-white/22 active:scale-95"
        >
          <X className="h-4 w-4" />
          <span>Skip</span>
        </button>

        <button
          type="button"
          onClick={() => commitSwipe('save')}
          className={`inline-flex h-11 items-center gap-2 rounded-full px-6 text-xs font-semibold transition active:scale-95 ${
            isSaved
              ? 'bg-white/20 text-white ring-1 ring-white/50'
              : 'bg-white text-[#0B0D12] hover:bg-white/90'
          }`}
        >
          <Heart className={`h-4 w-4 ${isSaved ? 'fill-white' : 'fill-[#0B0D12]'}`} />
          <span>{isSaved ? 'Saved' : 'Save'}</span>
        </button>
      </footer>
    </div>
  );
}
