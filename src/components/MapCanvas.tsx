import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  BookOpen,
  CircleDot,
  Layers,
  LocateFixed,
  Pencil,
  X,
} from 'lucide-react';
import type {
  AreaSelection,
  MapDrawTool,
  RankedSpot,
  Spot,
} from '../types';
import { CATEGORIES } from '../data/presets';
import { getCardThumbUrl, STATIC_CATEGORY_THUMB_FALLBACKS } from '../utils/photos';

interface MapCanvasProps {
  spots: RankedSpot[];
  savedSpots: Spot[];
  savedIds: Set<string>;
  hoveredSpotId: string | null;
  focusTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  drawTool: MapDrawTool;
  areaSelection: AreaSelection | null;
  onToggleSave: (spotId: string) => void;
  onOpenSpotInBilderbuch: (spotId: string) => void;
  onDrawToolChange: (tool: MapDrawTool) => void;
  onAreaSelectionChange: (area: AreaSelection | null) => void;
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
  spots,
  savedSpots,
  savedIds,
  hoveredSpotId,
  focusTarget,
  drawTool,
  areaSelection,
  onToggleSave,
  onOpenSpotInBilderbuch,
  onDrawToolChange,
  onAreaSelectionChange,
  onUseGpsForRadius,
  onOpenBilderbuch,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const areaLayerRef = useRef<L.LayerGroup | null>(null);
  const dotsLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const canvasRendererRef = useRef<L.Canvas | null>(null);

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

  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;

