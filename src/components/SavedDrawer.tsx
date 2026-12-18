import { ExternalLink, Heart, Trash2, X } from 'lucide-react';
import type { Spot } from '../types';
import {
  buildGoogleMapsRouteUrl,
  computeRouteTotals,
  formatDurationMinutes,
  optimizeRoadtripOrder,
} from '../utils/ranking';
import { SpotPhoto } from './SpotPhoto';

interface SavedDrawerProps {
  isOpen: boolean;
  savedSpots: Spot[];
  onClose: () => void;
  onRemove: (spotId: string) => void;
  onClearAll: () => void;
  onFocusSpot: (spot: Spot) => void;
}

export function SavedDrawer({
  isOpen,
  savedSpots,
  onClose,
  onRemove,
  onClearAll,
  onFocusSpot,
}: SavedDrawerProps) {
  if (!isOpen) return null;

  const ordered = savedSpots.length >= 3 ? optimizeRoadtripOrder(savedSpots) : savedSpots;
  const totals = computeRouteTotals(ordered);
  const googleMapsUrl = buildGoogleMapsRouteUrl(ordered);

  return (
    <aside className="fixed inset-y-0 right-0 z-[700] flex w-full max-w-[360px] flex-col border-l border-[#E5E1D8] bg-white shadow-2xl shadow-black/15 lg:static lg:z-[500] lg:h-full lg:w-[340px] lg:max-w-none lg:shrink-0 lg:shadow-none">
      <div className="flex items-center justify-between border-b border-[#E5E1D8] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 fill-[#171715] text-[#171715]" />
          <h2 className="text-sm font-semibold text-[#171715]">
            Saved ({savedSpots.length})
          </h2>
        </div>
        <div className="flex items-center gap-1">
          {savedSpots.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Clear all saved"
              className="rounded-md p-1.5 text-[#78716C] transition hover:bg-[#F6F4EF] hover:text-[#88292F]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved"
            className="rounded-md p-1.5 text-[#6B6860] transition hover:bg-[#F6F4EF] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {ordered.length === 0 ? (
          <div className="mt-10 px-4 text-center">
            <p className="text-sm font-medium text-[#171715]">No saved places yet</p>
            <p className="mt-1 text-xs leading-relaxed text-[#78716C]">
              Tap the heart on any card or swipe right in Bilderbuch to collect spots for your
              roadtrip.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {ordered.map((spot, idx) => (
              <div
                key={spot.id}
                className="group flex items-center gap-3 rounded-xl border border-[#E5E1D8] bg-white p-2 transition hover:border-[#171715]"
              >
                <button
                  type="button"
                  onClick={() => onFocusSpot(spot)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="relative h-14 w-16 shrink-0">
                    <SpotPhoto spot={spot} className="h-full w-full rounded-lg" eager />
                    <span className="absolute top-1 left-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#171715] font-mono-num text-[9px] font-semibold text-white">
                      {idx + 1}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#171715]">
                      {spot.name}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-[#78716C]">
                      {spot.city}
                      {spot.rating > 0 ? ` · ★ ${spot.rating.toFixed(1)}` : ''}
                    </div>
                  </div>
                </button>

                <div className="flex items-center gap-0.5">
                  <a
                    href={spot.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Open in Google Maps"
                    className="rounded-md p-1.5 text-[#78716C] hover:bg-[#F6F4EF] hover:text-[#171715]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onRemove(spot.id)}
                    aria-label="Remove"
                    className="rounded-md p-1.5 text-[#A09A8E] hover:bg-[#FBF4F4] hover:text-[#88292F]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {ordered.length > 0 && (
        <div className="border-t border-[#E5E1D8] bg-[#FAF9F6] p-4">
          {ordered.length >= 2 && (
            <div className="mb-2.5 flex items-center justify-between font-mono-num text-[11px] text-[#6B6860]">
              <span>{ordered.length} stops</span>
              <span>
                ~{totals.totalDistanceKm} km · {formatDurationMinutes(totals.totalDriveMinutes)}
              </span>
            </div>
          )}
          <a
            href={googleMapsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#171715] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1C3D32]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>
              {ordered.length === 1 ? 'Open in Google Maps' : 'Open Route in Google Maps'}
            </span>
          </a>
        </div>
      )}
    </aside>
  );
}
