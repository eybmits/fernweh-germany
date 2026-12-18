import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Bookmark,
  CalendarPlus,
  Car,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Navigation,
  Route,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type { HomeCity, RoadRouteData, RoadtripTemplate, SavedRoadtrip, Spot } from '../types';
import { CATEGORIES, ROADTRIP_TEMPLATES } from '../data/presets';
import {
  buildGoogleMapsRouteUrl,
  computeRouteTotals,
  formatDurationMinutes,
  formatRoadtripShareText,
} from '../utils/ranking';
import { buildShareableTripUrl, downloadRoadtripIcs } from '../utils/export';
import { CategoryIcon } from './CategoryIcon';

interface RoadtripPlannerProps {
  isOpen: boolean;
  tripTitle: string;
  tripStops: Spot[];
  roadRoute: RoadRouteData | null;
  isRouting: boolean;
  homeCity: HomeCity | null;
  includeHomeLeg: boolean;
  savedTrips: SavedRoadtrip[];
  onClose: () => void;
  onTitleChange: (title: string) => void;
  onToggleIncludeHomeLeg: () => void;
  onRemoveStop: (spotId: string) => void;
  onMoveStop: (index: number, direction: -1 | 1) => void;
  onOptimizeOrder: () => number;
  onClearTrip: () => void;
  onLoadTemplate: (template: RoadtripTemplate) => void;
  onSaveCurrentTrip: () => void;
  onLoadSavedTrip: (trip: SavedRoadtrip) => void;
  onDeleteSavedTrip: (id: string) => void;
  onFocusStop: (spot: Spot) => void;
  onFitRoute: () => void;
}

