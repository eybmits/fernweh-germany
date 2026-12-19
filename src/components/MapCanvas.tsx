import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BookOpen,
  CircleDot,
  Layers,
  LocateFixed,
  Pencil,
  RotateCcw,
  X,
} from 'lucide-react';
import type {
  AreaSelection,
  HomeCity,
  MapDrawTool,
  RankedSpot,
  Spot,
} from '../types';
import { CATEGORIES, GERMAN_CITIES } from '../data/presets';
import { formatAnnualReaders } from '../utils/ranking';
import { getCardThumbUrl, STATIC_CATEGORY_THUMB_FALLBACKS } from '../utils/photos';
import {
  finalizeFreehandLoop,
  renderLiveFreehandStroke,
  type ScreenPoint,
} from '../utils/drawing';
import {
  CATEGORY_TAB_LABELS,
  formatCityDisplay,
  formatNumber,
  TRANSLATIONS,
  type Lang,
} from '../i18n';
import {
  attachGermanyFocusOverlay,
  type GermanyFocusHandle,
} from '../utils/germanyFocusLayer';

interface MapCanvasProps {
  lang: Lang;
  spots: RankedSpot[];
  savedSpots: Spot[];
  savedIds: Set<string>;
  hoveredSpotId: string | null;
  focusTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  drawTool: MapDrawTool;
  areaSelection: AreaSelection | null;
  startCity: HomeCity | null;
  onToggleSave: (spotId: string) => void;
  onOpenSpotInBilderbuch: (spotId: string) => void;
  onDrawToolChange: (tool: MapDrawTool) => void;
  onAreaSelectionChange: (area: AreaSelection | null) => void;
  onSelectStartCity: (city: HomeCity | null) => void;
  onUseGpsForRadius: () => void;
  onOpenBilderbuch: () => void;
}

