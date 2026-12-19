import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { ArrowRight, Heart, Pencil, Star, X } from 'lucide-react';
import type { Spot } from '../types';
import { CATEGORIES } from '../data/presets';
import { formatReviewCount } from '../utils/ranking';
import { STATIC_CATEGORY_FALLBACKS, toFastThumbUrl } from '../utils/photos';
import { formatNumber, TRANSLATIONS, type Lang } from '../i18n';
import { attachGermanyFocusOverlay } from '../utils/germanyFocusLayer';
import { buildSmoothClosedSvgPath } from '../utils/drawing';

interface StartPageProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  totalCount: number;
  spots: Spot[];
  onEnterMap: (initialTool?: 'none' | 'radius' | 'draw') => void;
  onEnterBilderbuch: (spotId?: string) => void;
}

const STEP_DURATIONS_MS = [3800, 4100, 4800] as const;

const GERMANY_BOUNDS: [[number, number], [number, number]] = [
  [47.32, 6.0],
  [54.92, 14.95],
];
const GERMANY_OVERVIEW_CENTER: [number, number] = [51.16, 10.45];

const DEMO_RADIUS_CENTER: [number, number] = [47.76, 11.48];
const CAMERA_ZOOM_SCALE = 1.92;

// Organic hand-sketched loop around Bavarian Alps, Fünfseenland & Chiemgau
const DEMO_DRAWN_LOOP_COORDS: Array<[number, number]> = [
  [48.18, 11.12],
  [48.14, 11.96],
  [47.96, 12.56],
  [47.62, 12.68],
  [47.36, 12.2],
  [47.34, 11.5],
  [47.4, 10.82],
  [47.62, 10.46],
  [47.92, 10.64],
  [48.1, 10.86],
];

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

const OVERVIEW_BEACON_COORDS: Array<[number, number]> = [
  [47.56, 11.15], // Bayerische Alpen
  [48.02, 8.18], // Schwarzwald
  [50.2, 7.34], // Mittelrhein / Burg Eltz
  [50.96, 14.07], // Sächsische Schweiz
  [54.55, 13.66], // Rügen / Ostsee
];

