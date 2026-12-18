import { useState } from 'react';
import {
  Car,
  Castle,
  Check,
  CloudRain,
  Compass,
  LocateFixed,
  MapPin,
  Mountain,
  Route,
  Shuffle,
  Snowflake,
  Star,
  Target,
  X,
} from 'lucide-react';
import type { HomeCity, Spot, SurpriseVibe } from '../types';
import { CATEGORIES, GERMAN_CITIES } from '../data/presets';
import {
  computeRouteTotals,
  formatDurationMinutes,
  generateSurpriseDateRoadtrip,
  type SurpriseDateResult,
} from '../utils/ranking';
import { CategoryIcon } from './CategoryIcon';

interface SurpriseDateModalProps {
  isOpen: boolean;
  allSpots: Spot[];
  homeCity: HomeCity | null;
  visitedIds: Set<string>;
  onClose: () => void;
  onSelectHomeCity: (city: HomeCity | null) => void;
  onApplyGeneratedTrip: (result: SurpriseDateResult) => void;
}

const VIBE_OPTIONS: Array<{
  id: SurpriseVibe;
  label: string;
  desc: string;
}> = [
  { id: 'mixed', label: 'Balanced mix', desc: 'Castles, viewpoints, action & exhibitions' },
  { id: 'archery_action', label: 'Bogenschießen & action', desc: 'Anchored on a 3D archery trail + nearby spots' },
  { id: 'fairytale', label: 'Castles & sunset', desc: 'Hilltop fortresses, walks & panoramic terraces' },
  { id: 'rain_safe', label: 'Rain-safe indoor', desc: 'Exhibitions, caves & unique indoor dining' },
  { id: 'wild_nature', label: 'Nature & gorges', desc: 'Canyons, turquoise lakes & scenic drives' },
  { id: 'winter_magic', label: 'Winter highlights', desc: 'Ice gorges, light trails, igloos & cozy stops' },
];

function VibeIcon({ vibe }: { vibe: SurpriseVibe }) {
  switch (vibe) {
    case 'mixed':
      return <Compass className="h-4 w-4" />;
    case 'archery_action':
      return <Target className="h-4 w-4" />;
    case 'fairytale':
      return <Castle className="h-4 w-4" />;
    case 'rain_safe':
      return <CloudRain className="h-4 w-4" />;
    case 'wild_nature':
      return <Mountain className="h-4 w-4" />;
    case 'winter_magic':
      return <Snowflake className="h-4 w-4" />;
  }
}

const RADIUS_OPTIONS = [
  { hours: 1.5, label: '≤ 1.5h' },
  { hours: 2.5, label: '≤ 2.5h' },
  { hours: 4, label: '≤ 4h' },
  { hours: 0, label: 'All DE' },
];

