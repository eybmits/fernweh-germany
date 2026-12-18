import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowRight,
  BookOpen,
  CircleDot,
  Compass,
  Heart,
  Images,
  Star,
} from 'lucide-react';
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
    num: '01',
    title: 'See all of Germany at once',
    desc: 'Every castle, alpine lake, gorge, 3D archery park, spa, and viewpoint on one fast map.',
    durationMs: 3600,
    chip: 'Full Germany map',
  },
  {
    num: '02',
    title: 'Drop a circle where you want to go',
    desc: 'Set a driving radius from anywhere — or draw your own weekend region right on the map.',
    durationMs: 3900,
    chip: 'Select radius or draw area',
  },
  {
    num: '03',
    title: 'Swipe full-screen photos & save stops',
    desc: 'Flip through HD pictures in Bilderbuch, heart your favorites, and open your driving route.',
    durationMs: 4800,
    chip: 'Explore in Bilderbuch',
  },
] as const;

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
const SEED_PINS: Array<{ lat: number; lng: number; color: string; rating?: number }> = [
  { lat: 47.5576, lng: 10.7498, color: '#88292F', rating: 4.6 },
  { lat: 50.205, lng: 7.3365, color: '#88292F', rating: 4.7 },
  { lat: 50.9619, lng: 14.0731, color: '#23577A', rating: 4.8 },
  { lat: 47.5453, lng: 12.9718, color: '#19647E', rating: 4.8 },
  { lat: 53.5438, lng: 9.9889, color: '#4E3C7A', rating: 4.8 },
  { lat: 52.4042, lng: 13.0385, color: '#2D6A4F', rating: 4.8 },
  { lat: 48.3233, lng: 8.9675, color: '#88292F', rating: 4.7 },
  { lat: 47.4563, lng: 10.9923, color: '#19647E', rating: 4.8 },
  { lat: 54.573, lng: 13.6624, color: '#19647E', rating: 4.6 },
  { lat: 51.3156, lng: 9.4158, color: '#2D6A4F', rating: 4.8 },
  { lat: 49.4106, lng: 8.7153, color: '#6E4C36', rating: 4.7 },
  { lat: 51.5364, lng: 6.8705, color: '#4E3C7A', rating: 4.8 },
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

  // Auto-advance the 3-step visual walkthrough cleanly
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
      setStepNonce((n) => n + 1);
    }, DEMO_STEPS[step].durationMs);
    return () => window.clearTimeout(timer);
  }, [step, stepNonce]);

  // Inside Step 3 (Bilderbuch Exploration), smoothly flip between 2 highlights & tap the heart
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

  // Boot real live Leaflet Germany Map inside the Hero preview
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [51.18, 10.45],
      zoom: 6,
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

    map.fitBounds(
      [
        [47.27, 5.86],
        [55.05, 15.04],
      ],
      { padding: [22, 22], animate: false }
    );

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

  // Plot real Germany places onto the live Startpage map (fast 60fps sample across all 16 states)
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

    // All star-rated highlights + evenly distributed sample across all 10,000 places (~850 live dots)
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
      // Step 1: Full Germany map view
      map.flyToBounds(
        [
          [47.27, 5.86],
          [55.05, 15.04],
        ],
        { padding: [22, 22], duration: 0.95 }
      );

      // Subtle floating star pills for iconic nationwide landmarks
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
          html: `<div style="display:inline-flex;align-items:center;gap:3px;background:rgba(255,255,255,0.95);color:#0B0D12;border:1px solid rgba(11,13,18,0.12);border-radius:99px;padding:2px 7px;box-shadow:0 3px 10px rgba(11,13,18,0.16);font-size:10px;font-weight:700;"><span style="color:#F59E0B;">★</span><span>${h.label}</span></div>`,
          iconSize: [42, 20],
          iconAnchor: [21, 10],
        });
        L.marker([h.lat, h.lng], { icon, interactive: false }).addTo(demoGroup);
      });
      return;
    }

    // Step 2 & Step 3: Zoom smoothly into the chosen region and animate an expanding radius circle
    map.flyTo(DEMO_RADIUS_CENTER, 8, { duration: 1.0, easeLinearity: 0.35 });

    const circle = L.circle(DEMO_RADIUS_CENTER, {
      radius: 8000,
      color: '#0B0D12',
      weight: 2,
      dashArray: '6 5',
      fillColor: '#0B0D12',
      fillOpacity: 0.11,
      interactive: false,
    }).addTo(demoGroup);

    const centerDot = L.divIcon({
      className: '',
      html: `<div style="position:relative;width:14px;height:14px;"><div class="animate-pulse-ring" style="position:absolute;top:50%;left:50%;width:38px;height:38px;border-radius:99px;border:2px solid #0B0D12;"></div><div style="width:14px;height:14px;border-radius:99px;background:#0B0D12;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(0,0,0,0.35);"></div></div>`,
      iconSize: [14, 14],
      iconAnchor: [7, 7],
    });
    L.marker(DEMO_RADIUS_CENTER, { icon: centerDot, interactive: false, zIndexOffset: 500 }).addTo(
      demoGroup
    );

    // Smoothly expand the circle radius from 8km -> 95km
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
            onClick={() => onEnterMap('none')}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B0D12] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#232733]"
          >
            <span>Enter</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Hero: Clean Intro & 3-Step Visual Guide | Live Interactive Germany Map Demo */}
      <main className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-6 pt-3 pb-14 sm:px-10 lg:grid-cols-12 lg:gap-12 lg:pt-6">
        {/* Left: Confident Modern Headline + Interactive 3-Step Story + Actions */}
        <div className="lg:col-span-5">
          <h1 className="text-[40px] leading-[1.03] font-semibold tracking-[-0.035em] text-[#0B0D12] sm:text-[52px]">
            Germany&apos;s 10,000 best places.
          </h1>

          <p className="mt-4 max-w-md text-[15px] leading-[1.6] text-[#5B6270]">
            Castles, alpine lakes, salt mines, distilleries, gorges, 3D archery, theme parks,
            thermal spas, and destination dining across Germany — ranked so the best trips lead.
          </p>

          {/* 3-Step Synced Interactive Walkthrough */}
          <div className="mt-7 space-y-2">
            {DEMO_STEPS.map((item, idx) => {
              const active = step === idx;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => handleSelectStep(idx as 0 | 1 | 2)}
                  className={`relative block w-full overflow-hidden rounded-2xl border p-3.5 text-left transition ${
                    active
                      ? 'border-[#0B0D12]/15 bg-[#F6F7F9]'
                      : 'border-transparent bg-transparent hover:bg-[#FAFBFD]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition ${
                        active ? 'bg-[#0B0D12] text-white' : 'bg-[#EEF0F4] text-[#6B7280]'
                      }`}
                    >
                      {item.num}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[13.5px] font-semibold tracking-[-0.01em] transition ${
                          active ? 'text-[#0B0D12]' : 'text-[#4B5563]'
                        }`}
                      >
                        {item.title}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-[#6B7280]">{item.desc}</p>
                    </div>
                  </div>

                  {/* Smooth Progress Line on Active Step */}
                  {active && (
                    <div className="absolute right-0 bottom-0 left-0 h-[2px] bg-[#E5E7EB]">
                      <div
                        key={`prog-${step}-${stepNonce}`}
                        className="animate-progress-fill h-full bg-[#0B0D12]"
                        style={{ animationDuration: `${item.durationMs}ms` }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Primary Actions */}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onEnterMap('none')}
              className="inline-flex items-center gap-2 rounded-full bg-[#0B0D12] px-6 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-[#232733] active:scale-[0.99]"
            >
              <span>Explore the map</span>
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
        </div>

        {/* Right: Real Live Germany Map with Animated 3-Step Visual Walkthrough */}
        <div className="lg:col-span-7">
          <div className="relative h-[440px] w-full overflow-hidden rounded-[28px] border border-[#E6E8EE] bg-[#EDF1F5] shadow-[0_24px_64px_-22px_rgba(11,13,18,0.2)] sm:h-[540px]">
            {/* Live Leaflet Map Canvas */}
            <div ref={mapContainerRef} className="h-full w-full" />

            {/* Top Floating Step Indicator Pill */}
            <div className="pointer-events-none absolute top-4 right-4 left-4 z-[450] flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/92 px-3.5 py-1.5 text-xs font-medium text-[#0B0D12] shadow-[0_2px_14px_rgba(11,13,18,0.12)] backdrop-blur-md">
                {step === 0 && <Compass className="h-3.5 w-3.5 text-[#0B0D12]" />}
                {step === 1 && <CircleDot className="h-3.5 w-3.5 text-[#0B0D12]" />}
                {step === 2 && <Images className="h-3.5 w-3.5 text-[#0B0D12]" />}
                <span>
                  Step {step + 1} of 3 · {DEMO_STEPS[step].chip}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onEnterMap(step === 1 ? 'radius' : 'none')}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[#0B0D12]/90 px-3.5 py-1.5 text-xs font-medium text-white shadow-md backdrop-blur-md transition hover:bg-[#0B0D12]"
              >
                <span>{step === 1 ? 'Try radius now' : 'Open full map'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Step 1 Bottom Floating Summary */}
            {step === 0 && (
              <div
                key="stage-0-bar"
                className="animate-gentle-pop pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center"
              >
                <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full bg-white/94 px-4 py-2 text-xs font-medium text-[#0B0D12] shadow-[0_10px_30px_rgba(11,13,18,0.16)] backdrop-blur-md">
                  <span className="h-2 w-2 rounded-full bg-[#19647E]" />
                  <span className="tabular-nums">{displayCount} photographed places</span>
                  <span className="text-[#CBD5E1]">·</span>
                  <span className="text-[#6B7280]">Click any spot or draw a zone</span>
                </div>
              </div>
            )}

            {/* Step 2 Bottom Floating Radius Pill (mirrors the real map UX!) */}
            {step === 1 && (
              <div
                key="stage-1-bar"
                className="animate-gentle-pop pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center"
              >
                <div className="pointer-events-auto inline-flex items-center gap-3 rounded-full bg-white/96 px-4 py-2 text-xs shadow-[0_12px_32px_rgba(11,13,18,0.18)] backdrop-blur-md">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B0D12] tabular-nums">
                    <CircleDot className="h-3.5 w-3.5" />
                    {DEMO_RADIUS_KM} km radius
                  </span>
                  <span className="text-[#6B7280]">Bavarian Alps</span>
                  <button
                    type="button"
                    onClick={() => onEnterMap('radius')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#0B0D12] px-3 py-1 text-[11px] font-medium text-white transition hover:bg-[#232733]"
                  >
                    <BookOpen className="h-3 w-3" />
                    <span>Bilderbuch</span>
                  </button>
                </div>
              </div>
            )}

            {/* Step 3 Animated Bilderbuch Exploration Overlay right over the dimmed map! */}
            {step === 2 && activeExplore && (
              <div
                key="stage-2-bilderbuch"
                className="animate-gentle-pop absolute inset-0 z-[460] flex items-center justify-center bg-[#090A0D]/62 p-5 backdrop-blur-[3px] sm:p-8"
              >
                <div
                  onClick={() => onEnterBilderbuch(activeExplore.id)}
                  className="group relative h-full max-h-[410px] w-full max-w-[540px] cursor-pointer overflow-hidden rounded-[22px] bg-[#13151B] shadow-[0_24px_60px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
                >
                  <img
                    key={activeExplore.photos[0]}
                    src={activeExplore.photos[0]}
                    alt={activeExplore.name}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/50 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/88 via-black/35 to-transparent" />

                  {/* Story Progress Bars */}
                  <div className="absolute top-3 right-3.5 left-3.5 flex gap-1.5">
                    {activeExplore.photos.map((u, i) => (
                      <div
                        key={u}
                        className={`h-1 flex-1 rounded-full ${
                          i === 0 ? 'bg-white' : 'bg-white/35'
                        }`}
                      />
                    ))}
                  </div>

                  {/* Animated Saved Pill */}
                  <div
                    className={`absolute top-8 right-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold backdrop-blur-md transition duration-300 ${
                      demoHearted
                        ? 'scale-105 bg-white text-[#0B0D12] shadow-lg'
                        : 'bg-black/45 text-white/90'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 ${demoHearted ? 'fill-[#0B0D12] text-[#0B0D12]' : ''}`}
                    />
                    <span>{demoHearted ? 'Saved to trip' : 'Save'}</span>
                  </div>

                  {/* Caption + Mini Multi-Photo Filmstrip */}
                  <div className="absolute right-0 bottom-0 left-0 flex items-end justify-between gap-3 p-4 sm:p-5">
                    <div className="min-w-0 text-white">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-white/85 tabular-nums">
                        <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                        <span>{activeExplore.rating.toFixed(1)}</span>
                        <span className="text-white/65">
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
                      <div className="hidden shrink-0 items-center gap-1 rounded-xl bg-black/45 p-1 backdrop-blur-md ring-1 ring-white/15 sm:flex">
                        {activeExplore.photos.slice(0, 3).map((u, i) => (
                          <div
                            key={u}
                            className={`h-7 w-9 overflow-hidden rounded-md ${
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