interface CameraGeometry {
  tx: number;
  ty: number;
  width: number;
  height: number;
  beacons: Array<{ x: number; y: number }>;
  drawnPathD: string;
  drawnStart: { x: number; y: number };
}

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
  const [legalOpen, setLegalOpen] = useState(false);
  const [camera, setCamera] = useState<CameraGeometry | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const dotsLayerRef = useRef<L.LayerGroup | null>(null);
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
    });

    const recomputeCamera = () => {
      const size = map.getSize();
      if (size.x <= 0 || size.y <= 0) return;

      const fitZoom = Math.max(
        4.75,
        Math.min(6.25, map.getBoundsZoom(GERMANY_BOUNDS, false, L.point(22, 22)))
      );
      map.setView(GERMANY_OVERVIEW_CENTER, fitZoom, { animate: false });

      const centerPt = map.latLngToContainerPoint(DEMO_RADIUS_CENTER);

      const rawTx = size.x / 2 - centerPt.x * CAMERA_ZOOM_SCALE;
      const rawTy = size.y / 2 - centerPt.y * CAMERA_ZOOM_SCALE;
      const minTx = size.x - size.x * CAMERA_ZOOM_SCALE;
      const minTy = size.y - size.y * CAMERA_ZOOM_SCALE;
      const tx = Math.max(minTx, Math.min(0, rawTx));
      const ty = Math.max(minTy, Math.min(0, rawTy));

      const beacons = OVERVIEW_BEACON_COORDS.map(([lat, lng]) => {
        const pt = map.latLngToContainerPoint([lat, lng]);
        return { x: pt.x, y: pt.y };
      });

      const loopScreenPts = DEMO_DRAWN_LOOP_COORDS.map(([lat, lng]) => {
        const pt = map.latLngToContainerPoint([lat, lng]);
        return {
          x: pt.x * CAMERA_ZOOM_SCALE + tx,
          y: pt.y * CAMERA_ZOOM_SCALE + ty,
        };
      });
      const drawnPathD = buildSmoothClosedSvgPath(loopScreenPts);
      const lastPt = loopScreenPts[loopScreenPts.length - 1];
      const firstPt = loopScreenPts[0];
      const drawnStart = {
        x: (lastPt.x + firstPt.x) / 2,
        y: (lastPt.y + firstPt.y) / 2,
      };

      setCamera({
        tx,
        ty,
        width: size.x,
        height: size.y,
        beacons,
        drawnPathD,
        drawnStart,
      });
    };

    L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      maxZoom: 16,
      detectRetina: true,
      keepBuffer: 4,
    }).addTo(map);

    const renderer = L.canvas({ padding: 0.4 });
    const dotsGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    canvasRef.current = renderer;
    dotsLayerRef.current = dotsGroup;

    recomputeCamera();
    const focusOverlay = attachGermanyFocusOverlay(map, { blurPx: 1.1, satellite: false });

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      recomputeCamera();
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
          radius: 4.2,
          color: '#FBF8F1',
          weight: 1.1,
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
        radius: highlight ? 3.8 : 2.5,
        color: '#FBF8F1',
        weight: highlight ? 1.0 : 0.65,
        fillColor: cat.color,
        fillOpacity: highlight ? 0.95 : 0.78,
        interactive: false,
      }).addTo(group);
    });
  }, [spots]);

  const activeExplore = exploreCards[explorePhotoIdx] || exploreCards[0];
  const displayCount = formatNumber(totalCount > 0 ? totalCount : 10000, lang);
  const zoomedIn = step === 1 || step === 2;

  const mapCameraStyle: React.CSSProperties =
    zoomedIn && camera
      ? {
          transformOrigin: '0 0',
          transform: `translate3d(${camera.tx.toFixed(1)}px, ${camera.ty.toFixed(1)}px, 0) scale(${CAMERA_ZOOM_SCALE})`,
          transition: 'transform 820ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        }
      : {
          transformOrigin: '0 0',
          transform: 'translate3d(0px, 0px, 0) scale(1)',
          transition: 'transform 820ms cubic-bezier(0.22, 1, 0.36, 1)',
          willChange: 'transform',
        };

  const pillLabels =
    lang === 'de'
      ? ['Ganz Deutschland', 'Gebiet zeichnen', 'Bilderbuch']
      : ['All of Germany', 'Draw an area', 'Bilderbuch'];

  const mapTopChip =
    step === 0
      ? lang === 'de'
        ? '51.16° N · Alle Regionen'
        : '51.16° N · All Regions'
      : step === 1
        ? lang === 'de'
          ? `Gebiet · ${t.demoRegion}`
          : `Area · ${t.demoRegion}`
        : lang === 'de'
          ? 'Bilderbuch · Vorschau'
          : 'Bilderbuch · Preview';

  const handleSelectStep = (idx: 0 | 1 | 2) => {
    setStep(idx);
    setStepNonce((n) => n + 1);
  };

  return (
    <div className="min-h-dvh-screen pt-safe pb-safe flex w-full flex-col bg-[#F6F3EC] text-[#18241E]">
      {/* Warm Editorial Header */}
      <header className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between border-b border-[#18241E]/12 px-5 sm:h-[72px] sm:px-10">
        <div className="flex items-baseline gap-3.5">
          <span className="font-editorial text-[26px] leading-none italic tracking-[-0.02em] text-[#18241E] sm:text-[28px]">
            fernweh
          </span>
          <span className="hidden font-mono text-[11px] tracking-[0.06em] text-[#6B7065] sm:inline">
            ATLAS DE · 51°09&apos;N 10°27&apos;E
          </span>
        </div>

        <div className="flex items-center gap-4 sm:gap-6">
          <div
            role="group"
            aria-label="Language"
            className="inline-flex items-center gap-1.5 text-[12px] tracking-[0.03em]"
          >
            <button
              type="button"
              onClick={() => onLangChange('de')}
              className={`py-1.5 transition ${
                lang === 'de'
                  ? 'font-semibold text-[#18241E]'
                  : 'text-[#848B80] hover:text-[#18241E]'
              }`}
            >
              DE
            </button>
            <span className="text-[#18241E]/25">/</span>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`py-1.5 transition ${
                lang === 'en'
                  ? 'font-semibold text-[#18241E]'
                  : 'text-[#848B80] hover:text-[#18241E]'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => onEnterMap('none')}
            className="inline-flex items-center gap-1.5 py-1.5 text-[13px] font-medium text-[#B85233] transition hover:text-[#963F24]"
          >
            <span>{t.openMap}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Editorial Hero */}
      <main className="mx-auto grid w-full max-w-[1280px] flex-1 grid-cols-1 items-center gap-8 px-5 py-6 sm:gap-10 sm:px-10 sm:py-10 lg:grid-cols-12 lg:gap-14">
        <div className="lg:col-span-5">
          <div className="font-mono text-[11px] font-medium tracking-[0.18em] text-[#B85233] uppercase">
            {lang === 'de' ? 'Reiseatlas Deutschland' : 'Germany Travel Atlas'}
          </div>

          <h1 className="font-editorial mt-3 text-[44px] leading-[1.03] font-normal tracking-[-0.025em] text-[#18241E] sm:text-[60px] sm:leading-[1.02]">
            {lang === 'de' ? (
              <>
                Deutschlands <em className="italic text-[#B85233]">10.000</em> beste Orte.
              </>
            ) : (
              <>
                Germany&apos;s <em className="italic text-[#B85233]">10,000</em> best places.
              </>
            )}
          </h1>

          {/* Tactile Editorial Pill Switcher with Circular Watch-Style Timer Ring */}
          <div className="mt-7 flex flex-wrap gap-2 sm:mt-9">
            {pillLabels.map((label, idx) => {
              const active = step === idx;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => handleSelectStep(idx as 0 | 1 | 2)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-[12.5px] font-medium transition-all duration-300 sm:text-[13px] ${
                    active
                      ? 'border-[#18241E] bg-[#18241E] text-[#F6F3EC] shadow-sm'
                      : 'border-[#18241E]/20 bg-[#FBF8F1]/65 text-[#4A554E] hover:border-[#18241E]/45 hover:text-[#18241E]'
                  }`}
                >
                  {active ? (
                    <svg
                      viewBox="0 0 16 16"
                      className="h-3.5 w-3.5 shrink-0 -rotate-90"
                      aria-hidden="true"
                    >
                      <circle
                        cx="8"
                        cy="8"
                        r="5.5"
                        fill="none"
                        stroke="rgba(246, 243, 236, 0.24)"
                        strokeWidth="1.75"
                      />
                      <circle
                        key={`ring-${step}-${stepNonce}`}
                        cx="8"
                        cy="8"
                        r="5.5"
                        fill="none"
                        stroke="#E39B7E"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeDasharray="34.56"
                        className="animate-ring-progress"
                        style={{ animationDuration: `${STEP_DURATIONS_MS[idx]}ms` }}
                      />
                    </svg>
                  ) : (
                    <span
                      className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center"
                      aria-hidden="true"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#18241E]/25" />
                    </span>
                  )}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Warm Terracotta Primary CTA */}
          <div className="mt-7 sm:mt-9">
            <button
              type="button"
              onClick={() => onEnterMap('none')}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#B85233] px-7 text-[14px] font-semibold tracking-[0.01em] text-white shadow-[0_14px_32px_-10px_rgba(184,82,51,0.52)] transition hover:bg-[#A04529] active:scale-[0.99] sm:h-12 sm:w-auto sm:text-[13.5px]"
            >
              <span>{t.exploreMap}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right: Framed Real Live Germany Map Showcase */}
        <div className="lg:col-span-7">
          <div
            onClick={() => onEnterMap(step === 1 ? 'draw' : 'none')}
            className="map-warm-atlas relative h-[350px] w-full cursor-pointer overflow-hidden rounded-[24px] border border-[#18241E]/15 bg-[#EAE4D7] shadow-[0_24px_60px_-24px_rgba(24,36,30,0.22)] sm:h-[510px] lg:h-[530px]"
          >
            {/* Real HiDPI Leaflet Map smoothly driven by 1 single GPU transform */}
            <div className="h-full w-full" style={mapCameraStyle}>
              <div ref={mapContainerRef} className="h-full w-full" />
            </div>

            {/* Crisp Vector SVG Live Map Indicators (Overview Beacons + Radius Radar Ring) */}
            {camera && (
              <svg
                className="pointer-events-none absolute inset-0 z-[440] h-full w-full"
                viewBox={`0 0 ${camera.width} ${camera.height}`}
                aria-hidden="true"
              >
                {/* Step 0: Gentle pulsing highlight beacons across Germany so the map feels immediately alive */}
                <g
                  style={{
                    opacity: zoomedIn ? 0 : 1,
                    transition: 'opacity 320ms ease',
                  }}
                >
                  {camera.beacons.map((b, i) => (
                    <g key={`beacon-${i}`} transform={`translate(${b.x.toFixed(1)}, ${b.y.toFixed(1)})`}>
                      <circle
                        cx={0}
                        cy={0}
                        r={8}
                        fill="none"
                        stroke="#B85233"
                        strokeWidth="1.5"
                        className="animate-map-beacon"
                        style={{ animationDelay: `${i * 0.55}s` }}
                      />
                      <circle
                        cx={0}
                        cy={0}
                        r={3.8}
                        fill="#B85233"
                        stroke="#FBF8F1"
                        strokeWidth="1.6"
                      />
                    </g>
                  ))}
                </g>

                {/* Step 1 & 2: Organic Hand-Drawn Freehand Loop Sketching Around the Alps */}
                {zoomedIn && camera.drawnPathD && (
                  <g key={`drawn-loop-${step === 1 ? stepNonce : 'settled'}`}>
                    {/* Soft warm fill blooming in right as the hand-drawn loop finishes closing */}
                    <path
                      d={camera.drawnPathD}
                      fill="rgba(184, 82, 51, 0.11)"
                      stroke="none"
                      className={step === 1 ? 'animate-sketch-fill' : ''}
                    />
                    {/* Crisp white halo tracing underneath the terracotta pen ink */}
                    <path
                      d={camera.drawnPathD}
                      pathLength={100}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.88)"
                      strokeWidth="6.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={step === 1 ? 'animate-sketch-stroke' : ''}
                    />
                    {/* Natural terracotta fountain-pen stroke */}
                    <path
                      d={camera.drawnPathD}
                      pathLength={100}
                      fill="none"
                      stroke="#B85233"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={step === 1 ? 'animate-sketch-stroke' : ''}
                    />
                    {/* Subtle start-anchor dot appearing right as the pen touches down */}
                    <circle
                      cx={camera.drawnStart.x}
                      cy={camera.drawnStart.y}
                      r={4}
                      fill="#B85233"
                      stroke="#FFFFFF"
                      strokeWidth="2"
                      className={step === 1 ? 'animate-sketch-anchor' : 'opacity-70'}
                    />
                    {/* Leading pen-nib dot mathematically locked to the exact drawing tip */}
                    {step === 1 && (
                      <>
                        <path
                          d={camera.drawnPathD}
                          pathLength={100}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="12"
                          strokeLinecap="round"
                          className="animate-sketch-pen"
                        />
                        <path
                          d={camera.drawnPathD}
                          pathLength={100}
                          fill="none"
                          stroke="#B85233"
                          strokeWidth="7.5"
                          strokeLinecap="round"
                          className="animate-sketch-pen"
                        />
                      </>
                    )}
                  </g>
                )}
              </svg>
            )}

            {/* Editorial Linen Coordinate Chip with Live Breathing Dot */}
            <div className="pointer-events-none absolute top-4 left-4 z-[450]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#18241E]/10 bg-[#FBF8F1]/94 px-3.5 py-1.5 font-mono text-[11px] font-medium text-[#18241E] shadow-[0_4px_14px_rgba(24,36,30,0.08)] backdrop-blur-md">
                <span className="relative flex h-2 w-2 items-center justify-center">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#B85233]/55" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#B85233]" />
                </span>
                <span>{mapTopChip}</span>
              </div>
            </div>

            {/* Smooth cross-fading bottom linen pills */}
            <div
              className={`pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center transition-all duration-400 ${
                step === 0 ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#18241E]/10 bg-[#FBF8F1]/95 px-4 py-2 text-[12px] font-medium text-[#18241E] shadow-[0_8px_24px_rgba(24,36,30,0.12)] backdrop-blur-md">
                <span className="h-1.5 w-1.5 rounded-full bg-[#19647E]" />
                <span className="tabular-nums">{t.photographedPlaces(displayCount)}</span>
              </div>
            </div>

            <div
              className={`pointer-events-none absolute right-4 bottom-4 left-4 z-[450] flex justify-center transition-all duration-400 ${
                step === 1 ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
              }`}
            >
              <div className="inline-flex items-center gap-2 rounded-full border border-[#18241E]/10 bg-[#FBF8F1]/96 px-4 py-2 text-[12px] shadow-[0_8px_24px_rgba(24,36,30,0.14)] backdrop-blur-md">
                <Pencil className="h-3.5 w-3.5 text-[#B85233]" />
                <span className="font-semibold text-[#18241E]">{t.demoRegion}</span>
                <span className="text-[#848B80]">·</span>
                <span className="font-medium text-[#5B6359]">
                  {lang === 'de' ? '4,5★+' : '4.5★+'}
                </span>
              </div>
            </div>

            {/* Warm Stage 03 Bilderbuch Preview Overlay */}
            <div
              onClick={(e) => {
                if (step !== 2) return;
                e.stopPropagation();
                onEnterBilderbuch(activeExplore.id);
              }}
              className={`absolute inset-0 z-[460] flex items-center justify-center bg-[#18241E]/52 p-3.5 backdrop-blur-[3px] transition-opacity duration-450 sm:p-8 ${
                step === 2 ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
              }`}
            >
              {activeExplore && (
                <div
                  className={`group relative h-full max-h-[285px] w-full max-w-[540px] overflow-hidden rounded-[22px] bg-[#18241E] shadow-[0_24px_60px_rgba(12,20,16,0.55)] ring-1 ring-[#FBF8F1]/25 transition-transform duration-500 sm:max-h-[410px] ${
                    step === 2 ? 'scale-100' : 'scale-95'
                  }`}
                >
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
                        className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#FBF8F1]/32"
                      >
                        {i === 0 && step === 2 && (
                          <div
                            key={`story-${explorePhotoIdx}-${stepNonce}`}
                            className="animate-progress-fill h-full w-full rounded-full bg-[#FBF8F1]"
                            style={{ animationDuration: '2400ms' }}
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <div
                    className={`absolute top-7 right-3.5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-medium backdrop-blur-md transition duration-300 ${
                      demoHearted
                        ? 'bg-[#FBF8F1] text-[#18241E] shadow-md'
                        : 'bg-black/40 text-white/90'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 ${demoHearted ? 'fill-[#B85233] text-[#B85233]' : ''}`}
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
                      <div className="font-editorial mt-0.5 truncate text-2xl font-normal tracking-[-0.015em] sm:text-3xl">
                        {activeExplore.name}
                      </div>
                    </div>

                    {activeExplore.photos.length > 1 && (
                      <div className="hidden shrink-0 items-center gap-1 rounded-xl bg-black/45 p-1 backdrop-blur-md ring-1 ring-white/15 sm:flex">
                        {activeExplore.photos.slice(0, 3).map((u, i) => (
                          <div
                            key={u}
                            className={`h-7 w-9 overflow-hidden rounded-[6px] ${
                              i === 0 ? 'ring-1.5 ring-[#FBF8F1]' : 'opacity-65'
                            }`}
                          >
                            <img src={toFastThumbUrl(u)} alt="" className="h-full w-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-5 pb-4 text-[11px] text-[#7D8479] sm:px-10">
        <span className="font-editorial text-[14px] italic text-[#18241E]/75">fernweh</span>
        <button
          type="button"
          onClick={() => setLegalOpen(true)}
          className="transition hover:text-[#18241E]"
        >
          {lang === 'de' ? 'Datenschutz & Hinweise' : 'Privacy & Legal'}
        </button>
      </footer>

      {legalOpen && (
        <div
          onClick={() => setLegalOpen(false)}
          className="fixed inset-0 z-[1000] flex items-center justify-center bg-[#18241E]/45 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[#18241E]/10 bg-[#FBF8F1] p-6 text-xs leading-relaxed text-[#4A554E] shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-lg text-[#18241E]">
                {lang === 'de' ? 'Datenschutz & Datenquellen' : 'Privacy & Data Sources'}
              </h2>
              <button
                type="button"
                onClick={() => setLegalOpen(false)}
                className="rounded-lg p-1 text-[#7D8479] hover:text-[#18241E]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              <p>
                {lang === 'de'
                  ? 'Fernweh setzt keine Tracking-Cookies und erfordert kein Benutzerkonto. Gemerkte Orte und Sprache werden ausschließlich lokal im Browser gespeichert.'
                  : 'Fernweh uses no tracking cookies and requires no account. Saved stops and language preference stay strictly in your browser.'}
              </p>
              <p>
                {lang === 'de'
                  ? 'Kartenkacheln stammen von OpenStreetMap (tile.openstreetmap.de) bzw. Esri, Fotos und Beliebtheitswerte aus Wikimedia Commons, Wikidata und Wikipedia.'
                  : 'Map tiles are loaded from OpenStreetMap (tile.openstreetmap.de) and Esri; photography and popularity data come from Wikimedia Commons, Wikidata, and Wikipedia.'}
              </p>
              <p>
                {lang === 'de'
                  ? 'Live-Sternebewertungen werden beim Eingrenzen eines Gebiets live über die offizielle Google Places API (New) abgerufen und nicht dauerhaft gespeichert. Freiwillige Community-Bewertungen und Tipps werden anonym in Google Cloud Firestore (EU / europe-west1) gespeichert.'
                  : 'Live star ratings are queried on demand via the official Google Places API (New) and never cached. Voluntary community ratings and tips are stored anonymously in Google Cloud Firestore (EU / europe-west1).'}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
