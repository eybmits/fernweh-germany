import { useState } from 'react';
import { Plus, Star, X } from 'lucide-react';
import type { CategoryId, RegionId, Spot, WeatherMode } from '../types';
import { CATEGORY_LIST, GERMAN_CITIES, REGIONS } from '../data/presets';

interface AddSpotModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddCustomSpot: (spot: Spot) => void;
}

export function AddSpotModal({ isOpen, onClose, onAddCustomSpot }: AddSpotModalProps) {
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [category, setCategory] = useState<CategoryId>('scenic');
  const [region, setRegion] = useState<Exclude<RegionId, 'all'>>('bavaria_alps');
  const [city, setCity] = useState('');
  const [latStr, setLatStr] = useState('48.1351');
  const [lngStr, setLngStr] = useState('11.5820');
  const [rating, setRating] = useState(4.8);
  const [weather, setWeather] = useState<WeatherMode>('outdoor');
  const [durationHours, setDurationHours] = useState(2);
  const [dateTip, setDateTip] = useState('');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCityQuickFill = (cityId: string) => {
    const c = GERMAN_CITIES.find((x) => x.id === cityId);
    if (!c) return;
    setCity(c.name);
    setLatStr(c.lat.toFixed(4));
    setLngStr(c.lng.toFixed(4));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Please enter a place name.');
      return;
    }
    const lat = Number(latStr);
    const lng = Number(lngStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < 46.5 || lat > 55.5 || lng < 5.2 || lng > 15.8) {
      setError('Coordinates should be inside Germany (lat 47–55, lng 5.8–15.1).');
      return;
    }

    const cleanCity = city.trim() || 'Germany';
    const newSpot: Spot = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      subtitle: subtitle.trim() || 'Personal Roadtrip Discovery',
      category,
      region,
      state: 'Germany',
      city: cleanCity,
      lat,
      lng,
      rating: Number(rating.toFixed(1)),
      reviewCount: 250,
      source: 'curated',
      weather,
      durationHours,
      priceTier: 'low',
      bestSeason: 'Year-round',
      bestTime: 'Anytime',
      vibes: ['Personal Pick'],
      description:
        subtitle.trim() ||
        `Personal Germany roadtrip discovery near ${cleanCity}, saved to your local atlas.`,
      dateTip:
        dateTip.trim() || 'Personal saved spot — open in Google Maps for live directions.',
      googleMapsUrl:
        googleMapsUrl.trim() ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${trimmedName} ${cleanCity} Germany`
        )}`,
      reviews: [],
    };

    onAddCustomSpot(newSpot);
    setName('');
    setSubtitle('');
    setDateTip('');
    setGoogleMapsUrl('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1250] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[#E5E1D8] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E5E1D8] bg-[#FAF9F6] px-6 py-4">
          <div>
            <p className="font-mono-num text-[10.5px] font-medium tracking-[0.1em] text-[#78716C] uppercase">
              Personal Atlas
            </p>
            <h2 className="font-display mt-0.5 text-2xl leading-none text-[#171715]">
              Add a Germany Place
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add spot modal"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-white text-[#57534E] hover:border-[#171715] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-3.5 overflow-y-auto px-6 py-5">
          <div>
            <label className="text-xs font-medium text-[#57534E]">Place name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder='e.g. "3D-Bogenparcours Altmühltal"'
              className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#57534E]">Short description</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="e.g. Forest archery ridge with sunset views"
              className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-[#57534E]">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as CategoryId)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs font-medium text-[#171715] outline-none focus:border-[#171715]"
              >
                {CATEGORY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[#57534E]">Region</label>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as Exclude<RegionId, 'all'>)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs font-medium text-[#171715] outline-none focus:border-[#171715]"
              >
                {REGIONS.filter((r) => r.id !== 'all').map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-3 sm:col-span-1">
              <label className="text-xs font-medium text-[#57534E]">City / town</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Garmisch"
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#57534E]">Latitude</label>
              <input
                type="text"
                value={latStr}
                onChange={(e) => setLatStr(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 font-mono-num text-xs text-[#171715] outline-none focus:border-[#171715]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#57534E]">Longitude</label>
              <input
                type="text"
                value={lngStr}
                onChange={(e) => setLngStr(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 font-mono-num text-xs text-[#171715] outline-none focus:border-[#171715]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#78716C]">
            <span>Near city:</span>
            <select
              defaultValue=""
              onChange={(e) => handleCityQuickFill(e.target.value)}
              className="rounded-md border border-[#E5E1D8] bg-[#FAF9F6] px-2 py-1 text-[11px] font-medium text-[#44403C]"
            >
              <option value="">Quick-fill coordinates…</option>
              {GERMAN_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium text-[#57534E]">
                <Star className="h-3 w-3 fill-[#C28A2E] text-[#C28A2E]" />
                <span className="font-mono-num">{rating.toFixed(1)}</span>
              </label>
              <input
                type="range"
                min={3.5}
                max={5.0}
                step={0.1}
                value={rating}
                onChange={(e) => setRating(Number(e.target.value))}
                className="mt-2.5 w-full accent-[#171715]"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-[#57534E]">Weather</label>
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value as WeatherMode)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-2 text-xs font-medium text-[#171715]"
              >
                <option value="outdoor">Outdoor</option>
                <option value="indoor">Rain-safe</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-[#57534E]">Visit hours</label>
              <input
                type="number"
                min={0.5}
                max={8}
                step={0.5}
                value={durationHours}
                onChange={(e) => setDurationHours(Number(e.target.value) || 2)}
                className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-2.5 py-2 font-mono-num text-xs text-[#171715]"
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[#57534E]">Roadtrip tip (optional)</label>
            <input
              type="text"
              value={dateTip}
              onChange={(e) => setDateTip(e.target.value)}
              placeholder="Parking, best time of day, booking note…"
              className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
            />
          </div>

          <div>
            <label className="text-xs font-medium text-[#57534E]">Google Maps URL (optional)</label>
            <input
              type="url"
              value={googleMapsUrl}
              onChange={(e) => setGoogleMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/…"
              className="mt-1 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#EBD6D7] bg-[#FBF4F4] px-3 py-2 text-xs font-medium text-[#88292F]">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#171715] px-4 py-2.5 text-xs font-medium text-white transition hover:bg-[#1C3D32]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add to atlas</span>
          </button>
        </form>
      </div>
    </div>
  );
}
