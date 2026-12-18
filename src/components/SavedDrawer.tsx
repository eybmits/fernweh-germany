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
    <aside className="fixed inset-y-0 right-0 z-[700] flex w-full max-w-[360px] flex-col border-l border-[#EEF0F4] bg-white shadow-2xl shadow-black/10 lg:static lg:z-[500] lg:h-full lg:w-[340px] lg:max-w-none lg:shrink-0 lg:shadow-none">
      <div className="flex items-center justify-between border-b border-[#EEF0F4] px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 fill-[#0B0D12] text-[#0B0D12]" />
          <h2 className="text-sm font-semibold tracking-[-0.01em] text-[#0B0D12]">
            Saved <span className="font-normal text-[#6B7280] tabular-nums">({savedSpots.length})</span>
          </h2>
        </div>
        <div className="flex items-center gap-1">
          {savedSpots.length > 0 && (
            <button
              type="button"
              onClick={onClearAll}
              title="Clear all saved"
              className="rounded-full p-1.5 text-[#6B7280] transition hover:bg-[#F4F5F7] hover:text-[#DC2626]"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved"
            className="rounded-full p-1.5 text-[#6B7280] transition hover:bg-[#F4F5F7] hover:text-[#0B0D12]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5">
        {ordered.length === 0 ? (
          <div className="mt-12 px-4 text-center">
            <p className="text-sm font-semibold text-[#0B0D12]">No saved places yet</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#6B7280]">
              Tap the heart on any photo or swipe right in Bilderbuch to collect stops for your
              roadtrip route.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {ordered.map((spot, idx) => (
              <div
                key={spot.id}
                className="group flex items-center gap-3 rounded-2xl p-1.5 transition hover:bg-[#F7F8FA]"
              >
                <button
                  type="button"
                  onClick={() => onFocusSpot(spot)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <div className="relative h-14 w-16 shrink-0">
                    <SpotPhoto spot={spot} className="h-full w-full rounded-xl" eager />
                    <span className="absolute top-1 left-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-[#0B0D12]/85 text-[10px] font-semibold text-white tabular-nums backdrop-blur-xs">
                      {idx + 1}
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[13px] font-semibold text-[#0B0D12]">
                      {spot.name}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-[#6B7280] tabular-nums">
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
                    className="rounded-full p-1.5 text-[#6B7280] hover:bg-white hover:text-[#0B0D12]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => onRemove(spot.id)}
                    aria-label="Remove"
                    className="rounded-full p-1.5 text-[#9CA3AF] hover:bg-white hover:text-[#DC2626]"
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
        <div className="border-t border-[#EEF0F4] bg-white p-4">
          {ordered.length >= 2 && (
            <div className="mb-3 flex items-center justify-between text-xs text-[#6B7280] tabular-nums">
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
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#0B0D12] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#232733]"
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
