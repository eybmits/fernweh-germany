import { useEffect, useState } from 'react';
import {
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CloudRain,
  ExternalLink,
  Heart,
  Lightbulb,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Star,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import type { HomeCity, RankedSpot, Spot } from '../types';
import { CATEGORIES } from '../data/presets';
import {
  estimateDriveLeg,
  findNearbySpots,
  formatDurationMinutes,
  formatReviewCount,
} from '../utils/ranking';
import { resolveSpotGallery } from '../utils/photos';
import { CategoryIcon } from './CategoryIcon';

interface SpotDetailModalProps {
  spot: RankedSpot;
  allSpots: Spot[];
  homeCity: HomeCity | null;
  isInTrip: boolean;
  isFavorite: boolean;
  isVisited: boolean;
  tripStopNumber?: number;
  hasGoogleKey: boolean;
  onClose: () => void;
  onToggleTrip: (spotId: string) => void;
  onToggleFavorite: (spotId: string) => void;
  onToggleVisited: (spotId: string) => void;
  onSelectNearby: (spot: Spot) => void;
  onEnrichLive: (spot: Spot) => Promise<void>;
}

const PRICE_LABEL: Record<Spot['priceTier'], string> = {
  free: 'Free',
  low: 'Budget (€)',
  medium: 'Moderate (€€)',
};

export function SpotDetailModal({
  spot,
  allSpots,
  homeCity,
  isInTrip,
  isFavorite,
  isVisited,
  tripStopNumber,
  hasGoogleKey,
  onClose,
  onToggleTrip,
  onToggleFavorite,
  onToggleVisited,
  onSelectNearby,
  onEnrichLive,
}: SpotDetailModalProps) {
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);
  const [gallery, setGallery] = useState<string[]>(() =>
    spot.photoUrls?.length ? spot.photoUrls : spot.photoUrl ? [spot.photoUrl] : []
  );
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const cat = CATEGORIES[spot.category];
  const nearby = findNearbySpots(spot, allSpots, 4);
  const fromHomeLeg = homeCity ? estimateDriveLeg(homeCity, spot) : null;

  useEffect(() => {
    let active = true;
    setActivePhotoIdx(0);
    setGallery(spot.photoUrls?.length ? spot.photoUrls : spot.photoUrl ? [spot.photoUrl] : []);
    resolveSpotGallery(spot).then((res) => {
      if (active && res.photos.length > 0) {
        setGallery(res.photos);
      }
    });
    return () => {
      active = false;
    };
  }, [spot]);

  const handleEnrich = async () => {
    setEnriching(true);
    setEnrichError(null);
    try {
      await onEnrichLive(spot);
    } catch (err) {
      setEnrichError(err instanceof Error ? err.message : 'Failed to refresh live Google data');
    } finally {
      setEnriching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E1D8] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Matte Editorial Header */}
        <div className="relative border-b border-[#E5E1D8] bg-[#FAF9F6] px-6 pt-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-white text-[#57534E] transition hover:border-[#171715] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex flex-wrap items-center gap-2.5 pr-10">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.04em] uppercase"
              style={{ color: cat.textColor }}
            >
              <CategoryIcon category={spot.category} className="h-3.5 w-3.5" />
              <span>{cat.label}</span>
            </span>

            {spot.rank > 0 && (
              <span className="font-mono-num text-[11px] font-medium text-[#78716C]">
                · Rank #{String(spot.rank).padStart(2, '0')}
              </span>
            )}

            {spot.source === 'google_live' && (
              <span className="rounded bg-[#F2F7F4] px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#1E5641]">
                LIVE GOOGLE DATA
              </span>
            )}
          </div>

          <h2 className="font-display mt-2 text-3xl leading-tight tracking-[-0.01em] text-[#171715] sm:text-4xl">
            {spot.name}
          </h2>
          <p className="mt-1 text-sm text-[#6B6860]">
            {spot.subtitle} · <span className="font-medium text-[#171715]">{spot.city}</span>,{' '}
            {spot.state}
          </p>

          {/* Metrics & Quick Toggles */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {spot.rating > 0 ? (
                <>
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E1D8] bg-white px-3 py-1.5 font-mono-num">
                    <Star className="h-4 w-4 fill-[#C28A2E] text-[#C28A2E]" />
                    <span className="text-sm font-semibold text-[#171715]">
                      {spot.rating.toFixed(1)}
                    </span>
                    <span className="text-xs text-[#78716C]">
                      ({spot.reviewCount.toLocaleString()})
                    </span>
                  </div>

                  <div className="flex items-center gap-3 font-mono-num text-[11px] text-[#6B6860]">
                    <span>
                      Idx <strong className="text-[#171715]">{spot.smartScore}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Gem <strong className="text-[#171715]">{spot.hiddenGemScore}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Bayes <strong className="text-[#171715]">{spot.bayesianRating.toFixed(2)}</strong>
                    </span>
                  </div>
                </>
              ) : (
                <div className="inline-flex items-center gap-2 rounded-lg border border-[#E5E1D8] bg-white px-3 py-1.5 text-xs font-medium text-[#57534E]">
                  <span>Live Germany Map Discovery · Open Google Maps for live star rating</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onToggleFavorite(spot.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  isFavorite
                    ? 'border-[#EBD6D7] bg-[#FBF4F4] text-[#88292F]'
                    : 'border-[#DDD8CE] bg-white text-[#44403C] hover:border-[#171715]'
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-[#88292F]' : ''}`} />
                <span>{isFavorite ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleVisited(spot.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                  isVisited
                    ? 'border-[#D2E3DB] bg-[#F2F7F4] text-[#1E5641]'
                    : 'border-[#DDD8CE] bg-white text-[#44403C] hover:border-[#171715]'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{isVisited ? 'Visited' : 'Mark visited'}</span>
              </button>
            </div>
          </div>

          {fromHomeLeg && homeCity && (
            <div className="mt-3 inline-flex items-center gap-1.5 font-mono-num text-xs text-[#1C3D32]">
              <Car className="h-3.5 w-3.5" />
              <span>
                ~{formatDurationMinutes(fromHomeLeg.durationMinutes)} from {homeCity.name} (
                {fromHomeLeg.distanceKm} km)
              </span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {gallery.length > 0 && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-xl border border-[#E5E1D8] bg-[#EFECE5]">
                <img
                  src={gallery[activePhotoIdx] || gallery[0]}
                  alt={spot.name}
                  className="h-60 w-full object-cover"
                />
                {gallery.length > 1 && (
                  <span className="absolute right-2.5 bottom-2.5 rounded-md bg-black/60 px-2 py-0.5 font-mono-num text-[10px] font-medium text-white backdrop-blur-xs">
                    {activePhotoIdx + 1} / {gallery.length}
                  </span>
                )}
              </div>
              {gallery.length > 1 && (
                <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                  {gallery.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`h-12 w-18 shrink-0 overflow-hidden rounded-md border transition ${
                        idx === activePhotoIdx
                          ? 'border-[#171715] ring-1 ring-[#171715]'
                          : 'border-[#E5E1D8] opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <p className="text-sm leading-relaxed text-[#292524]">{spot.description}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {spot.vibes.map((vibe) => (
                <span
                  key={vibe}
                  className="rounded-md border border-[#E5E1D8] bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-medium text-[#57534E]"
                >
                  {vibe}
                </span>
              ))}
            </div>
          </div>

          {/* Insider Note */}
          <div className="rounded-xl border border-[#D2E3DB] bg-[#F2F7F4] p-4">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.05em] text-[#194937] uppercase">
              <Lightbulb className="h-3.5 w-3.5" />
              Roadtrip &amp; Date Note
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-[#1E3A2F]">{spot.dateTip}</p>
          </div>

          {/* Key Specs */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3">
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#78716C]">
                <Clock className="h-3 w-3" /> Visit time
              </div>
              <div className="mt-1 font-mono-num text-xs font-semibold text-[#171715]">
                ~{spot.durationHours} hrs
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3">
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#78716C]">
                {spot.weather === 'indoor' ? (
                  <CloudRain className="h-3 w-3" />
                ) : (
                  <Sun className="h-3 w-3" />
                )}
                Weather
              </div>
              <div className="mt-1 text-xs font-semibold text-[#171715]">
                {spot.weather === 'indoor'
                  ? 'Rain-safe'
                  : spot.weather === 'both'
                    ? 'Indoor & out'
                    : 'Outdoor'}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3">
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#78716C]">
                <Calendar className="h-3 w-3" /> Season
              </div>
              <div className="mt-1 text-xs font-semibold leading-snug text-[#171715]">
                {spot.bestSeason}
              </div>
            </div>
            <div className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3">
              <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#78716C]">
                <Tag className="h-3 w-3" /> Cost
              </div>
              <div className="mt-1 text-xs font-semibold text-[#171715]">
                {PRICE_LABEL[spot.priceTier]}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-4 py-3 text-xs text-[#57534E]">
            <span className="font-semibold text-[#171715]">Best timing:</span> {spot.bestTime}
            {spot.formattedAddress && (
              <div className="mt-1 flex items-center gap-1.5 text-[#78716C]">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span>{spot.formattedAddress}</span>
              </div>
            )}
          </div>

          {/* Reviews */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold tracking-[0.06em] text-[#78716C] uppercase">
                Google Review Highlights
              </h3>
              {hasGoogleKey && (
                <button
                  type="button"
                  onClick={handleEnrich}
                  disabled={enriching}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#DDD8CE] bg-white px-2.5 py-1 text-[11px] font-medium text-[#171715] transition hover:border-[#171715] disabled:opacity-60"
                >
                  {enriching ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3 w-3" />
                  )}
                  <span>Refresh live Google data</span>
                </button>
              )}
            </div>

            {enrichError && (
              <p className="mt-2 rounded-lg bg-[#FBF4F4] px-3 py-2 text-xs text-[#88292F]">
                {enrichError}
              </p>
            )}

            <div className="mt-2.5 space-y-2">
              {spot.reviews.length > 0 ? (
                spot.reviews.map((rev, i) => (
                  <div
                    key={`${rev.author}-${i}`}
                    className="rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171715]">{rev.author}</span>
                      <span className="font-mono-num text-[11px] text-[#C28A2E]">
                        {'★'.repeat(Math.round(rev.rating))}
                        {rev.relativeTime && (
                          <span className="ml-1.5 font-sans text-[#8C877E]">
                            {rev.relativeTime}
                          </span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#44403C]">“{rev.text}”</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-[#78716C]">
                  Open in Google Maps below for the full set of traveler reviews and photos.
                </p>
              )}
            </div>
          </div>

          {/* Nearby Stops */}
          <div>
            <h3 className="text-[11px] font-semibold tracking-[0.06em] text-[#78716C] uppercase">
              Nearby to Pair on the Same Drive
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {nearby.map(({ spot: nearSpot, leg }) => {
                const nearCat = CATEGORIES[nearSpot.category];
                return (
                  <button
                    key={nearSpot.id}
                    type="button"
                    onClick={() => onSelectNearby(nearSpot)}
                    className="flex flex-col rounded-lg border border-[#E5E1D8] bg-white p-3 text-left transition hover:border-[#171715]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span
                        className="inline-flex items-center gap-1 font-semibold uppercase"
                        style={{ color: nearCat.textColor }}
                      >
                        <CategoryIcon category={nearSpot.category} className="h-3 w-3" />
                        {nearCat.shortLabel}
                      </span>
                      <span className="font-mono-num font-semibold text-[#171715]">
                        ★ {nearSpot.rating.toFixed(1)}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-xs font-semibold text-[#171715]">
                      {nearSpot.name}
                    </div>
                    <div className="mt-1 flex items-center gap-1 font-mono-num text-[10.5px] text-[#1C3D32]">
                      <Car className="h-3 w-3" />
                      <span>
                        ~{leg.distanceKm} km · {formatDurationMinutes(leg.durationMinutes)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#E5E1D8] bg-[#FAF9F6] px-6 py-4">
          <a
            href={spot.googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg border border-[#DDD8CE] bg-white px-4 py-2 text-xs font-medium text-[#171715] transition hover:border-[#171715]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>
              {spot.reviewCount > 0
                ? `Google Maps (${formatReviewCount(spot.reviewCount)} reviews)`
                : 'View Reviews on Google Maps'}
            </span>
          </a>

          <button
            type="button"
            onClick={() => onToggleTrip(spot.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-5 py-2 text-xs font-medium transition ${
              isInTrip
                ? 'border border-[#EBD6D7] bg-[#FBF4F4] text-[#88292F] hover:bg-[#88292F] hover:text-white'
                : 'bg-[#171715] text-white hover:bg-[#1C3D32]'
            }`}
          >
            {isInTrip ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Stop #{tripStopNumber} · Remove</span>
              </>
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                <span>Add to route</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