  // Boot Leaflet once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [51.1657, 10.4515],
      zoom: 6,
      minZoom: 5,
      maxZoom: 18,
      zoomControl: false,
      preferCanvas: true,
    });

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

    const ro = new ResizeObserver(() => map.invalidateSize({ animate: false }));
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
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

    // Freehand Draw Mode
    map.dragging.disable();
    container.style.cursor = 'crosshair';

    let drawing = false;
    let pts: [number, number][] = [];
    let draftPoly: L.Polygon | null = null;
    let draftLine: L.Polyline | null = null;

    const toLatLng = (ev: PointerEvent): [number, number] => {
      const rect = container.getBoundingClientRect();
      const ll = map.containerPointToLatLng(L.point(ev.clientX - rect.left, ev.clientY - rect.top));
      return [ll.lat, ll.lng];
    };

    const clearDraft = () => {
      if (draftPoly) {
        areaGroup.removeLayer(draftPoly);
        draftPoly = null;
      }
      if (draftLine) {
        areaGroup.removeLayer(draftLine);
        draftLine = null;
      }
    };

    const onDown = (ev: PointerEvent) => {
      if ((ev.target as HTMLElement)?.closest('button, input, .leaflet-popup, .leaflet-control')) {
        return;
      }
      ev.preventDefault();
      drawing = true;
      pts = [toLatLng(ev)];
      clearDraft();
      draftLine = L.polyline(pts, { color: '#171715', weight: 2.5, dashArray: '5 5' }).addTo(
        areaGroup
      );
      draftPoly = L.polygon(pts, {
        color: '#1C3D32',
        weight: 1.5,
        fillColor: '#1C3D32',
        fillOpacity: 0.14,
      }).addTo(areaGroup);
    };

    const onMove = (ev: PointerEvent) => {
      if (!drawing) return;
      ev.preventDefault();
      const next = toLatLng(ev);
      const last = pts[pts.length - 1];
      if (Math.hypot(next[0] - last[0], next[1] - last[1]) < 0.012) return;
      pts.push(next);
      draftLine?.setLatLngs(pts);
      draftPoly?.setLatLngs(pts);
    };

    const onUp = () => {
      if (!drawing) return;
      drawing = false;
      clearDraft();
      if (pts.length >= 3) {
        callbacksRef.current.onAreaSelectionChange({ type: 'polygon', points: pts });
        callbacksRef.current.onDrawToolChange('none');
      }
    };

    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    return () => {
      clearDraft();
      map.dragging.enable();
      container.style.cursor = '';
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [drawTool]);

  // Draw active Area Selection
  useEffect(() => {
    const group = areaLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!areaSelection) return;

    if (areaSelection.type === 'radius') {
      L.circle(areaSelection.center, {
        radius: areaSelection.radiusKm * 1000,
        color: '#1C3D32',
        weight: 2,
        dashArray: '6 5',
        fillColor: '#1C3D32',
        fillOpacity: 0.1,
        interactive: false,
      }).addTo(group);

      const dot = L.divIcon({
        className: '',
        html: `<div style="width:12px;height:12px;border-radius:99px;background:#1C3D32;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);"></div>`,
        iconSize: [12, 12],
        iconAnchor: [6, 6],
      });
      L.marker(areaSelection.center, { icon: dot, interactive: false, zIndexOffset: 600 }).addTo(
        group
      );
    } else if (areaSelection.points.length >= 3) {
      L.polygon(areaSelection.points, {
        color: '#1C3D32',
        weight: 2,
        fillColor: '#1C3D32',
        fillOpacity: 0.12,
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
      color: '#171715',
      weight: 2.5,
      opacity: 0.75,
      dashArray: '6 6',
      interactive: false,
    }).addTo(group);
  }, [savedSpots]);

  const buildPopupHtml = (spot: Spot, isSaved: boolean) => {
    const fallback = STATIC_CATEGORY_THUMB_FALLBACKS[spot.category];
    const photo = getCardThumbUrl(spot) || fallback;
    const cat = CATEGORIES[spot.category];
    return `
      <div style="font-family:var(--font-sans);background:#FFFFFF;overflow:hidden;">
        <div style="position:relative;height:132px;background:#EAE6DD;overflow:hidden;">
          <img src="${escapeHtml(photo)}" alt="${escapeHtml(spot.name)}" onerror="this.onerror=null;this.src='${escapeHtml(fallback)}';" style="width:100%;height:100%;object-fit:cover;display:block;" />
          ${
            spot.rating > 0
              ? `<span style="position:absolute;bottom:8px;left:8px;background:rgba(23,23,21,0.82);color:#fff;font-family:var(--font-mono);font-size:10.5px;font-weight:600;padding:2px 7px;border-radius:6px;">★ ${spot.rating.toFixed(1)}</span>`
              : ''
          }
        </div>
        <div style="padding:11px 12px 12px;">
          <div style="font-size:13.5px;font-weight:700;color:#171715;line-height:1.25;">${escapeHtml(spot.name)}</div>
          <div style="font-size:11px;color:#78716C;margin-top:2px;">${escapeHtml(spot.city)} · ${escapeHtml(cat.shortLabel)}</div>
          <div style="display:flex;gap:6px;margin-top:10px;">
            <button data-action="save" style="flex:1;cursor:pointer;border:none;border-radius:7px;padding:6px 9px;font-size:11px;font-weight:600;background:${isSaved ? '#1C3D32' : '#171715'};color:#fff;">
              ${isSaved ? '♥ Saved' : '♡ Save'}
            </button>
            <button data-action="bilderbuch" style="cursor:pointer;border:1px solid #DDD8CE;border-radius:7px;padding:6px 9px;font-size:11px;font-weight:600;background:#fff;color:#171715;">
              Photos
            </button>
            <a href="${escapeHtml(spot.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;border:1px solid #DDD8CE;border-radius:7px;padding:6px 8px;font-size:11px;font-weight:600;background:#FAF9F6;color:#44403C;text-decoration:none;">
              Maps ↗
            </a>
          </div>
        </div>
      </div>
    `;
  };

  // Layer 1: High-speed 60fps Canvas Dots for ALL 6,000+ Germany places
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
        color: '#FFFFFF',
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
        html = `<div class="atlas-pin ${isHovered ? 'atlas-pin-hovered' : ''}" style="display:inline-flex;align-items:center;gap:4px;background:#171715;color:#fff;border:2px solid #fff;border-radius:99px;padding:3px 8px;box-shadow:0 4px 12px rgba(0,0,0,0.28);font-family:var(--font-mono);font-size:10.5px;font-weight:600;"><span>♥</span>${spot.rating > 0 ? `<span>${spot.rating.toFixed(1)}</span>` : ''}</div>`;
        size = [spot.rating > 0 ? 54 : 30, 24];
      } else if (isHovered) {
        const short = spot.name.length > 20 ? `${spot.name.slice(0, 19)}…` : spot.name;
        html = `<div class="atlas-pin atlas-pin-hovered" style="display:inline-flex;align-items:center;gap:5px;background:#171715;color:#fff;border:1.5px solid #fff;border-radius:99px;padding:3px 9px;box-shadow:0 6px 14px rgba(0,0,0,0.3);font-size:10.5px;font-weight:600;white-space:nowrap;"><span style="width:6px;height:6px;border-radius:99px;background:#fff;"></span><span>${escapeHtml(short)}</span></div>`;
        size = [148, 24];
      } else {
        html = `<div class="atlas-pin" style="display:inline-flex;align-items:center;gap:4px;background:#fff;color:#171715;border:1.25px solid rgba(23,23,21,0.18);border-radius:99px;padding:2.5px 7px;box-shadow:0 2px 7px rgba(0,0,0,0.14);font-family:var(--font-mono);font-size:10px;font-weight:600;"><span style="width:6px;height:6px;border-radius:99px;background:${cat.color};"></span><span>${spot.rating.toFixed(1)}</span></div>`;
        size = [46, 21];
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
    <div className="relative h-full w-full overflow-hidden">
      <div ref={containerRef} className="h-full w-full" />

      {/* Minimal Top Map Bar: ONLY Radius, Draw Area, and Satellite Toggle */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-1.5">
          <div className="flex items-center rounded-lg border border-[#DDD8CE] bg-white/95 p-0.5 shadow-sm backdrop-blur-xs">
            <button
              type="button"
              onClick={handleToggleRadius}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                drawTool === 'radius' || areaSelection?.type === 'radius'
                  ? 'bg-[#171715] text-white'
                  : 'text-[#44403C] hover:text-[#171715]'
              }`}
            >
              <CircleDot className="h-3.5 w-3.5" />
              <span>Radius</span>
            </button>

            <button
              type="button"
              onClick={() => onDrawToolChange(drawTool === 'draw' ? 'none' : 'draw')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                drawTool === 'draw' || areaSelection?.type === 'polygon'
                  ? 'bg-[#171715] text-white'
                  : 'text-[#44403C] hover:text-[#171715]'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Draw area</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSatellite((s) => !s)}
          className="pointer-events-auto inline-flex items-center gap-1.5 rounded-lg border border-[#DDD8CE] bg-white/95 px-2.5 py-1.5 text-xs font-medium text-[#171715] shadow-sm backdrop-blur-xs transition hover:border-[#171715]"
        >
          <Layers className="h-3.5 w-3.5 text-[#6B6860]" />
          <span>{satellite ? 'Atlas' : 'Satellite'}</span>
        </button>
      </div>

      {/* Draw Prompt */}
      {drawTool === 'draw' && (
        <div className="pointer-events-none absolute bottom-5 left-1/2 z-[460] -translate-x-1/2">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[#171715] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
            <span>Drag on the map to draw an area</span>
            <button
              type="button"
              onClick={() => onDrawToolChange('none')}
              className="rounded bg-white/15 px-2 py-0.5 text-[11px] hover:bg-white/25"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Active Area Bar -> Direct Launch into Bilderbuch */}
      {drawTool !== 'draw' && areaSelection && (
        <div className="pointer-events-none absolute right-14 bottom-5 left-3 z-[460] flex justify-center">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2.5 rounded-xl border border-[#DDD8CE] bg-white/97 px-3.5 py-2 text-xs shadow-xl backdrop-blur-sm">
            {areaSelection.type === 'radius' ? (
              <>
                <button
                  type="button"
                  onClick={onUseGpsForRadius}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E5E1D8] bg-[#FAF9F6] px-2 py-1 text-[11px] font-medium text-[#171715] hover:border-[#171715]"
                >
                  <LocateFixed className="h-3 w-3 text-[#1C3D32]" />
                  <span>My GPS</span>
                </button>
                <span className="font-mono-num text-[11px] font-semibold text-[#171715]">
                  {areaSelection.radiusKm} km
                </span>
                <input
                  type="range"
                  aria-label="Radius in km"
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
                  className="w-24 accent-[#1C3D32] sm:w-28"
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => onDrawToolChange('draw')}
                className="rounded-md border border-[#E5E1D8] bg-[#FAF9F6] px-2 py-1 text-[11px] font-medium text-[#171715] hover:border-[#171715]"
              >
                Redraw
              </button>
            )}

            <span className="font-mono-num text-[11px] text-[#6B6860]">{spots.length} places</span>

            {spots.length > 0 && (
              <button
                type="button"
                onClick={onOpenBilderbuch}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#171715] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1C3D32]"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Bilderbuch ({spots.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onAreaSelectionChange(null);
                onDrawToolChange('none');
              }}
              aria-label="Clear area"
              className="rounded-md p-1 text-[#78716C] hover:bg-[#F6F4EF] hover:text-[#171715]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
