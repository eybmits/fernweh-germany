import { ArrowRight, BookOpen, Check, Star } from 'lucide-react';
import type { Spot } from '../types';
import { formatReviewCount } from '../utils/ranking';
import { STATIC_CATEGORY_FALLBACKS } from '../utils/photos';

interface StartPageProps {
  totalCount: number;
  spots: Spot[];
  sortMode: 'stars' | 'stars_x_reviews';
  onSortModeChange: (mode: 'stars' | 'stars_x_reviews') => void;
  onEnterMap: () => void;
  onEnterBilderbuch: (spotId?: string) => void;
}

const FEATURED_SHOWCASE = [
  {
    id: 'bastei-bridge',
    name: 'Bastei & Basteibrücke',
    city: 'Saxon Switzerland',
    rating: 4.8,
    reviews: 49500,
    fallback: STATIC_CATEGORY_FALLBACKS.scenic,
  },
  {
    id: 'burg-eltz',
    name: 'Burg Eltz',
    city: 'Moselle Valley',
    rating: 4.7,
    reviews: 42800,
    fallback: STATIC_CATEGORY_FALLBACKS.castles,
  },
  {
    id: 'koenigssee-obersee',
    name: 'Königssee & Obersee',
    city: 'Bavarian Alps',
    rating: 4.8,
    reviews: 41200,
    fallback: STATIC_CATEGORY_FALLBACKS.lakes,
  },
  {
    id: 'partnachklamm',
    name: 'Partnachklamm',
    city: 'Garmisch-Partenkirchen',
    rating: 4.8,
    reviews: 29800,
    fallback: STATIC_CATEGORY_FALLBACKS.gorges,
  },
];