function escapeHtml(input: string): string {
  return input
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function MapCanvas({
  lang,
  spots,
  savedSpots,
  savedIds,
  hoveredSpotId,
  focusTarget,
  drawTool,
  areaSelection,
  startCity,
  onToggleSave,
  onOpenSpotInBilderbuch,
  onDrawToolChange,
  onAreaSelectionChange,
  onSelectStartCity,
  onUseGpsForRadius,
  onOpenBilderbuch,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const areaLayerRef = useRef<L.LayerGroup | null>(null);
  const dotsLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);
  const focusOverlayRef = useRef<GermanyFocusHandle | null>(null);

  const [satellite, setSatellite] = useState(false);
  const [viewState, setViewState] = useState<{
    zoom: number;
    bounds: { north: number; south: number; east: number; west: number } | null;
  }>({ zoom: 6, bounds: null });

  const callbacksRef = useRef({
    onToggleSave,
    onOpenSpotInBilderbuch,
    onAreaSelectionChange,
    onDrawToolChange,
  });
  callbacksRef.current = {
    onToggleSave,
    onOpenSpotInBilderbuch,
    onAreaSelectionChange,
    onDrawToolChange,
  };

  const langRef = useRef<Lang>(lang);
  langRef.current = lang;
  const t = TRANSLATIONS[lang].map;

  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;

  // Boot Leaflet once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [51.15, 10.45],
      zoom: 6.5,
      zoomSnap: 0.25,
      minZoom: 5.5,
      maxZoom: 18,
      zoomControl: false,
      preferCanvas: true,
    });

    // Frame Germany tightly from the Alps to Sylt/Rügen (no excess Sweden/Latvia above!)
    map.fitBounds(
      [
        [47.32, 6.0],
        [54.92, 14.95],
      ],
      { padding: [16, 16], animate: false }
    );

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const tile = L.tileLayer('https://tile.openstreetmap.de/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    const renderer = L.canvas({ padding: 0.5 });
    const areaGroup = L.layerGroup().addTo(map);
    const dotsGroup = L.layerGroup().addTo(map);
    const routeGroup = L.layerGroup().addTo(map);
    const markersGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    tileLayerRef.current = tile;
    canvasRendererRef.current = renderer;
    areaLayerRef.current = areaGroup;
    dotsLayerRef.current = dotsGroup;
    routeLayerRef.current = routeGroup;
    markersLayerRef.current = markersGroup;

    const onMove = () => {
      const b = map.getBounds();
      const next = {
        north: b.getNorth(),
        south: b.getSouth(),
        east: b.getEast(),
        west: b.getWest(),
      };
      setViewState({
        zoom: map.getZoom(),
        bounds: next,
      });
    };

    map.on('moveend', onMove);
    map.on('zoomend', onMove);
    onMove();

    const focusOverlay = attachGermanyFocusOverlay(map, { blurPx: 1.2, satellite: false });
    focusOverlayRef.current = focusOverlay;

    const ro = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
      focusOverlay.update();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      focusOverlay.destroy();
      focusOverlayRef.current = null;
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      canvasRendererRef.current = null;
      areaLayerRef.current = null;
      dotsLayerRef.current = null;
      routeLayerRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Toggle Atlas / Satellite
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) map.removeLayer(tileLayerRef.current);
    tileLayerRef.current = L.tileLayer(
      satellite
        ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
        : 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
      {
        attribution: satellite ? 'Tiles &copy; Esri' : '&copy; OpenStreetMap',
        maxZoom: 18,
      }
    ).addTo(map);
    focusOverlayRef.current?.setSatellite(satellite);
  }, [satellite]);

  // Smooth flyTo
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lng], focusTarget.zoom, {
      duration: 0.6,
      easeLinearity: 0.35,
    });
  }, [focusTarget]);

  // Radius click-to-place & Freehand Draw polygon tools
  useEffect(() => {
    const map = mapRef.current;
    const container = containerRef.current;
    const areaGroup = areaLayerRef.current;
    if (!map || !container || !areaGroup) return;

    if (drawTool === 'none') {
      map.dragging.enable();
      container.style.cursor = '';
      return;
    }

    if (drawTool === 'radius') {
      map.dragging.enable();
      container.style.cursor = 'crosshair';

      const onClick = (e: L.LeafletMouseEvent) => {
        const curr = areaSelectionRef.current;
        const radiusKm = curr?.type === 'radius' ? curr.radiusKm : 80;
        callbacksRef.current.onAreaSelectionChange({
          type: 'radius',
          center: [e.latlng.lat, e.latlng.lng],
          radiusKm,
        });
      };

      map.on('click', onClick);
      return () => {
        map.off('click', onClick);
        container.style.cursor = '';
      };
    }

    // Natural Freehand Draw Mode (60/120fps HiDPI quadratic-Bézier pen + Chaikin curve smoothing)
    map.dragging.disable();
    map.touchZoom.disable();
    map.doubleClickZoom.disable();
    container.style.cursor = 'crosshair';
    container.style.touchAction = 'none';
    container.style.userSelect = 'none';

    let drawing = false;
    let activePointerId: number | null = null;
    let screenPts: ScreenPoint[] = [];
    let rafId = 0;
    let canvasCtx: CanvasRenderingContext2D | null = null;
    let canvasW = 0;
    let canvasH = 0;

    const syncCanvasSize = () => {
      const canvas = drawCanvasRef.current;
      if (!canvas) return;
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasW = rect.width;
      canvasH = rect.height;
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        canvasCtx = ctx;
      }
    };

    syncCanvasSize();
    const canvasRo = new ResizeObserver(() => {
      syncCanvasSize();
      if (canvasCtx && screenPts.length > 0) {
        renderLiveFreehandStroke(canvasCtx, screenPts, canvasW, canvasH);
      }
    });
    canvasRo.observe(container);

    const scheduleRender = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (canvasCtx) {
          renderLiveFreehandStroke(canvasCtx, screenPts, canvasW, canvasH);
        }
      });
    };

    const clearCanvas = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (canvasCtx) {
        canvasCtx.clearRect(0, 0, canvasW, canvasH);
      }
    };

    const toScreenPoint = (ev: PointerEvent, rect: DOMRect): ScreenPoint => ({
      x: Math.max(0, Math.min(rect.width, ev.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, ev.clientY - rect.top)),
    });

    const setExistingAreaDimmed = (dimmed: boolean) => {
      areaGroup.eachLayer((layer) => {
        if ('setStyle' in layer && typeof (layer as L.Path).setStyle === 'function') {
          const path = layer as L.Path;
          const isHalo = path.options.color === '#FFFFFF';
          path.setStyle(
            dimmed
              ? { opacity: isHalo ? 0.2 : 0.25, fillOpacity: isHalo ? 0 : 0.03 }
              : { opacity: isHalo ? 0.8 : 0.96, fillOpacity: isHalo ? 0 : 0.1 }
          );
        }
      });
    };

    const onDown = (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if ((ev.target as HTMLElement)?.closest('button, input, select, .leaflet-popup, .leaflet-control')) {
        return;
      }
      ev.preventDefault();
      syncCanvasSize();
      setExistingAreaDimmed(true);
      drawing = true;
      activePointerId = ev.pointerId;
      try {
        container.setPointerCapture(ev.pointerId);
      } catch {
        // ignore if unsupported
      }
      const rect = container.getBoundingClientRect();
      screenPts = [toScreenPoint(ev, rect)];
      scheduleRender();
    };

    const onMove = (ev: PointerEvent) => {
      if (!drawing || (activePointerId !== null && ev.pointerId !== activePointerId)) return;
      ev.preventDefault();
      const rect = container.getBoundingClientRect();
      const samples =
        typeof ev.getCoalescedEvents === 'function' ? ev.getCoalescedEvents() : [ev];
      const list = samples.length > 0 ? samples : [ev];

      let added = false;
      for (const sample of list) {
        const next = toScreenPoint(sample, rect);
        const last = screenPts[screenPts.length - 1];
        if (!last || Math.hypot(next.x - last.x, next.y - last.y) >= 5) {
          screenPts.push(next);
          added = true;
        }
      }
      if (added) scheduleRender();
    };

    const finishStroke = (cancelled: boolean) => {
      if (!drawing) return;
      drawing = false;
      if (activePointerId !== null) {
        try {
          container.releasePointerCapture(activePointerId);
        } catch {
          // ignore
        }
        activePointerId = null;
      }
      clearCanvas();

      if (cancelled || screenPts.length < 4) {
        screenPts = [];
        setExistingAreaDimmed(false);
        return;
      }

      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const p of screenPts) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }

      if (Math.hypot(maxX - minX, maxY - minY) < 24) {
        screenPts = [];
        setExistingAreaDimmed(false);
        return;
      }

      const smoothed = finalizeFreehandLoop(screenPts);
      screenPts = [];
      const latLngs: [number, number][] = smoothed.map((p) => {
        const ll = map.containerPointToLatLng(L.point(p.x, p.y));
        return [ll.lat, ll.lng];
      });

      if (latLngs.length >= 3) {
        callbacksRef.current.onAreaSelectionChange({ type: 'polygon', points: latLngs });
        callbacksRef.current.onDrawToolChange('none');
      }
    };

    const onUp = (ev: PointerEvent) => {
      if (activePointerId !== null && ev.pointerId !== activePointerId) return;
      finishStroke(false);
    };
    const onCancel = () => finishStroke(true);

    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);

    return () => {
      clearCanvas();
      canvasRo.disconnect();
      map.dragging.enable();
      map.touchZoom.enable();
      map.doubleClickZoom.enable();
      container.style.cursor = '';
      container.style.touchAction = '';
      container.style.userSelect = '';
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [drawTool]);

  // Draw active Area Selection (warm editorial terracotta ink + soft halo)
  useEffect(() => {
    const group = areaLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!areaSelection) return;

    if (areaSelection.type === 'radius') {
      L.circle(areaSelection.center, {
        radius: areaSelection.radiusKm * 1000,
        color: '#FFFFFF',
        weight: 5.5,
        opacity: 0.72,
        fill: false,
        interactive: false,
      }).addTo(group);

      L.circle(areaSelection.center, {
        radius: areaSelection.radiusKm * 1000,
        color: '#B85233',
        weight: 2.2,
        dashArray: '6 5',
        fillColor: '#B85233',
        fillOpacity: 0.09,
        interactive: false,
      }).addTo(group);

      const dot = L.divIcon({
        className: '',
        html: `<div style="width:12px;height:12px;border-radius:99px;background:#B85233;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(24,36,30,0.3);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      L.marker(areaSelection.center, { icon: dot, interactive: false, zIndexOffset: 600 }).addTo(
        group
      );
    } else if (areaSelection.points.length >= 3) {
      L.polygon(areaSelection.points, {
        color: '#FFFFFF',
        weight: 6,
        opacity: 0.82,
        fill: false,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: false,
      }).addTo(group);

      L.polygon(areaSelection.points, {
        color: '#B85233',
        weight: 2.6,
        opacity: 0.96,
        fillColor: '#B85233',
        fillOpacity: 0.1,
        lineJoin: 'round',
        lineCap: 'round',
        interactive: false,
      }).addTo(group);
    }
  }, [areaSelection]);

  // Subtle connecting line between saved spots
  useEffect(() => {
    const group = routeLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (savedSpots.length < 2) return;
    const coords = savedSpots.map((s) => [s.lat, s.lng] as [number, number]);
    L.polyline(coords, {
      color: '#18241E',
      weight: 2.5,
      opacity: 0.72,
      dashArray: '6 6',
      interactive: false,
    }).addTo(group);
  }, [savedSpots]);

  const buildPopupHtml = (spot: Spot, isSaved: boolean) => {
    const activeLang = langRef.current;
    const mt = TRANSLATIONS[activeLang].map;
    const catLabel = CATEGORY_TAB_LABELS[activeLang][spot.category];
    const cityLabel = formatCityDisplay(spot.city, activeLang);
    const fallback = STATIC_CATEGORY_THUMB_FALLBACKS[spot.category];
    const photo = getCardThumbUrl(spot) || fallback;
    return `
      <div style="font-family:var(--font-sans);background:#FBF8F1;overflow:hidden;">
        <div style="position:relative;height:138px;background:#E8E2D4;overflow:hidden;">
          <img src="${escapeHtml(photo)}" alt="${escapeHtml(spot.name)}" onerror="this.onerror=null;this.src='${escapeHtml(fallback)}';" style="width:100%;height:100%;object-fit:cover;display:block;" />
          ${
            spot.rating > 0
              ? `<span style="position:absolute;bottom:8px;left:8px;background:rgba(24,36,30,0.80);color:#FBF8F1;font-size:11px;font-weight:600;padding:2px 8px;border-radius:8px;backdrop-filter:blur(6px);">★ ${spot.rating.toFixed(1)}</span>`
              : spot.wikiViews && spot.wikiViews > 0
                ? `<span style="position:absolute;bottom:8px;left:8px;background:rgba(24,36,30,0.68);color:#FBF8F1;font-size:11px;font-weight:500;padding:2px 8px;border-radius:8px;backdrop-filter:blur(6px);">↗ ${escapeHtml(formatAnnualReaders(spot.wikiViews, activeLang))}</span>`
                : ''
          }
        </div>
        <div style="padding:12px 13px 13px;">
          <div style="font-size:13.5px;font-weight:600;color:#18241E;line-height:1.25;">${escapeHtml(spot.name)}</div>
          <div style="font-size:11.5px;color:#6B7065;margin-top:2px;">${escapeHtml(cityLabel)} · ${escapeHtml(catLabel)}</div>
          <div style="display:flex;gap:6px;margin-top:11px;">
            <button data-action="save" style="flex:1;cursor:pointer;border:none;border-radius:99px;padding:6px 10px;font-size:11.5px;font-weight:600;background:${isSaved ? '#B85233' : '#18241E'};color:#FBF8F1;">
              ${isSaved ? mt.popupSaved : mt.popupSave}
            </button>
            <button data-action="bilderbuch" style="cursor:pointer;border:1px solid rgba(24,36,30,0.14);border-radius:99px;padding:6px 11px;font-size:11.5px;font-weight:600;background:#F6F3EC;color:#18241E;">
              ${mt.popupPhotos}
            </button>
            <a href="${escapeHtml(spot.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid rgba(24,36,30,0.14);border-radius:99px;padding:6px 10px;font-size:11.5px;font-weight:600;background:#F6F3EC;color:#5B6359;text-decoration:none;">
              Maps ↗
            </a>
          </div>
        </div>
      </div>
    `;
  };

  // Layer 1: High-speed 60fps Canvas Dots for ALL 10,000 Germany places
  useEffect(() => {
    const group = dotsLayerRef.current;
    const renderer = canvasRendererRef.current;
    if (!group || !renderer) return;
    group.clearLayers();

    const r = viewState.zoom >= 11 ? 6 : viewState.zoom >= 9 ? 4.8 : viewState.zoom >= 7 ? 3.8 : 2.9;

    spots.forEach((spot) => {
      const cat = CATEGORIES[spot.category];
      const circle = L.circleMarker([spot.lat, spot.lng], {
        renderer,
        radius: r,
        color: '#FBF8F1',
        weight: viewState.zoom >= 8 ? 1.2 : 0.8,
        fillColor: cat.color,
        fillOpacity: 0.9,
      });

      circle.bindPopup(() => buildPopupHtml(spot, savedIds.has(spot.id)), {
        maxWidth: 268,
        closeButton: true,
        offset: [0, -4],
      });

      circle.on('popupopen', (e) => {
        const el = e.popup.getElement();
        if (!el) return;
        el.querySelector('[data-action="save"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          callbacksRef.current.onToggleSave(spot.id);
          circle.closePopup();
        });
        el.querySelector('[data-action="bilderbuch"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          circle.closePopup();
          callbacksRef.current.onOpenSpotInBilderbuch(spot.id);
        });
      });

      circle.addTo(group);
    });
  }, [spots, savedIds, viewState.zoom]);

  // Layer 2: Crisp Promoted Pills for Saved Spots, Hovered Spot, and Top Visible Highlights
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const b = viewState.bounds;
    const inView = (s: Pick<Spot, 'lat' | 'lng'>) => {
      if (!b) return true;
      return s.lat <= b.north && s.lat >= b.south && s.lng <= b.east && s.lng >= b.west;
    };

    const budget = viewState.zoom >= 9 ? 90 : viewState.zoom >= 7 ? 55 : 38;
    const promoted = new Map<string, Spot>();

    savedSpots.forEach((s) => promoted.set(s.id, s));

    let added = 0;
    for (const s of spots) {
      if (s.id === hoveredSpotId) {
        promoted.set(s.id, s);
        continue;
      }
      // ONLY promote places with real star ratings into pill labels (never render "• •" blank pills!)
      if (s.rating <= 0) continue;
      if (added >= budget || !inView(s)) continue;
      if (!promoted.has(s.id)) {
        promoted.set(s.id, s);
        added++;
      }
    }

    promoted.forEach((spot) => {
      const cat = CATEGORIES[spot.category];
      const isSaved = savedIds.has(spot.id);
      const isHovered = hoveredSpotId === spot.id;

      let html: string;
      let size: [number, number];

      if (isSaved) {
        html = `<div class="atlas-pin ${isHovered ? 'atlas-pin-hovered' : ''}" style="display:inline-flex;align-items:center;gap:4px;background:#B85233;color:#FBF8F1;border:2px solid #FBF8F1;border-radius:99px;padding:3px 8px;box-shadow:0 4px 12px rgba(24,36,30,0.28);font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;"><span>♥</span>${spot.rating > 0 ? `<span>${spot.rating.toFixed(1)}</span>` : ''}</div>`;
        size = [spot.rating > 0 ? 54 : 30, 24];
      } else if (isHovered) {
        const short = spot.name.length > 20 ? `${spot.name.slice(0, 19)}…` : spot.name;
        html = `<div class="atlas-pin atlas-pin-hovered" style="display:inline-flex;align-items:center;gap:5px;background:#18241E;color:#FBF8F1;border:1.5px solid #FBF8F1;border-radius:99px;padding:3px 10px;box-shadow:0 6px 16px rgba(24,36,30,0.3);font-size:11px;font-weight:600;white-space:nowrap;"><span style="width:6px;height:6px;border-radius:99px;background:#E39B7E;"></span><span>${escapeHtml(short)}</span></div>`;
        size = [152, 24];
      } else {
        html = `<div class="atlas-pin" style="display:inline-flex;align-items:center;gap:4px;background:rgba(251,248,241,0.96);color:#18241E;border:1px solid rgba(24,36,30,0.14);border-radius:99px;padding:2.5px 7.5px;box-shadow:0 2px 8px rgba(24,36,30,0.15);font-size:10.5px;font-weight:600;font-variant-numeric:tabular-nums;"><span style="width:6px;height:6px;border-radius:99px;background:${cat.color};"></span><span>${spot.rating.toFixed(1)}</span></div>`;
        size = [46, 22];
      }

      const marker = L.marker([spot.lat, spot.lng], {
        icon: L.divIcon({
          className: '',
          html,
          iconSize: size,
          iconAnchor: [size[0] / 2, size[1] / 2],
        }),
        zIndexOffset: isHovered ? 900 : isSaved ? 700 : 300,
      });

      marker.bindPopup(() => buildPopupHtml(spot, isSaved), {
        maxWidth: 268,
        closeButton: true,
        offset: [0, -6],
      });

      marker.on('popupopen', (e) => {
        const el = e.popup.getElement();
        if (!el) return;
        el.querySelector('[data-action="save"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          callbacksRef.current.onToggleSave(spot.id);
          marker.closePopup();
        });
        el.querySelector('[data-action="bilderbuch"]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          marker.closePopup();
          callbacksRef.current.onOpenSpotInBilderbuch(spot.id);
        });
      });

      marker.addTo(group);
    });
  }, [spots, savedSpots, savedIds, hoveredSpotId, viewState]);

  const handleToggleRadius = () => {
    if (drawTool === 'radius') {
      onDrawToolChange('none');
      return;
    }
    onDrawToolChange('radius');
    if (areaSelection?.type !== 'radius') {
      const map = mapRef.current;
      const c = map ? map.getCenter() : { lat: 50.1109, lng: 8.6821 };
      onAreaSelectionChange({ type: 'radius', center: [c.lat, c.lng], radiusKm: 80 });
    }
  };

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${satellite ? '' : 'map-warm-atlas'}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Live 60/120fps Freehand Ink Canvas + Warm Frame ONLY while actively in Draw Mode */}
      {drawTool === 'draw' && (
        <>
          <canvas
            ref={drawCanvasRef}
            className="pointer-events-none absolute inset-0 z-[445] h-full w-full"
          />
          <div className="pointer-events-none absolute inset-0 z-[440] ring-2 ring-inset ring-[#B85233]/35" />
        </>
      )}

      {/* Warm Editorial Floating Vellum Controls (iPhone safe spacing & thumb targets) */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex items-center justify-between gap-2 sm:top-4 sm:right-4 sm:left-4">
        <div className="pointer-events-auto flex items-center gap-0.5 rounded-full bg-[#FBF8F1]/95 p-1 shadow-[0_4px_18px_rgba(24,36,30,0.12)] ring-1 ring-[#18241E]/10 backdrop-blur-md">
          <button
            type="button"
            onClick={handleToggleRadius}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition sm:h-auto sm:px-3.5 sm:py-1.5 ${
              drawTool === 'radius'
                ? 'bg-[#18241E] text-[#F6F3EC]'
                : areaSelection?.type === 'radius'
                  ? 'bg-[#EAE4D7] text-[#18241E] hover:bg-[#DFD7C6]'
                  : 'text-[#5B6359] hover:text-[#18241E]'
            }`}
          >
            {drawTool === 'radius' ? (
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#E39B7E]" />
            ) : (
              <CircleDot className="h-3.5 w-3.5" />
            )}
            <span>{t.radius}</span>
          </button>

          <button
            type="button"
            onClick={() => onDrawToolChange(drawTool === 'draw' ? 'none' : 'draw')}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition sm:h-auto sm:px-3.5 sm:py-1.5 ${
              drawTool === 'draw'
                ? 'bg-[#18241E] text-[#F6F3EC]'
                : areaSelection?.type === 'polygon'
                  ? 'bg-[#EAE4D7] text-[#18241E] hover:bg-[#DFD7C6]'
                  : 'text-[#5B6359] hover:text-[#18241E]'
            }`}
          >
            {drawTool === 'draw' ? (
              <>
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#E39B7E]" />
                <span>{t.drawingActive}</span>
              </>
            ) : areaSelection?.type === 'polygon' ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t.redraw}</span>
              </>
            ) : (
              <>
                <Pencil className="h-3.5 w-3.5" />
                <span>{t.draw}</span>
              </>
            )}
          </button>

          {areaSelection && drawTool !== 'draw' && (
            <button
              type="button"
              onClick={() => {
                onAreaSelectionChange(null);
                onDrawToolChange('none');
              }}
              aria-label={t.clearArea}
              title={t.clearArea}
              className="ml-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6B7065] transition hover:bg-[#EAE4D7] hover:text-[#18241E] sm:h-7 sm:w-7"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setSatellite((s) => !s)}
          className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-full bg-[#FBF8F1]/95 px-3.5 text-xs font-medium text-[#18241E] shadow-[0_4px_18px_rgba(24,36,30,0.12)] ring-1 ring-[#18241E]/10 backdrop-blur-md transition hover:bg-[#FBF8F1] sm:h-auto sm:px-4 sm:py-2"
        >
          <Layers className="h-3.5 w-3.5 text-[#6B7065]" />
          <span>{satellite ? t.mapView : t.satelliteView}</span>
        </button>
      </div>

      {/* Draw Prompt (iPhone home-indicator safe area) */}
      {drawTool === 'draw' && (
        <div className="bottom-safe-map pointer-events-none absolute right-3 left-3 z-[460] flex justify-center sm:bottom-6">
          <div className="pointer-events-auto flex items-center gap-3 rounded-full bg-[#18241E] px-4 py-2.5 text-xs font-medium text-[#F6F3EC] shadow-xl">
            <span>{t.drawPrompt}</span>
            <button
              type="button"
              onClick={() => onDrawToolChange('none')}
              className="shrink-0 rounded-full bg-[#FBF8F1]/16 px-3 py-1 text-[11px] hover:bg-[#FBF8F1]/26"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Active Area Bar -> Direct Launch into Bilderbuch (iPhone safe-area + thumb friendly) */}
      {drawTool !== 'draw' && areaSelection && (
        <div className="bottom-safe-map pointer-events-none absolute right-3 left-3 z-[460] flex justify-center sm:right-14 sm:bottom-6 sm:left-3.5">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#18241E]/10 bg-[#FBF8F1]/96 px-3 py-2 text-xs shadow-[0_12px_32px_rgba(24,36,30,0.18)] backdrop-blur-md sm:rounded-full sm:px-4">
            {areaSelection.type === 'radius' ? (
              <>
                <button
                  type="button"
                  onClick={onUseGpsForRadius}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-[#EAE4D7] px-2.5 text-[11.5px] font-medium text-[#18241E] hover:bg-[#DFD7C6] sm:h-auto sm:px-2.5 sm:py-1"
                >
                  <LocateFixed className="h-3 w-3 text-[#B85233]" />
                  <span>{t.myGps}</span>
                </button>
                <select
                  aria-label={t.startCityPlaceholder}
                  value={startCity?.id || ''}
                  onChange={(e) => {
                    const picked = GERMAN_CITIES.find((c) => c.id === e.target.value) || null;
                    onSelectStartCity(picked);
                  }}
                  className="h-8 max-w-[106px] cursor-pointer rounded-full bg-[#EAE4D7] px-2.5 text-[11.5px] font-medium text-[#18241E] outline-none hover:bg-[#DFD7C6] sm:h-auto sm:py-1"
                >
                  <option value="">{t.startCityPlaceholder}</option>
                  {GERMAN_CITIES.map((city) => (
                    <option key={city.id} value={city.id}>
                      {city.name}
                    </option>
                  ))}
                </select>
                <div className="inline-flex items-center gap-0.5 rounded-full bg-[#EAE4D7] p-0.5">
                  {[
                    { km: 35, label: t.drive30m },
                    { km: 75, label: t.drive1h },
                    { km: 150, label: t.drive2h },
                  ].map((preset) => {
                    const active = Math.abs(areaSelection.radiusKm - preset.km) <= 4;
                    return (
                      <button
                        key={preset.km}
                        type="button"
                        onClick={() =>
                          onAreaSelectionChange({
                            ...areaSelection,
                            radiusKm: preset.km,
                          })
                        }
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition ${
                          active
                            ? 'bg-[#18241E] text-[#F6F3EC]'
                            : 'text-[#5B6359] hover:text-[#18241E]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
                <span className="text-xs font-semibold text-[#18241E] tabular-nums">
                  {areaSelection.radiusKm} km
                </span>
                <input
                  type="range"
                  aria-label={t.radiusAria}
                  min={15}
                  max={300}
                  step={5}
                  value={areaSelection.radiusKm}
                  onChange={(e) =>
                    onAreaSelectionChange({
                      ...areaSelection,
                      radiusKm: Number(e.target.value),
                    })
                  }
                  className="hidden w-20 accent-[#B85233] sm:block sm:w-24"
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => onDrawToolChange('draw')}
                className="inline-flex h-8 items-center rounded-full bg-[#EAE4D7] px-3 text-[11.5px] font-medium text-[#18241E] hover:bg-[#DFD7C6] sm:h-auto sm:py-1"
              >
                {t.redraw}
              </button>
            )}

            <span className="text-xs text-[#6B7065] tabular-nums">
              {t.placesCount(formatNumber(spots.length, lang))}
            </span>

            {spots.length > 0 && (
              <button
                type="button"
                onClick={onOpenBilderbuch}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[#B85233] px-3.5 text-xs font-medium text-white shadow-xs transition hover:bg-[#9F4428] sm:h-auto sm:py-1.5"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>{t.bilderbuchCount(formatNumber(spots.length, lang))}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onAreaSelectionChange(null);
                onDrawToolChange('none');
              }}
              aria-label={t.clearArea}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#6B7065] hover:bg-[#EAE4D7] hover:text-[#18241E] sm:h-auto sm:w-auto sm:p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
