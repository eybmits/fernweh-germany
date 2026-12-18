import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowRight, BookOpen, CircleDot, Heart, Star } from 'lucide-react';
import type { Spot } from '../types';
import { CATEGORIES } from '../data/presets';
import { formatReviewCount } from '../utils/ranking';
import { STATIC_CATEGORY_FALLBACKS, toFastThumbUrl } from '../utils/photos';

interface StartPageProps {
  totalCount: number;
  spots: Spot[];
  onEnterMap: (initialTool?: 'none' | 'radius') => void;
  onEnterBilderbuch: (spotId?: string) => void;
}

const DEMO_STEPS = [
  {
    title: 'Browse Germany',
    desc: '10,000 places on one map.',
    durationMs: 3600,
    chip: 'Full map',
  },
  {
    title: 'Pick an area',
    desc: 'Drop a radius or draw a region.',
    durationMs: 3900,
    chip: 'Radius & draw',
  },
  {
    title: 'Swipe Bilderbuch',
    desc: 'Full-screen photos, save your route.',
    durationMs: 4800,
    chip: 'Bilderbuch',
  },
] as const;

const GERMANY_BOUNDS: [[number, number], [number, number]] = [
  [47.32, 6.0],
  [54.92, 14.95],
];

// Bavarian Alps demo target for Step 2 (circle) & Step 3 (Bilderbuch exploration)
const DEMO_RADIUS_CENTER: [number, number] = [47.62, 11.42];
const DEMO_RADIUS_KM = 95;

const DEMO_EXPLORE_IDS = [
  {
    id: 'koenigssee-obersee',
    name: 'Königssee & Obersee',
    city: 'Berchtesgadener Land',
    rating: 4.8,
    reviews: 41200,
    fallback: STATIC_CATEGORY_FALLBACKS.lakes,
  },
  {
    id: 'schloss-neuschwanstein',
    name: 'Schloss Neuschwanstein',
    city: 'Schwangau · Allgäu',
    rating: 4.6,
    reviews: 108400,
    fallback: STATIC_CATEGORY_FALLBACKS.castles,
  },
  {
    id: 'eibsee-zugspitze',
    name: 'Eibsee & Zugspitze',
    city: 'Grainau · Bavarian Alps',
    rating: 4.8,
    reviews: 27600,
    fallback: STATIC_CATEGORY_FALLBACKS.lakes,
  },
];

// Fallback iconic coordinates if atlas.json is still fetching in the first ~150ms
const SEED_PINS: Array<{ lat: number; lng: number; color: string }> = [
  { lat: 47.5576, lng: 10.7498, color: '#88292F' },
  { lat: 50.205, lng: 7.3365, color: '#88292F' },
  { lat: 50.9619, lng: 14.0731, color: '#23577A' },
  { lat: 47.5453, lng: 12.9718, color: '#19647E' },
  { lat: 53.5438, lng: 9.9889, color: '#4E3C7A' },
  { lat: 52.4042, lng: 13.0385, color: '#2D6A4F' },
  { lat: 48.3233, lng: 8.9675, color: '#88292F' },
  { lat: 47.4563, lng: 10.9923, color: '#19647E' },
  { lat: 54.573, lng: 13.6624, color: '#19647E' },
  { lat: 51.3156, lng: 9.4158, color: '#2D6A4F' },
  { lat: 49.4106, lng: 8.7153, color: '#6E4C36' },
  { lat: 51.5364, lng: 6.8705, color: '#4E3C7A' },
];