export function StartPage({
  totalCount,
  spots,
  sortMode,
  onSortModeChange,
  onEnterMap,
  onEnterBilderbuch,
}: StartPageProps) {
  const spotById = new Map(spots.map((s) => [s.id, s]));

  const gallery = FEATURED_SHOWCASE.map((item) => {
    const live = spotById.get(item.id);
    return {
      ...item,
      photo: live?.photoUrl || item.fallback,
      rating: live?.rating || item.rating,
      reviews: live?.reviewCount || item.reviews,
    };
  });

  const displayCount = totalCount > 0 ? totalCount.toLocaleString() : '10,000';

  return (
    <div className="min-h-screen w-full overflow-y-auto bg-white text-[#0B0D12]">
      {/* Minimal Top Bar */}
      <header className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6 sm:px-10">
        <span className="text-[20px] font-bold tracking-[-0.035em] text-[#0B0D12]">
          fernweh<span className="text-[#94A3B8]">.de</span>
        </span>

        <div className="flex items-center gap-5">
          <span className="hidden text-xs font-medium text-[#6B7280] tabular-nums sm:inline">
            {displayCount} places · 13 categories
          </span>
          <button
            type="button"
            onClick={onEnterMap}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0D12] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#232733]"
          >
            <span>Enter</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Editorial Split */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 pt-4 pb-14 sm:px-10 lg:grid-cols-12 lg:gap-14 lg:pt-8">
        {/* Left: Sharp Modern Copy + Transparent Ranking Selection */}
        <div className="lg:col-span-6">
          <h1 className="text-[40px] leading-[1.03] font-semibold tracking-[-0.035em] text-[#0B0D12] sm:text-[54px]">
            Germany&apos;s {displayCount} best places.
          </h1>

          <p className="mt-4 max-w-lg text-[15px] leading-[1.6] text-[#5B6270]">
            A visual roadtrip and date atlas across Germany — castles, alpine lakes, gorges, 3D
            archery, thermal spas, exhibitions, and viewpoints. Top highlights are ranked by star
            consensus, and all {displayCount} places are ranked by real German readership.
          </p>

          {/* Two Explicit Ranking Algorithms */}
          <div className="mt-7">
            <p className="text-[11px] font-semibold tracking-[0.06em] text-[#8A91A0] uppercase">
              Choose how places are ranked
            </p>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onSortModeChange('stars_x_reviews')}
                className={`group rounded-2xl border p-4 text-left transition ${
                  sortMode === 'stars_x_reviews'
                    ? 'border-[#0B0D12] bg-[#F7F8FA] ring-1 ring-[#0B0D12]'
                    : 'border-[#E6E8EE] bg-white hover:border-[#B6BCC9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#0B0D12]">
                    Consensus <span className="font-normal text-[#6B7280]">(Stars × Reviews)</span>
                  </span>
                  <span
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full transition ${
                      sortMode === 'stars_x_reviews'
                        ? 'bg-[#0B0D12] text-white'
                        : 'border border-[#D1D5DF]'
                    }`}
                  >
                    {sortMode === 'stars_x_reviews' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-[1.55] text-[#5B6270]">
                  Bayesian-weighted consensus: high stars multiplied by log review agreement. A
                  4.8★ landmark loved by 49k people beats 15-review outliers and mediocre tourist
                  traps.
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSortModeChange('stars')}
                className={`group rounded-2xl border p-4 text-left transition ${
                  sortMode === 'stars'
                    ? 'border-[#0B0D12] bg-[#F7F8FA] ring-1 ring-[#0B0D12]'
                    : 'border-[#E6E8EE] bg-white hover:border-[#B6BCC9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-[#0B0D12]">Stars only</span>
                  <span
                    className={`flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full transition ${
                      sortMode === 'stars'
                        ? 'bg-[#0B0D12] text-white'
                        : 'border border-[#D1D5DF]'
                    }`}
                  >
                    {sortMode === 'stars' && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                  </span>
                </div>
                <p className="mt-2 text-xs leading-[1.55] text-[#5B6270]">
                  Pure star order from 4.9★ down, tie-broken by review volume. Ideal for surfacing
                  quieter hidden gems and niche 3D-Bogenparcours with smaller crowds.
                </p>
              </button>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onEnterMap}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B0D12] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#232733] active:scale-[0.99]"
            >
              <span>Explore Germany</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onEnterBilderbuch()}
              className="inline-flex items-center gap-2 rounded-full border border-[#DDE1EA] bg-white px-5 py-3 text-sm font-medium text-[#0B0D12] transition hover:border-[#0B0D12] hover:bg-[#F7F8FA]"
            >
              <BookOpen className="h-4 w-4 text-[#5B6270]" />
              <span>Open Bilderbuch</span>
            </button>
          </div>

          {/* Quiet Capability Strip */}
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#EFF1F5] pt-5 text-xs text-[#7B8293]">
            <span>Draw any region or radius</span>
            <span className="text-[#D5D9E2]">·</span>
            <span>Full-screen swipe Bilderbuch</span>
            <span className="text-[#D5D9E2]">·</span>
            <span>One-click Google Maps route</span>
          </div>
        </div>

        {/* Right: Asymmetric Real HD Germany Photography Grid */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:col-span-6">
          <div className="flex flex-col gap-3 sm:gap-4">
            {[gallery[0], gallery[2]].map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEnterBilderbuch(item.id)}
                className={`group relative overflow-hidden rounded-2xl bg-[#F2F4F7] text-left ${
                  i === 0 ? 'aspect-[4/4.6]' : 'aspect-[4/3.2]'
                }`}
              >
                <img
                  src={item.photo}
                  alt={item.name}
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute right-3.5 bottom-3.5 left-3.5 text-white">
                  <div className="inline-flex items-center gap-1 text-[11px] font-medium text-white/90 tabular-nums">
                    <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                    <span>{item.rating.toFixed(1)}</span>
                    <span className="text-white/65">· {formatReviewCount(item.reviews)}</span>
                  </div>
                  <div className="mt-0.5 truncate text-sm font-semibold tracking-[-0.01em]">
                    {item.name}
                  </div>
                  <div className="truncate text-[11px] text-white/75">{item.city}</div>
                </div>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 pt-6 sm:gap-4 sm:pt-10">
            {[gallery[1], gallery[3]].map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onEnterBilderbuch(item.id)}
                className={`group relative overflow-hidden rounded-2xl bg-[#F2F4F7] text-left ${
                  i === 0 ? 'aspect-[4/3.2]' : 'aspect-[4/4.6]'
                }`}
              >
                <img
                  src={item.photo}
                  alt={item.name}
                  decoding="async"
                  className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <div className="absolute right-3.5 bottom-3.5 left-3.5 text-white">
                  <div className="inline-flex items-center gap-1 text-[11px] font-medium text-white/90 tabular-nums">
                    <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                    <span>{item.rating.toFixed(1)}</span>
                    <span className="text-white/65">· {formatReviewCount(item.reviews)}</span>
                  </div>
                  <div className="mt-0.5 truncate text-sm font-semibold tracking-[-0.01em]">
                    {item.name}
                  </div>
                  <div className="truncate text-[11px] text-white/75">{item.city}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