export function SurpriseDateModal({
  isOpen,
  allSpots,
  homeCity,
  visitedIds,
  onClose,
  onSelectHomeCity,
  onApplyGeneratedTrip,
}: SurpriseDateModalProps) {
  const [vibe, setVibe] = useState<SurpriseVibe>('mixed');
  const [maxDriveHours, setMaxDriveHours] = useState<number>(homeCity ? 2.5 : 0);
  const [stopCount, setStopCount] = useState<number>(4);
  const [allowUniqueDining, setAllowUniqueDining] = useState<boolean>(true);
  const [skipVisited, setSkipVisited] = useState<boolean>(true);
  const [preview, setPreview] = useState<SurpriseDateResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);

  if (!isOpen) return null;

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Browser geolocation is unavailable.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const customCity: HomeCity = {
          id: 'gps',
          name: 'My Location',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        onSelectHomeCity(customCity);
        if (maxDriveHours === 0) setMaxDriveHours(2.5);
        setLocating(false);
      },
      () => {
        setErrorMsg('Location access declined — choose any German city below.');
        setLocating(false);
      },
      { timeout: 6000 }
    );
  };

  const handleRoll = () => {
    setErrorMsg(null);
    const result = generateSurpriseDateRoadtrip({
      allSpots,
      origin: homeCity,
      maxDriveHours: homeCity ? maxDriveHours : 0,
      vibe,
      stopCount,
      allowUniqueDining,
      excludeVisitedIds: skipVisited ? visitedIds : undefined,
    });
    if (!result) {
      setPreview(null);
      setErrorMsg('Not enough matching spots in that radius — try widening the drive limit.');
      return;
    }
    setPreview(result);
  };

  const previewTotals = preview ? computeRouteTotals(preview.stops) : null;

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#E5E1D8] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Matte Editorial Header */}
        <div className="flex items-start justify-between border-b border-[#E5E1D8] bg-[#FAF9F6] px-6 py-5">
          <div>
            <p className="font-mono-num text-[10.5px] font-medium tracking-[0.1em] text-[#78716C] uppercase">
              Route Generator
            </p>
            <h2 className="font-display mt-1 text-3xl leading-none text-[#171715]">
              Surprise Date Roadtrip
            </h2>
            <p className="mt-1.5 text-xs text-[#6B6860]">
              Clusters high-rated places close together with varied categories for a cohesive drive.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close generator"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-white text-[#57534E] hover:border-[#171715] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-xs font-medium text-[#57534E]">Starting city</label>
              <div className="mt-1.5 flex gap-1.5">
                <select
                  value={homeCity?.id || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      onSelectHomeCity(null);
                      setMaxDriveHours(0);
                    } else {
                      const found = GERMAN_CITIES.find((c) => c.id === val) || null;
                      onSelectHomeCity(found);
                      if (found && maxDriveHours === 0) setMaxDriveHours(2.5);
                    }
                  }}
                  className="flex-1 rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs font-medium text-[#171715] outline-none focus:border-[#171715]"
                >
                  <option value="">Anywhere in Germany</option>
                  {homeCity?.id === 'gps' && <option value="gps">My GPS Location</option>}
                  {GERMAN_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleUseGps}
                  disabled={locating}
                  title="Use GPS"
                  className="inline-flex items-center justify-center rounded-lg border border-[#DDD8CE] bg-[#FAF9F6] px-3 text-[#44403C] transition hover:border-[#171715] hover:text-[#171715]"
                >
                  <LocateFixed className={`h-4 w-4 ${locating ? 'animate-pulse text-[#1C3D32]' : ''}`} />
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[#57534E]">
                Max drive {homeCity ? `from ${homeCity.name}` : '(pick a city)'}
              </label>
              <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] p-1">
                {RADIUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.hours}
                    type="button"
                    disabled={!homeCity && opt.hours > 0}
                    onClick={() => setMaxDriveHours(opt.hours)}
                    className={`rounded-md py-1.5 font-mono-num text-[11px] font-medium transition ${
                      (homeCity ? maxDriveHours : 0) === opt.hours
                        ? 'bg-[#171715] text-white'
                        : 'text-[#6B6860] hover:text-[#171715] disabled:opacity-35'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[#57534E]">Theme</label>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {VIBE_OPTIONS.map((opt) => {
                const active = vibe === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVibe(opt.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? 'border-[#171715] bg-[#FAF9F6] ring-1 ring-[#171715]'
                        : 'border-[#E5E1D8] bg-white hover:border-[#C5BFB3]'
                    }`}
                  >
                    <div className={active ? 'text-[#171715]' : 'text-[#78716C]'}>
                      <VibeIcon vibe={opt.id} />
                    </div>
                    <div className="mt-1.5 text-xs font-semibold text-[#171715]">{opt.label}</div>
                    <div className="mt-0.5 text-[11px] leading-snug text-[#6B6860]">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-[#57534E]">Stops</span>
              {[2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setStopCount(n)}
                  className={`h-7 w-7 rounded-md font-mono-num text-xs font-semibold transition ${
                    stopCount === n
                      ? 'bg-[#171715] text-white'
                      : 'border border-[#DDD8CE] bg-white text-[#44403C] hover:border-[#171715]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#44403C]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={allowUniqueDining}
                  onChange={(e) => setAllowUniqueDining(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#171715]"
                />
                <span>Include unique dining</span>
              </label>

              {visitedIds.size > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={skipVisited}
                    onChange={(e) => setSkipVisited(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#171715]"
                  />
                  <span>Skip visited ({visitedIds.size})</span>
                </label>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={handleRoll}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171715] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#1C3D32]"
          >
            <Shuffle className="h-3.5 w-3.5" />
            <span>{preview ? 'Roll another route' : 'Generate route'}</span>
          </button>

          {errorMsg && (
            <div className="rounded-lg border border-[#EAE0CC] bg-[#FAF6EE] px-4 py-3 text-xs font-medium text-[#754C18]">
              {errorMsg}
            </div>
          )}

          {preview && previewTotals && (
            <div className="space-y-3 rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono-num text-[10.5px] text-[#1C3D32]">{preview.summaryNote}</p>
                  <h3 className="font-display mt-0.5 text-2xl leading-tight text-[#171715]">
                    {preview.title}
                  </h3>
                </div>
                <div className="flex items-center gap-2 font-mono-num text-[11px] font-medium text-[#44403C]">
                  <span>~{previewTotals.totalDistanceKm} km</span>
                  <span>·</span>
                  <span>{formatDurationMinutes(previewTotals.totalDriveMinutes)} drive</span>
                  <span>·</span>
                  <span>~{previewTotals.totalVisitHours}h</span>
                </div>
              </div>

              <div className="space-y-1">
                {preview.stops.map((spot, idx) => {
                  const cat = CATEGORIES[spot.category];
                  const leg = previewTotals.legs[idx];
                  return (
                    <div key={spot.id}>
                      <div className="flex items-center gap-2.5 rounded-lg border border-[#E5E1D8] bg-white px-3 py-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#171715] font-mono-num text-[11px] font-semibold text-white">
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#171715]">
                            <CategoryIcon category={spot.category} className="h-3.5 w-3.5 shrink-0 text-[#6B6860]" />
                            <span className="truncate">{spot.name}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[11px] text-[#78716C]">
                            <span className="inline-flex items-center gap-0.5">
                              <MapPin className="h-3 w-3" /> {spot.city}
                            </span>
                            <span>·</span>
                            <span>{cat.shortLabel}</span>
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 font-mono-num text-xs font-semibold text-[#171715]">
                          <Star className="h-3 w-3 fill-[#C28A2E] text-[#C28A2E]" />
                          {spot.rating.toFixed(1)}
                        </span>
                      </div>
                      {leg && (
                        <div className="ml-5 flex items-center gap-1.5 border-l border-dashed border-[#C7C1B5] py-1 pl-3.5 font-mono-num text-[10.5px] text-[#6B6860]">
                          <Car className="h-3 w-3" /> ~{leg.distanceKm} km (
                          {formatDurationMinutes(leg.durationMinutes)})
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  onApplyGeneratedTrip(preview);
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#1C3D32] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#171715]"
              >
                <Check className="h-4 w-4" />
                <span>Load onto map &amp; open planner</span>
                <Route className="h-3.5 w-3.5 opacity-80" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