export function StartPage({
  totalCount,
  spots,
  onEnterMap,
  onEnterBilderbuch,
}: StartPageProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [stepNonce, setStepNonce] = useState(0);
  const [explorePhotoIdx, setExplorePhotoIdx] = useState(0);
  const [demoHearted, setDemoHearted] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const dotsLayerRef = useRef<L.LayerGroup | null>(null);
  const demoLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRef = useRef<L.Canvas | null>(null);

  const spotById = useMemo(() => new Map(spots.map((s) => [s.id, s])), [spots]);

  const exploreCards = useMemo(() => {
    return DEMO_EXPLORE_IDS.map((item) => {
      const live = spotById.get(item.id);
      const photos =
        live?.photoUrls && live.photoUrls.length > 0
          ? live.photoUrls.slice(0, 4)
          : [live?.photoUrl || item.fallback];
      return {
        ...item,
        name: live?.name || item.name,
        city: live?.city || item.city,
        rating: live?.rating || item.rating,
        reviews: live?.reviewCount || item.reviews,
        photos,
      };
    });
  }, [spotById]);

  // Auto-advance the 3-step visual walkthrough
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
      setStepNonce((n) => n + 1);
    }, DEMO_STEPS[step].durationMs);
    return () => window.clearTimeout(timer);
  }, [step, stepNonce]);

  // Inside Step 3 (Bilderbuch preview), flip between 2 highlights & tap Save
  useEffect(() => {
    if (step !== 2) {
      setExplorePhotoIdx(0);
      setDemoHearted(false);
      return;
    }
    const t1 = window.setTimeout(() => setDemoHearted(true), 1200);
    const t2 = window.setTimeout(() => {
      setDemoHearted(false);
      setExplorePhotoIdx(1);
    }, 2400);
    const t3 = window.setTimeout(() => setDemoHearted(true), 3500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [step, stepNonce]);

  // Boot live Leaflet Germany map
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [51.15, 10.45],
      zoom: 6.25,
      zoomSnap: 0.25,
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: false,
      touchZoom: false,
      preferCanvas: true,
    });

    L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      maxZoom: 16,
    }).addTo(map);

    map.fitBounds(GERMANY_BOUNDS, { padding: [16, 16], animate: false });

    const renderer = L.canvas({ padding: 0.4 });
    const dotsGroup = L.layerGroup().addTo(map);
    const demoGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    canvasRef.current = renderer;
    dotsLayerRef.current = dotsGroup;
    demoLayerRef.current = demoGroup;

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(mapContainerRef.current);

    return () => {
      ro.disconnect();
      map.remove();
      mapRef.current = null;
      canvasRef.current = null;
      dotsLayerRef.current = null;
      demoLayerRef.current = null;
    };
  }, []);

  // Plot real Germany places onto the live Startpage map
  useEffect(() => {
    const group = dotsLayerRef.current;
    const renderer = canvasRef.current;
    if (!group || !renderer) return;
    group.clearLayers();

    if (spots.length === 0) {
      SEED_PINS.forEach((p) => {
        L.circleMarker([p.lat, p.lng], {
          renderer,
          radius: 4.5,
          color: '#FFFFFF',
          weight: 1.2,
          fillColor: p.color,
          fillOpacity: 0.92,
          interactive: false,
        }).addTo(group);
      });
      return;
    }

    const sample: Spot[] = [];
    for (let i = 0; i < spots.length; i++) {
      const s = spots[i];
      if (s.rating > 0 || i % 15 === 0) sample.push(s);
    }

    sample.forEach((s) => {
      const cat = CATEGORIES[s.category];
      L.circleMarker([s.lat, s.lng], {
        renderer,
        radius: s.rating > 0 ? 4.2 : 2.8,
        color: '#FFFFFF',
        weight: s.rating > 0 ? 1.1 : 0.7,
        fillColor: cat.color,
        fillOpacity: s.rating > 0 ? 0.96 : 0.78,
        interactive: false,
      }).addTo(group);
    });
  }, [spots]);

  // Choreograph the real map camera + expanding radius circle across Steps 0 -> 1 -> 2
  useEffect(() => {
    const map = mapRef.current;
    const demoGroup = demoLayerRef.current;
    if (!map || !demoGroup) return;

    demoGroup.clearLayers();

    if (step === 0) {
      map.flyToBounds(GERMANY_BOUNDS, { padding: [16, 16], duration: 0.95 });

      const nationwideHighlights = [
        { lat: 53.5438, lng: 9.9889, label: '4.8' },
        { lat: 52.4042, lng: 13.0385, label: '4.8' },
        { lat: 50.9619, lng: 14.0731, label: '4.8' },
        { lat: 50.205, lng: 7.3365, label: '4.7' },
        { lat: 47.5453, lng: 12.9718, label: '4.8' },
      ];
      nationwideHighlights.forEach((h) => {
        const icon = L.divIcon({
          className: '',
          html: `<div style="display:inline-flex;align-items:center;gap:3px;background:rgba(255,255,255,0.96);color:#111318;border:1px solid rgba(17,19,24,0.10);border-radius:8px;padding:2px 6.5px;box-shadow:0 2px 8px rgba(17,19,24,0.12);font-size:10px;font-weight:600;"><span style="color:#F59E0B;">★</span><span>${h.label}</span></div>`,
          iconSize: [42, 20],
          iconAnchor: [21, 10],
        });
        L.marker([h.lat, h.lng], { icon, interactive: false }).addTo(demoGroup);
      });
      return;
    }

    map.flyTo(DEMO_RADIUS_CENTER, 8, { duration: 1.0, easeLinearity: 0.35 });

    const circle = L.circle(DEMO_RADIUS_CENTER, {
      radius: 8000,
      color: '#111318',
      weight: 1.8,
      dashArray: '6 5',
      fillColor: '#111318',
      fillOpacity: 0.1,
      interactive: false,
    }).addTo(demoGroup);

    const centerDot = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:12px;height:12px;"><div class="animate-pulse-ring" style="position:absolute;top:50%;left:50%;width:34px;height:34px;border-radius:99px;border:1.8px solid #111318;"></div><div style="width:12px;height:12px;border-radius:99px;background:#111318;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div></div>`,
      iconSize: [12, 12],
      iconAnchor: [6, 6],
    });
    L.marker(DEMO_RADIUS_CENTER, { icon: centerDot, interactive: false, zIndexOffset: 500 }).addTo(
      demoGroup
    );

    const targetMeters = DEMO_RADIUS_KM * 1000;
    const startTime = performance.now();
    const animMs = step === 1 ? 850 : 10;
    let raf = 0;

    const animateCircle = (now: number) => {
      const t = Math.min(1, (now - startTime) / animMs);
      const eased = 1 - Math.pow(1 - t, 3);
      circle.setRadius(8000 + (targetMeters - 8000) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(animateCircle);
      }
    };
    raf = requestAnimationFrame(animateCircle);

    return () => cancelAnimationFrame(raf);
  }, [step]);

  const activeExplore = exploreCards[explorePhotoIdx] || exploreCards[0];
  const displayCount = totalCount > 0 ? totalCount.toLocaleString() : '10,000';

  const handleSelectStep = (idx: 0 | 1 | 2) => {
    setStep(idx);
    setStepNonce((n) => n + 1);
  };

  return (
    <div className="flex min-h-screen w-full flex-col bg-white text-[#111318]">
      {/* Minimal Header — Just Wordmark & Quiet Link */}
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between px-6 sm:px-10">
        <span className="text-[19px] font-semibold tracking-[-0.035em] text-[#111318]">
          fernweh
        </span>

        <button
          type="button"
          onClick={() => onEnterMap('none')}
          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#525866] transition hover:text-[#111318]"
        >
          <span>Open map</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </header>

      {/* Main Split Hero */}
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-10 px-6 pt-4 pb-14 sm:px-10 lg:grid-cols-12 lg:gap-14 lg:pt-2">
        {/* Left: Crisp Headline, Borderless Vertical Rail Walkthrough & Clean Actions */}
        <div className="lg:col-span-5">
          <h1 className="text-[40px] leading-[1.04] font-semibold tracking-[-0.04em] text-[#111318] sm:text-[52px]">
            Germany&apos;s 10,000 best places.
          </h1>

          {/* Clean Hairline Vertical Rail (No Bulky Cards or Circular Number Badges) */}
          <div className="mt-10 border-l border-[#EAECEF]">
            {DEMO_STEPS.map((item, idx) => {
              const active = step === idx;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => handleSelectStep(idx as 0 | 1 | 2)}
                  className="group relative block w-full py-3.5 pl-5 text-left transition"
                >
                  {/* Animated Active Hairline Indicator */}
                  {active && (
                    <span
                      key={`rail-${step}-${stepNonce}`}
                      className="animate-progress-fill-y absolute top-0 bottom-0 -left-px w-[2px] bg-[#111318]"
                      style={{ animationDuration: `${item.durationMs}ms` }}
                    />
                  )}

                  <div
                    className={`text-[14px] font-medium tracking-[-0.015em] transition ${
                      active ? 'text-[#111318]' : 'text-[#8A909E] group-hover:text-[#374151]'
                    }`}
                  >
                    {item.title}
                  </div>
                  <p
                    className={`mt-0.5 text-[13px] transition ${
                      active ? 'text-[#525866]' : 'text-[#A0A6B4] group-hover:text-[#6B7280]'
                    }`}
                  >
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Primary Actions — Clean Modern Squircle Geometry */}
          <div className="mt-9 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onEnterMap('none')}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#111318] px-5 text-[13.5px] font-medium text-white transition hover:bg-[#262933] active:scale-[0.99]"
            >
              <span>Explore map</span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => onEnterBilderbuch()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#F3F4F6] px-4.5 text-[13.5px] font-medium text-[#111318] transition hover:bg-[#E7E9EE] active:scale-[0.99]"
            >
              <BookOpen className="h-4 w-4 text-[#525866]" />
              <span>Bilderbuch</span>
            </button>
          </div>
        </div>

        {/* Right: Clean Live Germany Map Showcase */}
        <div className="lg:col-span-7">
          <div
            onClick={() => onEnterMap(step === 1 ? 'radius' : 'none')}
            className="map-muted-tiles relative h-[430px] w-full cursor-pointer overflow-hidden rounded-2xl bg-[#EDF1F5] shadow-[0_20px_56px_-24px_rgba(17,19,24,0.16)] ring-1 ring-black/[0.06] sm:h-[540px]"
          >
            {/* Live Leaflet Map Canvas */}
            <div ref={mapContainerRef} className="h-full w-full" />

            {/* Subtle Top-Left Step Label */}
            <div className="pointer-events-none absolute top-3.5 left-3.5 z-[450]">
              <div className="inline-flex items-center gap-2 rounded-lg bg-white/92 px-3 py-1.5 text-[12px] font-medium text-[#111318] shadow-[0_2px_10px_rgba(17,19,24,0.08)] ring-1 ring-black/[0.05] backdrop-blur-md">
                <span className="text-[#8A909E] tabular-nums">{step + 1}/3</span>
                <span>{DEMO_STEPS[step].chip}</span>
              </div>
            </div>

            {/* Step 1 Quiet Bottom Status */}
            {step === 0 && (
              <div
                key="stage-0-bar"
                className="animate-gentle-pop pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center"
              >
                <div className="inline-flex items-center gap-2 rounded-xl bg-white/94 px-3.5 py-2 text-[12px] font-medium text-[#111318] shadow-[0_8px_24px_rgba(17,19,24,0.12)] ring-1 ring-black/[0.05] backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#19647E]" />
                  <span className="tabular-nums">{displayCount} photographed places</span>
                </div>
              </div>
            )}

            {/* Step 2 Radius Indicator */}
            {step === 1 && (
              <div
                key="stage-1-bar"
                className="animate-gentle-pop pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center"
              >
                <div className="inline-flex items-center gap-2.5 rounded-xl bg-white/95 px-3.5 py-2 text-[12px] shadow-[0_8px_24px_rgba(17,19,24,0.14)] ring-1 ring-black/[0.05] backdrop-blur-md">
                  <CircleDot className="h-3.5 w-3.5 text-[#111318]" />
                  <span className="font-semibold text-[#111318] tabular-nums">
                    {DEMO_RADIUS_KM} km
                  </span>
                  <span className="text-[#6B7280]">Bavarian Alps</span>
                </div>
              </div>
            )}

            {/* Step 3 Live Bilderbuch Preview */}
            {step === 2 && activeExplore && (
              <div
                key="stage-2-bilderbuch"
                onClick={(e) => {
                  e.stopPropagation();
                  onEnterBilderbuch(activeExplore.id);
                }}
                className="animate-gentle-pop absolute inset-0 z-[460] flex items-center justify-center bg-[#0B0D12]/58 p-5 backdrop-blur-[3px] sm:p-8"
              >
                <div className="group relative h-full max-h-[410px] w-full max-w-[540px] overflow-hidden rounded-2xl bg-[#13151B] shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/15">
                  <img
                    key={activeExplore.photos[0]}
                    src={activeExplore.photos[0]}
                    alt={activeExplore.name}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.02]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                  {/* Story Progress Bars */}
                  <div className="absolute top-3 right-3.5 left-3.5 flex gap-1.5">
                    {activeExplore.photos.map((u, i) => (
                      <div
                        key={u}
                        className={`h-[3px] flex-1 rounded-full ${
                          i === 0 ? 'bg-white' : 'bg-white/35'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Animated Saved Indicator */}
                  <div
                    className={`absolute top-7 right-3.5 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium backdrop-blur-md transition duration-300 ${
                      demoHearted
                        ? 'bg-white text-[#111318] shadow-md'
                        : 'bg-black/40 text-white/90'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 ${demoHearted ? 'fill-[#111318] text-[#111318]' : ''}`}
                    />
                    <span>{demoHearted ? 'Saved' : 'Save'}</span>
                  </div>

                  {/* Caption + Mini Multi-Photo Filmstrip */}
                  <div className="absolute right-0 bottom-0 left-0 flex items-end justify-between gap-3 p-4 sm:p-5">
                    <div className="min-w-0 text-white">
                      <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-white/85 tabular-nums">
                        <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                        <span>{activeExplore.rating.toFixed(1)}</span>
                        <span className="text-white/60">
                          ({formatReviewCount(activeExplore.reviews)})
                        </span>
                        <span className="text-white/40">·</span>
                        <span className="truncate">{activeExplore.city}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xl font-semibold tracking-[-0.025em] sm:text-2xl">
                        {activeExplore.name}
                      </div>
                    </div>

                    {activeExplore.photos.length > 1 && (
                      <div className="hidden shrink-0 items-center gap-1 rounded-lg bg-black/45 p-1 backdrop-blur-md ring-1 ring-white/15 sm:flex">
                        {activeExplore.photos.slice(0, 3).map((u, i) => (
                          <div
                            key={u}
                            className={`h-7 w-9 overflow-hidden rounded-[5px] ${
                              i === 0 ? 'ring-1.5 ring-white' : 'opacity-65'
                            }`}
                          >
                            <img src={toFastThumbUrl(u)} alt="" className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
