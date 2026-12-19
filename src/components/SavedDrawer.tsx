import { useState } from 'react';
import { Check, ExternalLink, Heart, Share2, Trash2, X } from 'lucide-react';
import type { HomeCity, Spot } from '../types';
import {
  buildGoogleMapsRouteUrl,
  computeRouteTotals,
  estimateDriveLeg,
  formatDurationMinutes,
  optimizeRoadtripOrder,
} from '../utils/ranking';
import { formatCityDisplay, TRANSLATIONS, type Lang } from '../i18n';
import { SpotPhoto } from './SpotPhoto';

interface SavedDrawerProps {
  lang: Lang;
  isOpen: boolean;
  savedSpots: Spot[];
  startCity?: HomeCity | null;
  onClose: () => void;
  onRemove: (spotId: string) => void;
  onClearAll: () => void;
  onFocusSpot: (spot: Spot) => void;
}

export function SavedDrawer({
  lang,
  isOpen,
  savedSpots,
  startCity = null,
  onClose,
  onRemove,
  onClearAll,
  onFocusSpot,
}: SavedDrawerProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang].savedDrawer;
  const ordered =
    savedSpots.length >= 2 ? optimizeRoadtripOrder(savedSpots, startCity) : savedSpots;
  const totals = computeRouteTotals(ordered);
  const startLeg =
    startCity && ordered.length > 0 ? estimateDriveLeg(startCity, ordered[0]) : null;
  const totalKmWithStart = totals.totalDistanceKm + (startLeg?.distanceKm || 0);
  const totalMinWithStart = totals.totalDriveMinutes + (startLeg?.durationMinutes || 0);
  const googleMapsUrl = buildGoogleMapsRouteUrl(ordered, startCity);

  const shareableIds = ordered
    .map((s) => s.id)
    .filter((id) => !id.startsWith('g-'));

  const handleShareTrip = async () => {
    const ids = shareableIds.length > 0 ? shareableIds : ordered.map((s) => s.id);
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('trip', ids.join(','));
    if (startCity) url.searchParams.set('from', startCity.id);
    const shareUrl = url.toString();

    const title = `fernweh — ${ordered.map((s) => s.name).slice(0, 3).join(' · ')}`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title, url: shareUrl });
        return;
      }
    } catch {
      // fall back to clipboard if user cancels or share fails
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.prompt('Link:', shareUrl);
    }
  };

  return (
    <aside className="h-dvh-screen fixed inset-y-0 right-0 z-[700] flex w-full max-w-[380px] flex-col border-l border-[#18241E]/10 bg-[#FBF8F1] shadow-2xl shadow-[#18241E]/15 lg:static lg:z-[500] lg:h-full lg:w-[340px] lg:max-w-none lg:shrink-0 lg:shadow-none">
      <div className="pt-safe flex items-center justify-between border-b border-[#18241E]/10 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 fill-[#B85233] text-[#B85233]" />
          <h2 className="font-editorial text-[17px] leading-none text-[#18241E]">
            {t.title}{' '}
            <span className="font-sans text-xs font-normal text-[#6B7065] tabular-nums">
              ({savedSpots.length})
            </span>
          </h2>
        </div>
        <div className="flex items-center gap-1">
          {savedSpots.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title={t.clearAll}
              className="rounded-lg p-1.5 text-[#6B7065] transition hover:bg-[#EAE4D7] hover:text-[#B85233]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="rounded-lg p-1.5 text-[#6B7065] transition hover:bg-[#EAE4D7] hover:text-[#18241E]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="touch-scroll flex-1 overflow-y-auto p-3.5">
        {ordered.length === 0 ? (
          <div className="mt-12 px-4 text-center">
            <p className="font-editorial text-base text-[#18241E]">{t.emptyTitle}</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7065]">{t.emptyBody}</p>
          </div>
        ) : (
          <div className="space-y-1">
            {startCity && startLeg && (
              <div className="flex items-center justify-between rounded-xl bg-[#EFECE3] px-3 py-1.5 text-[11px] text-[#6B7065] tabular-nums">
                <span className="font-medium text-[#18241E]">{t.fromCity(startCity.name)}</span>
                <span>
                  ↓ ~{startLeg.distanceKm} km · {formatDurationMinutes(startLeg.durationMinutes)}
                </span>
              </div>
            )}

            {ordered.map((spot, idx) => {
              const nextLeg = totals.legs[idx];
              return (
                <div key={spot.id}>
                  <div className="group flex items-center gap-3 rounded-xl p-1.5 transition hover:bg-[#EFECE3]">
                    <button
                      type="button"
                      onClick={() => onFocusSpot(spot)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="relative h-14 w-16 shrink-0">
                        <SpotPhoto spot={spot} className="h-full w-full rounded-xl" eager />
                        <span className="absolute top-1 left-1 flex h-4.5 w-4.5 items-center justify-center rounded-md bg-[#18241E]/85 text-[10px] font-semibold text-[#FBF8F1] tabular-nums backdrop-blur-xs">
                          {idx + 1}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold text-[#18241E]">
                          {spot.name}
                        </div>
                        <div className="mt-0.5 truncate text-xs text-[#6B7065] tabular-nums">
                          {formatCityDisplay(spot.city, lang)}
                          {spot.rating > 0 ? ` · ★ ${spot.rating.toFixed(1)}` : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-0.5">
                      <a
                        href={spot.googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t.openInMaps}
                        className="rounded-lg p-1.5 text-[#6B7065] hover:bg-[#FBF8F1] hover:text-[#18241E]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onRemove(spot.id)}
                        aria-label={t.remove}
                        className="rounded-lg p-1.5 text-[#848B80] hover:bg-[#FBF8F1] hover:text-[#B85233]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {nextLeg && (
                    <div className="ml-9 py-0.5 text-[10.5px] text-[#848B80] tabular-nums">
                      ↓ ~{nextLeg.distanceKm} km · {formatDurationMinutes(nextLeg.durationMinutes)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {ordered.length > 0 && (
        <div className="pb-safe-lg border-t border-[#18241E]/10 bg-[#FBF8F1] px-4 pt-3.5">
          {(ordered.length >= 2 || startLeg) && (
            <div className="mb-3 flex items-center justify-between text-xs text-[#6B7065] tabular-nums">
              <span>{t.stops(ordered.length)}</span>
              <span>
                ~{totalKmWithStart} km · {formatDurationMinutes(totalMinWithStart)}
              </span>
            </div>
          )}
          <div className="flex gap-2">
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#B85233] px-4 text-xs font-medium text-white shadow-xs transition hover:bg-[#9F4428]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{ordered.length === 1 && !startCity ? t.openSingleMaps : t.openRouteMaps}</span>
            </a>

            <button
              type="button"
              onClick={handleShareTrip}
              className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#18241E]/15 bg-[#F6F3EC] px-4 text-xs font-medium text-[#18241E] transition hover:bg-[#EAE4D7]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#2D6A4F]" />
                  <span>{t.linkCopied}</span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{t.shareTrip}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