export function RoadtripPlanner({
  isOpen,
  tripTitle,
  tripStops,
  roadRoute,
  isRouting,
  homeCity,
  includeHomeLeg,
  savedTrips,
  onClose,
  onTitleChange,
  onToggleIncludeHomeLeg,
  onRemoveStop,
  onMoveStop,
  onOptimizeOrder,
  onClearTrip,
  onLoadTemplate,
  onSaveCurrentTrip,
  onLoadSavedTrip,
  onDeleteSavedTrip,
  onFocusStop,
  onFitRoute,
}: RoadtripPlannerProps) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [savedKmBanner, setSavedKmBanner] = useState<string | null>(null);
  const [tripDateIso, setTripDateIso] = useState<string>(() => {
    const nextSat = new Date();
    const daysUntilSat = (6 - nextSat.getDay() + 7) % 7 || 7;
    nextSat.setDate(nextSat.getDate() + daysUntilSat);
    return nextSat.toISOString().slice(0, 10);
  });

  if (!isOpen) return null;

  const fallbackTotals = computeRouteTotals(tripStops);
  const usingOsrm = roadRoute?.provider === 'osrm';
  const totalDistanceKm = roadRoute ? roadRoute.totalDistanceKm : fallbackTotals.totalDistanceKm;
  const totalDriveMinutes = roadRoute
    ? roadRoute.totalDriveMinutes
    : fallbackTotals.totalDriveMinutes;
  const totalVisitHours = fallbackTotals.totalVisitHours;

  const hasHomePrefix = Boolean(homeCity && includeHomeLeg);
  const homeLeg = hasHomePrefix && roadRoute?.legs?.[0] ? roadRoute.legs[0] : null;
  const stopLegs = hasHomePrefix
    ? (roadRoute?.legs || []).slice(1)
    : roadRoute?.legs || fallbackTotals.legs;

  const routeStopsForMaps: Spot[] =
    hasHomePrefix && homeCity
      ? [
          {
            ...tripStops[0],
            id: 'home-origin',
            name: homeCity.name,
            lat: homeCity.lat,
            lng: homeCity.lng,
          },
          ...tripStops,
        ]
      : tripStops;
  const mapsRouteUrl = buildGoogleMapsRouteUrl(routeStopsForMaps);

  const handleCopyPlan = async () => {
    const text = formatRoadtripShareText(tripTitle || 'Germany Date Roadtrip', tripStops);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleCopyShareLink = async () => {
    const shareUrl = buildShareableTripUrl(
      tripTitle || 'Germany Date Roadtrip',
      tripStops.map((s) => s.id)
    );
    try {
      window.history.replaceState({}, '', shareUrl);
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleExportCalendar = () => {
    downloadRoadtripIcs({
      title: tripTitle || 'Germany Date Roadtrip',
      stops: tripStops,
      dateIso: tripDateIso,
      roadRoute,
    });
  };

  const handleOptimize = () => {
    const kmSaved = onOptimizeOrder();
    setSavedKmBanner(
      kmSaved > 0
        ? `Route optimized — saved ~${kmSaved} km of driving.`
        : 'Route order is already optimal from Stop #1.'
    );
    setTimeout(() => setSavedKmBanner(null), 3200);
  };

  const handleSave = () => {
    onSaveCurrentTrip();
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  return (
    <aside className="fixed inset-y-0 right-0 z-[700] flex w-full max-w-[395px] flex-col border-l border-[#E5E1D8] bg-white shadow-2xl shadow-black/15 lg:static lg:z-[500] lg:h-full lg:w-[370px] lg:max-w-none lg:shrink-0 lg:shadow-none">
      {/* Matte Editorial Header */}
      <div className="flex items-center justify-between border-b border-[#E5E1D8] bg-[#FAF9F6] px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <Route className="h-4 w-4 text-[#171715]" />
          <div>
            <h2 className="text-sm font-semibold text-[#171715]">Route Planner</h2>
            <p className="font-mono-num text-[10.5px] text-[#78716C]">
              {tripStops.length > 0
                ? `${tripStops.length} stops · ${usingOsrm ? '' : '~'}${totalDistanceKm} km`
                : 'Build a multi-stop itinerary'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close planner"
          className="flex h-7 w-7 items-center justify-center rounded-md text-[#6B6860] transition hover:bg-[#ECE8DF] hover:text-[#171715]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4">
        {tripStops.length > 0 ? (
          <div className="space-y-4">
            <div>
              <label className="text-[10.5px] font-medium tracking-[0.06em] text-[#78716C] uppercase">
                Route Name
              </label>
              <input
                type="text"
                value={tripTitle}
                onChange={(e) => onTitleChange(e.target.value)}
                placeholder="Weekend Castles & Archery"
                className="mt-1 w-full rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-sm font-semibold text-[#171715] outline-none transition focus:border-[#171715] focus:bg-white"
              />
            </div>

            {/* Clean KPI Strip */}
            <div className="grid grid-cols-3 divide-x divide-[#E5E1D8] rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] py-2.5">
              <div className="px-2 text-center">
                <div className="text-[10px] font-medium text-[#78716C]">
                  {usingOsrm ? 'Road dist' : 'Est. dist'}
                </div>
                <div className="mt-0.5 font-mono-num text-xs font-semibold text-[#171715]">
                  {usingOsrm ? `${totalDistanceKm} km` : `~${totalDistanceKm} km`}
                </div>
              </div>
              <div className="px-2 text-center">
                <div className="text-[10px] font-medium text-[#78716C]">
                  {isRouting ? 'Routing…' : 'Drive time'}
                </div>
                <div className="mt-0.5 font-mono-num text-xs font-semibold text-[#1C3D32]">
                  {formatDurationMinutes(totalDriveMinutes)}
                </div>
              </div>
              <div className="px-2 text-center">
                <div className="text-[10px] font-medium text-[#78716C]">On site</div>
                <div className="mt-0.5 font-mono-num text-xs font-semibold text-[#171715]">
                  ~{totalVisitHours}h
                </div>
              </div>
            </div>

            {homeCity && (
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#44403C]">
                <span>Start route from {homeCity.name}</span>
                <input
                  type="checkbox"
                  checked={includeHomeLeg}
                  onChange={onToggleIncludeHomeLeg}
                  className="h-3.5 w-3.5 rounded accent-[#171715]"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {tripStops.length >= 3 && (
                <button
                  type="button"
                  onClick={handleOptimize}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#171715] transition hover:border-[#171715]"
                >
                  <Wand2 className="h-3.5 w-3.5" />
                  <span>Optimize order</span>
                </button>
              )}
              <button
                type="button"
                onClick={onFitRoute}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-[#44403C] transition hover:border-[#171715] hover:text-[#171715]"
              >
                <Navigation className="h-3.5 w-3.5" />
                <span>Fit map</span>
              </button>
              <button
                type="button"
                onClick={onClearTrip}
                className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11.5px] font-medium text-[#88292F] hover:bg-[#FBF4F4]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear</span>
              </button>
            </div>

            {savedKmBanner && (
              <div className="rounded-lg border border-[#D2E3DB] bg-[#F2F7F4] px-3 py-2 text-xs font-medium text-[#194937]">
                {savedKmBanner}
              </div>
            )}

            {/* Ordered Stop List */}
            <div className="space-y-1">
              {hasHomePrefix && homeCity && (
                <div>
                  <div className="flex items-center gap-2.5 rounded-lg border border-[#171715] bg-[#171715] px-3 py-2 text-white">
                    <span className="font-mono-num text-[10px] font-semibold tracking-wider text-[#D6A04B] uppercase">
                      Start
                    </span>
                    <div className="text-xs font-medium">{homeCity.name}</div>
                  </div>
                  {homeLeg && (
                    <div className="ml-5 flex items-center gap-2 border-l border-dashed border-[#C7C1B5] py-1.5 pl-4 font-mono-num text-[10.5px] text-[#6B6860]">
                      <Car className="h-3 w-3" />
                      <span>
                        {usingOsrm ? '' : '~'}
                        {homeLeg.distanceKm} km · {formatDurationMinutes(homeLeg.durationMinutes)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {tripStops.map((stop, idx) => {
                const cat = CATEGORIES[stop.category];
                const leg = stopLegs[idx];
                return (
                  <div key={stop.id}>
                    <div className="group flex items-start gap-2.5 rounded-lg border border-[#E5E1D8] bg-white p-2.5 transition hover:border-[#171715]">
                      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#171715] font-mono-num text-[11px] font-semibold text-white">
                        {idx + 1}
                      </div>

                      <button
                        type="button"
                        onClick={() => onFocusStop(stop)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#6B6860]">
                          <CategoryIcon category={stop.category} className="h-3 w-3" />
                          <span>{cat.shortLabel}</span>
                          <span>·</span>
                          <span className="font-mono-num text-[#171715]">
                            ★ {stop.rating.toFixed(1)}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-xs font-semibold text-[#171715]">
                          {stop.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[#78716C]">
                          <span>{stop.city}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="h-3 w-3" /> {stop.durationHours}h
                          </span>
                        </div>
                      </button>

                      <div className="flex flex-col items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onMoveStop(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move stop up"
                          className="rounded p-0.5 text-[#A09A8E] hover:bg-[#F6F4EF] hover:text-[#171715] disabled:opacity-25"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onMoveStop(idx, 1)}
                          disabled={idx === tripStops.length - 1}
                          aria-label="Move stop down"
                          className="rounded p-0.5 text-[#A09A8E] hover:bg-[#F6F4EF] hover:text-[#171715] disabled:opacity-25"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveStop(stop.id)}
                          aria-label="Remove stop"
                          className="rounded p-0.5 text-[#A09A8E] hover:bg-[#FBF4F4] hover:text-[#88292F]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {leg && (
                      <div className="ml-5 flex items-center gap-2 border-l border-dashed border-[#C7C1B5] py-1.5 pl-4 font-mono-num text-[10.5px] text-[#57534E]">
                        <Car className="h-3 w-3 text-[#78716C]" />
                        <span>
                          {usingOsrm ? '' : '~'}
                          {leg.distanceKm} km · {formatDurationMinutes(leg.durationMinutes)}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#D6D1C6] bg-[#FAF9F6] p-4 text-center">
            <p className="text-xs font-semibold text-[#171715]">No stops selected yet</p>
            <p className="mt-1 text-xs leading-relaxed text-[#6B6860]">
              Add places from the list or map, or load a curated Germany route below.
            </p>
          </div>
        )}

        {/* Curated Templates */}
        <div className="mt-6">
          <h3 className="text-[10.5px] font-semibold tracking-[0.08em] text-[#78716C] uppercase">
            Curated Germany Routes
          </h3>
          <div className="mt-2 space-y-2">
            {ROADTRIP_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onLoadTemplate(tpl)}
                className="w-full rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-3 text-left transition hover:border-[#171715] hover:bg-white"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#171715]">{tpl.name}</span>
                  <span className="shrink-0 font-mono-num text-[10px] font-medium text-[#6B6860]">
                    {tpl.spotIds.length} stops
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[#6B6860]">{tpl.tagline}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Saved Custom Trips */}
        {savedTrips.length > 0 && (
          <div className="mt-6">
            <h3 className="text-[10.5px] font-semibold tracking-[0.08em] text-[#78716C] uppercase">
              Saved Routes
            </h3>
            <div className="mt-2 space-y-1.5">
              {savedTrips.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E1D8] bg-white px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => onLoadSavedTrip(st)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-xs font-semibold text-[#171715] hover:underline">
                      {st.name}
                    </div>
                    <div className="font-mono-num text-[10px] text-[#78716C]">
                      {st.spotIds.length} stops · {st.createdAt}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedTrip(st.id)}
                    aria-label="Delete saved route"
                    className="rounded p-1 text-[#A09A8E] hover:bg-[#FBF4F4] hover:text-[#88292F]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer Export Bar */}
      {tripStops.length > 0 && (
        <div className="space-y-2 border-t border-[#E5E1D8] bg-[#FAF9F6] px-5 py-3.5">
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DDD8CE] bg-white px-2 py-1.5 text-[11px] font-medium text-[#171715] transition hover:border-[#171715]"
            >
              {savedToast ? (
                <>
                  <Check className="h-3 w-3 text-[#1E5641]" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Bookmark className="h-3 w-3" />
                  <span>Save</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DDD8CE] bg-white px-2 py-1.5 text-[11px] font-medium text-[#171715] transition hover:border-[#171715]"
            >
              {linkCopied ? (
                <>
                  <Check className="h-3 w-3 text-[#1E5641]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3 w-3" />
                  <span>Share URL</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyPlan}
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#DDD8CE] bg-white px-2 py-1.5 text-[11px] font-medium text-[#171715] transition hover:border-[#171715]"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-[#1E5641]" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy text</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="date"
              aria-label="Planned roadtrip date"
              value={tripDateIso}
              onChange={(e) => setTripDateIso(e.target.value)}
              className="w-[122px] shrink-0 rounded-lg border border-[#DDD8CE] bg-white px-2 py-1.5 font-mono-num text-[11px] text-[#44403C] outline-none focus:border-[#171715]"
            />
            <button
              type="button"
              onClick={handleExportCalendar}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#171715] transition hover:border-[#171715]"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Export Calendar (.ics)</span>
            </button>
          </div>

          <a
            href={mapsRouteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#171715] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1C3D32]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>Open Route in Google Maps</span>
          </a>
        </div>
      )}
    </aside>
  );
}
