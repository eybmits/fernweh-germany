import { useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CategoryId } from '../types';
import { CATEGORY_LIST } from '../data/presets';

interface GoogleApiModalProps {
  isOpen: boolean;
  hasServerKey: boolean;
  sessionApiKey: string;
  isSearching: boolean;
  lastSummary: string | null;
  lastError: string | null;
  onClose: () => void;
  onSaveSessionKey: (key: string) => void;
  onRunLiveSearch: (options: {
    query: string;
    category: CategoryId | 'all';
    useViewport: boolean;
    minRating: number;
  }) => Promise<void>;
}

const QUICK_SEARCH_CHIPS = [
  { label: '3D-Bogenparcours', query: '3D Bogenparcours Bogenschießen', category: 'archery' as const },
  { label: 'Castles & ruins', query: 'Burg Schloss Burgruine', category: 'castles' as const },
  { label: 'Special exhibitions', query: 'Sonderausstellung Immersive Ausstellung Museum', category: 'exhibitions' as const },
  { label: 'Gorges & caves', query: 'Klamm Wasserfall Tropfsteinhöhle', category: 'gorges' as const },
  { label: 'Scenic viewpoints', query: 'Aussichtspunkt Hängebrücke Baumwipfelpfad', category: 'scenic' as const },
  { label: 'Unique dining', query: 'Erlebnisrestaurant Dunkelrestaurant Panoramarestaurant Burgrestaurant', category: 'unique_dining' as const },
];

export function GoogleApiModal({
  isOpen,
  hasServerKey,
  sessionApiKey,
  isSearching,
  lastSummary,
  lastError,
  onClose,
  onSaveSessionKey,
  onRunLiveSearch,
}: GoogleApiModalProps) {
  const [keyInput, setKeyInput] = useState(sessionApiKey);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryId | 'all'>('all');
  const [useViewport, setUseViewport] = useState(true);
  const [minRating, setMinRating] = useState(4.3);

  if (!isOpen) return null;

  const isConnected = hasServerKey || sessionApiKey.trim().length > 10;

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveSessionKey(keyInput.trim());
  };

  const handleSubmitSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await onRunLiveSearch({ query, category, useViewport, minRating });
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[2px] sm:p-6"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E5E1D8] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-[#E5E1D8] bg-[#FAF9F6] px-6 py-5">
          <div>
            <p className="font-mono-num text-[10.5px] font-medium tracking-[0.1em] text-[#78716C] uppercase">
              Google Places API (New)
            </p>
            <h2 className="font-display mt-1 text-3xl leading-none text-[#171715]">
              Live Google Discovery
            </h2>
            <p className="mt-1.5 text-xs text-[#6B6860]">
              Connect a Google Maps key to run multi-category sweeps across your drawn area/radius
              for live ratings, reviews &amp; up to 5 Google Maps traveler photos per place — or use{' '}
              <strong>Load all spots here</strong> on the map without any API key.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Google Places dialog"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E1D8] bg-white text-[#57534E] hover:border-[#171715] hover:text-[#171715]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-[#D2E3DB] bg-[#F2F7F4] p-3.5 text-xs text-[#194937]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <strong>Restaurant filter active:</strong> Everyday restaurants, cafés, bars, fast
              food, and hotels are stripped automatically — only landmark/experiential dining worth
              a roadtrip is allowed through.
            </div>
          </div>

          <div className="rounded-xl border border-[#E5E1D8] bg-[#FAF9F6] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#171715]">
                <KeyRound className="h-3.5 w-3.5 text-[#6B6860]" />
                <span>API Key</span>
              </div>
              {isConnected ? (
                <span className="inline-flex items-center gap-1 font-mono-num text-[10.5px] font-medium text-[#1E5641]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {hasServerKey ? 'Connected (.env)' : 'Connected (Session)'}
                </span>
              ) : (
                <span className="font-mono-num text-[10.5px] text-[#78716C]">
                  Built-in atlas (1,657 spots)
                </span>
              )}
            </div>

            {!hasServerKey && (
              <form onSubmit={handleSaveKey} className="mt-3 flex gap-2">
                <input
                  type="password"
                  value={keyInput}
                  onChange={(e) => setKeyInput(e.target.value)}
                  placeholder="Paste AIza… key with Places API (New) enabled"
                  className="flex-1 rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs text-[#171715] outline-none focus:border-[#171715]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#171715] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#1C3D32]"
                >
                  Save
                </button>
              </form>
            )}

            <p className="mt-2 text-[11px] leading-relaxed text-[#78716C]">
              Enable <strong>Places API (New)</strong> in Google Cloud Console, or add{' '}
              <code className="rounded bg-[#ECE8DF] px-1 text-[#171715]">GOOGLE_MAPS_API_KEY</code>{' '}
              to <code className="rounded bg-[#ECE8DF] px-1 text-[#171715]">.env</code>.
            </p>
          </div>

          <form onSubmit={handleSubmitSearch} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-[#57534E]">Quick queries</label>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {QUICK_SEARCH_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => {
                      setQuery(chip.query);
                      setCategory(chip.category);
                    }}
                    className="rounded-md border border-[#E5E1D8] bg-white px-2.5 py-1 text-[11px] font-medium text-[#44403C] transition hover:border-[#171715] hover:text-[#171715]"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-[#57534E]">
                Custom query (optional)
              </label>
              <div className="relative mt-1.5">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#78716C]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder='e.g. "3D Bogenparcours Schwarzwald" or "Sonderausstellung München"'
                  className="w-full rounded-lg border border-[#DDD8CE] bg-white py-2 pr-3 pl-9 text-xs text-[#171715] outline-none focus:border-[#171715]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#57534E]">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CategoryId | 'all')}
                  className="mt-1.5 w-full rounded-lg border border-[#DDD8CE] bg-white px-3 py-2 text-xs font-medium text-[#171715] outline-none focus:border-[#171715]"
                >
                  <option value="all">All categories</option>
                  {CATEGORY_LIST.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#57534E]">
                  Min rating (<span className="font-mono-num">{minRating.toFixed(1)}</span>)
                </label>
                <input
                  type="range"
                  min={3.5}
                  max={4.5}
                  step={0.1}
                  value={minRating}
                  onChange={(e) => setMinRating(Number(e.target.value))}
                  className="mt-3 w-full accent-[#171715]"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E5E1D8] bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-[#44403C]">
              <input
                type="checkbox"
                checked={useViewport}
                onChange={(e) => setUseViewport(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#171715]"
              />
              <MapPin className="h-3.5 w-3.5 text-[#78716C]" />
              <span>Restrict search to visible map area</span>
            </label>

            {lastError && (
              <div className="rounded-lg border border-[#EBD6D7] bg-[#FBF4F4] px-3.5 py-2.5 text-xs font-medium text-[#88292F]">
                {lastError}
              </div>
            )}

            {lastSummary && (
              <div className="rounded-lg border border-[#D2E3DB] bg-[#F2F7F4] px-3.5 py-2.5 text-xs font-medium text-[#194937]">
                {lastSummary}
              </div>
            )}

            <button
              type="submit"
              disabled={!isConnected || isSearching}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#171715] px-5 py-2.5 text-xs font-medium text-white transition hover:bg-[#1C3D32] disabled:cursor-not-allowed disabled:bg-[#DDD8CE] disabled:text-[#78716C]"
            >
              {isSearching ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Querying Google Places…</span>
                </>
              ) : (
                <span>
                  {isConnected
                    ? 'Run live Google Places search'
                    : 'Enter a Google API key above to search live'}
                </span>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
