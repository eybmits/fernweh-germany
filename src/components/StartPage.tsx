import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowRight, CircleDot, Heart, Star } from 'lucide-react';
import type { Spot } from '../types';
import { CATEGORIES } from '../data/presets';
import { formatReviewCount } from '../utils/ranking';
import { STATIC_CATEGORY_FALLBACKS, toFastThumbUrl } from '../utils/photos';
import { formatNumber, TRANSLATIONS, type Lang } from '../i18n';
import { attachGermanyFocusOverlay } from '../utils/germanyFocusLayer';

interface StartPageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  totalCount: number;
  spots: Spot[];
  onEnterMap: (initialTool?: 'none' | 'radius') => void;
  onEnterBilderbuch: (spotId?: string) => void;
}

const STEP_DURATIONS_MS = [3600, 3900, 4800] as const;

const GERMANY_BOUNDS: [[number, number], [number, number]] = [
  [47.32, 6.0],
  [54.92, 14.95],
];
const GERMANY_OVERVIEW_CENTER: [number, number] = [51.16, 10.45];

const DEMO_RADIUS_CENTER: [number, number] = [47.72, 11.42];
const DEMO_RADIUS_KM = 95;

const DEMO_EXPLORE_IDS = [
  {
    id: 'koenigssee-obersee',
    name: 'Königssee & Obersee',
    city: 'Berchtesgadener Land',
    fallback: STATIC_CATEGORY_FALLBACKS.lakes,
  },
  {
    id: 'schloss-neuschwanstein',
    name: 'Schloss Neuschwanstein',
    city: 'Schwangau · Allgäu',
    fallback: STATIC_CATEGORY_FALLBACKS.castles,
  },
  {
    id: 'eibsee-zugspitze',
    name: 'Eibsee & Zugspitze',
    city: 'Grainau · Bayerische Alpen',
    fallback: STATIC_CATEGORY_FALLBACKS.lakes,
  },
];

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
  lang,
  onLangChange,
  totalCount,
  spots,
  onEnterMap,
  onEnterBilderbuch,
}: StartPageProps) {
  const t = TRANSLATIONS[lang].start;
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [stepNonce, setStepNonce] = useState(0);
  const [explorePhotoIdx, setExplorePhotoIdx] = useState(0);
  const [demoHearted, setDemoHearted] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const dotsLayerRef = useRef<L.LayerGroup | null>(null);
  const demoLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRef = useRef<L.Canvas | null>(null);
  const prevStepRef = useRef<number | null>(null);
  const overviewZoomRef = useRef<number>(5.75);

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
        rating: live?.rating || 0,
        reviews: live?.reviewCount || 0,
        photos,
      };
    });
  }, [spotById]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setStep((prev) => ((prev + 1) % 3) as 0 | 1 | 2);
      setStepNonce((n) => n + 1);
    }, STEP_DURATIONS_MS[step]);
    return () => window.clearTimeout(timer);
  }, [step, stepNonce]);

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

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: GERMANY_OVERVIEW_CENTER,
      zoom: 5.75,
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
      fadeAnimation: true,
      zoomAnimation: true,
    });

    const fitZoom = Math.max(4.75, Math.min(6.25, map.getBoundsZoom(GERMANY_BOUNDS, false, L.point(24, 24))));
    overviewZoomRef.current = fitZoom;
    map.setView(GERMANY_OVERVIEW_CENTER, fitZoom, { animate: false });

    L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      maxZoom: 16,
      keepBuffer: 4,
      updateWhenIdle: true,
    }).addTo(map);

    const renderer = L.canvas({ padding: 0.4 });
    const dotsGroup = L.layerGroup().addTo(map);
    const demoGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    canvasRef.current = renderer;
    dotsLayerRef.current = dotsGroup;
    demoLayerRef.current = demoGroup;

    const focusOverlay = attachGermanyFocusOverlay(map, { blurPx: 1.1, satellite: false });

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      overviewZoomRef.current = Math.max(
        4.75,
        Math.min(6.25, map.getBoundsZoom(GERMANY_BOUNDS, false, L.point(24, 24)))
      );
      focusOverlay.update();
    });
    ro.observe(mapContainerRef.current);

    return () => {
      ro.disconnect();
      focusOverlay.destroy();
      map.remove();
      mapRef.current = null;
      canvasRef.current = null;
      dotsLayerRef.current = null;
      demoLayerRef.current = null;
    };
  }, []);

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
      if (s.isCuratedHighlight || i % 14 === 0) sample.push(s);
    }

    sample.forEach((s) => {
      const cat = CATEGORIES[s.category];
      const highlight = Boolean(s.isCuratedHighlight);
      L.circleMarker([s.lat, s.lng], {
        renderer,
        radius: highlight ? 4.0 : 2.7,
        color: '#FFFFFF',
        weight: highlight ? 1.1 : 0.7,
        fillColor: cat.color,
        fillOpacity: highlight ? 0.95 : 0.78,
        interactive: false,
      }).addTo(group);
    });
  }, [spots]);

  useEffect(() => {
    const map = mapRef.current;
    const demoGroup = demoLayerRef.current;
    if (!map || !demoGroup) return;

    const prevStep = prevStepRef.current;
    prevStepRef.current = step;

    // 02 → 03: keep the settled radius map completely untouched underneath the Bilderbuch overlay
    if (step === 2 && prevStep === 1) {
      return;
    }

    let raf = 0;
    let expandTimer = 0;
    let cancelled = false;

    const clearPending = () => {
      cancelled = true;
      if (raf) cancelAnimationFrame(raf);
      if (expandTimer) window.clearTimeout(expandTimer);
      map.off('moveend', startCircleExpansion);
    };

    const drawRadiusOverlay = (animateExpansion: boolean) => {
      if (cancelled) return;
      demoGroup.clearLayers();

      const targetMeters = DEMO_RADIUS_KM * 1000;
      const circle = L.circle(DEMO_RADIUS_CENTER, {
        radius: animateExpansion ? 12000 : targetMeters,
        color: '#111318',
        weight: 1.8,
        dashArray: '6 5',
        fillColor: '#111318',
        fillOpacity: animateExpansion ? 0.03 : 0.1,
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

      if (!animateExpansion) return;

      const startTime = performance.now();
      const animMs = 580;
      const animateCircle = (now: number) => {
        if (cancelled) return;
        const elapsed = Math.min(1, (now - startTime) / animMs);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        circle.setRadius(12000 + (targetMeters - 12000) * eased);
        circle.setStyle({ fillOpacity: 0.03 + 0.07 * eased });
        if (elapsed < 1) {
          raf = requestAnimationFrame(animateCircle);
        }
      };
      raf = requestAnimationFrame(animateCircle);
    };

    function startCircleExpansion() {
      map?.off('moveend', startCircleExpansion);
      if (expandTimer) {
        window.clearTimeout(expandTimer);
        expandTimer = 0;
      }
      drawRadiusOverlay(true);
    }

    if (step === 0) {
      demoGroup.clearLayers();
      // Only glide back to full Germany when returning from 02/03 (avoid redundant initial bounce)
      if (prevStep !== null) {
        map.setView(GERMANY_OVERVIEW_CENTER, overviewZoomRef.current, {
          animate: true,
          duration: 0.7,
          easeLinearity: 0.25,
        });
      }
      return clearPending;
    }

    if (step === 1) {
      // Clear previous overlay before zooming, glide via GPU-composited setView, THEN expand circle cleanly
      demoGroup.clearLayers();
      map.once('moveend', startCircleExpansion);
      map.setView(DEMO_RADIUS_CENTER, 7.75, {
        animate: true,
        duration: 0.65,
        easeLinearity: 0.25,
      });
      // Safety fallback in case map was already at the exact target view
      expandTimer = window.setTimeout(startCircleExpansion, 720);
      return clearPending;
    }

    // Direct jump 01 → 03 (clicking step 03 manually)
    map.setView(DEMO_RADIUS_CENTER, 7.75, { animate: false });
    drawRadiusOverlay(false);
    return clearPending;
  }, [step]);

  const activeExplore = exploreCards[explorePhotoIdx] || exploreCards[0];
  const displayCount = formatNumber(totalCount > 0 ? totalCount : 10000, lang);

  const handleSelectStep = (idx: 0 | 1 | 2) => {
    setStep(idx);
    setStepNonce((n) => n + 1);
  };

  return (
    <div className="min-h-dvh-screen pt-safe pb-safe flex w-full flex-col bg-white text-[#111318]">
      {/* Minimal Header — Wordmark, Clean DE/EN Toggle & Quiet Link */}
      <header className="mx-auto flex h-14 w-full max-w-[1280px] items-center justify-between px-5 sm:h-16 sm:px-10">
        <span className="text-[19px] font-semibold tracking-[-0.035em] text-[#111318]">
          fernweh
        </span>

        <div className="flex items-center gap-4 sm:gap-6">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1.5 text-[12px] tracking-[0.02em]"
          >
            <button
              type="button"
              onClick={() => onLangChange('de')}
              className={`py-1.5 transition ${
                lang === 'de' ? 'font-semibold text-[#111318]' : 'text-[#9CA3AF] hover:text-[#111318]'
              }`}
            >
              DE
            </button>
            <span className="text-[#D1D5DB]">/</span>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`py-1.5 transition ${
                lang === 'en' ? 'font-semibold text-[#111318]' : 'text-[#9CA3AF] hover:text-[#111318]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => onEnterMap('none')}
            className="inline-flex items-center gap-1.5 py-1.5 text-[13px] font-medium text-[#525866] transition hover:text-[#111318]"
          >
            <span>{t.openMap}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-7 px-5 pt-2 pb-8 sm:gap-10 sm:px-10 sm:pt-4 sm:pb-14 lg:grid-cols-12 lg:gap-14 lg:pt-2">
        <div className="lg:col-span-5">
          <h1 className="text-[34px] leading-[1.06] font-semibold tracking-[-0.04em] text-[#111318] sm:text-[52px] sm:leading-[1.04]">
            {t.headline}
          </h1>

          {/* Architectural Single-Line Step Index — No Cards, No Badges, No Subtitles */}
          <div className="mt-6 divide-y divide-[#EFEFEF] border-y border-[#EFEFEF] sm:mt-10">
            {t.steps.map((item, idx) => {
              const active = step === idx;
              const num = `0${idx + 1}`;
              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => handleSelectStep(idx as 0 | 1 | 2)}
                  className="group relative flex w-full items-center gap-3.5 py-3.5 text-left transition sm:gap-4 sm:py-4"
                >
                  <span
                    className={`text-[12px] font-medium tabular-nums transition ${
                      active ? 'text-[#111318]' : 'text-[#B4BAC5] group-hover:text-[#6B7280]'
                    }`}
                  >
                    {num}
                  </span>

                  <span
                    className={`text-[14.5px] tracking-[-0.015em] transition sm:text-[15px] ${
                      active
                        ? 'font-medium text-[#111318]'
                        : 'font-normal text-[#8A909E] group-hover:text-[#374151]'
                    }`}
                  >
                    {item.title}
                  </span>

                  {active && (
                    <span
                      key={`line-${step}-${stepNonce}`}
                      className="animate-progress-fill pointer-events-none absolute right-0 -bottom-px left-0 h-[1.5px] bg-[#111318]"
                      style={{ animationDuration: `${STEP_DURATIONS_MS[idx]}ms` }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Primary Action */}
          <div className="mt-6 sm:mt-9">
            <button
              type="button"
              onClick={() => onEnterMap('none')}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#111318] px-5.5 text-[14px] font-medium text-white transition hover:bg-[#262933] active:scale-[0.99] sm:h-11 sm:w-auto sm:text-[13.5px]"
            >
              <span>{t.exploreMap}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right: Live Germany Map Showcase */}
        <div className="lg:col-span-7">
          <div
            onClick={() => onEnterMap(step === 1 ? 'radius' : 'none')}
            className="start-preview-map map-muted-tiles relative h-[340px] w-full cursor-pointer overflow-hidden rounded-2xl bg-[#EDF1F5] shadow-[0_20px_56px_-24px_rgba(17,19,24,0.16)] ring-1 ring-black/[0.06] sm:h-[520px] lg:h-[540px]"
          >
            <div ref={mapContainerRef} className="h-full w-full" />

            <div className="pointer-events-none absolute top-3.5 left-3.5 z-[450]">
              <div className="inline-flex items-center gap-2 rounded-lg bg-white/92 px-3 py-1.5 text-[12px] font-medium text-[#111318] shadow-[0_2px_10px_rgba(17,19,24,0.08)] ring-1 ring-black/[0.05] backdrop-blur-md">
                <span className="text-[#8A909E] tabular-nums">{step + 1}/3</span>
                <span>{t.steps[step].chip}</span>
              </div>
            </div>

            {step === 0 && (
              <div
                key="stage-0-bar"
                className="animate-gentle-pop pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center"
              >
                <div className="inline-flex items-center gap-2 rounded-xl bg-white/94 px-3.5 py-2 text-[12px] font-medium text-[#111318] shadow-[0_8px_24px_rgba(17,19,24,0.12)] ring-1 ring-black/[0.05] backdrop-blur-md">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#19647E]" />
                  <span className="tabular-nums">{t.photographedPlaces(displayCount)}</span>
                </div>
              </div>
            )}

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
                  <span className="text-[#6B7280]">{t.demoRegion}</span>
                </div>
              </div>
            )}

            {step === 2 && activeExplore && (
              <div
                key="stage-2-bilderbuch"
                onClick={(e) => {
                  e.stopPropagation();
                  onEnterBilderbuch(activeExplore.id);
                }}
                className="animate-gentle-pop absolute inset-0 z-[460] flex items-center justify-center bg-[#0B0D12]/58 p-3.5 backdrop-blur-[3px] sm:p-8"
              >
                <div className="group relative h-full max-h-[280px] w-full max-w-[540px] overflow-hidden rounded-2xl bg-[#13151B] shadow-[0_24px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/15 sm:max-h-[410px]">
                  <img
                    key={activeExplore.photos[0]}
                    src={activeExplore.photos[0]}
                    alt={activeExplore.name}
                    className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.02]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/45 to-transparent" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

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
                    <span>{demoHearted ? t.saved : t.save}</span>
                  </div>

                  <div className="absolute right-0 bottom-0 left-0 flex items-end justify-between gap-3 p-4 sm:p-5">
                    <div className="min-w-0 text-white">
                      <div className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-white/85 tabular-nums">
                        {activeExplore.rating > 0 && (
                          <>
                            <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                            <span>{activeExplore.rating.toFixed(1)}</span>
                            {activeExplore.reviews > 0 && (
                              <span className="text-white/60">
                                ({formatReviewCount(activeExplore.reviews)})
                              </span>
                            )}
                            <span className="text-white/40">·</span>
                          </>
                        )}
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
