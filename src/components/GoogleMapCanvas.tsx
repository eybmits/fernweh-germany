import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  BookOpen,
  CircleDot,
  ExternalLink,
  Heart,
  Layers,
  Loader2,
  LocateFixed,
  Pencil,
  RotateCcw,
  Search,
  Star,
  X,
} from 'lucide-react';
import type { AreaSelection, MapBounds, MapDrawTool, RankedSpot, Spot } from '../types';
import { CATEGORIES } from '../data/presets';
import { GERMANY_BORDER_RINGS } from '../data/germanyBorder';
import {
  CATEGORY_TAB_LABELS,
  formatCityDisplay,
  formatNumber,
  TRANSLATIONS,
  type Lang,
} from '../i18n';
import { formatReviewCount } from '../utils/ranking';
import {
  GOOGLE_MAPS_ATTRIBUTION_IDS,
  GOOGLE_MAPS_MAP_ID,
} from '../utils/googleMapsConfig';
import { STATIC_CATEGORY_THUMB_FALLBACKS } from '../utils/photos';

interface GoogleMapCanvasProps {
  lang: Lang;
  spots: RankedSpot[];
  savedSpots: Spot[];
  savedIds: Set<string>;
  hoveredSpotId: string | null;
  focusTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  drawTool: MapDrawTool;
  areaSelection: AreaSelection | null;
  isSearching: boolean;
  areaDirty: boolean;
  onSearchViewport: (bounds: MapBounds) => void;
  onViewportMoved: (bounds: MapBounds) => void;
  onToggleSave: (spotId: string) => void;
  onOpenSpotInBilderbuch: (spotId: string) => void;
  onDrawToolChange: (tool: MapDrawTool) => void;
  onAreaSelectionChange: (area: AreaSelection | null) => void;
  onUseGpsForRadius: () => void;
  onOpenBilderbuch: () => void;
}

const GERMANY_DEFAULT_BOUNDS = {
  north: 54.92,
  south: 47.32,
  east: 14.95,
  west: 6.0,
  padding: 20,
};

const WORLD_OUTER_RING: google.maps.LatLngLiteral[] = [
  { lat: 85, lng: -179.9 },
  { lat: 85, lng: 0 },
  { lat: 85, lng: 179.9 },
  { lat: -85, lng: 179.9 },
  { lat: -85, lng: 0 },
  { lat: -85, lng: -179.9 },
];

// Signed shoelace area in (lng, lat) to ensure consistent opposite winding for polygon holes
function ringSignedArea(ring: ReadonlyArray<readonly [number, number]>): number {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [lat1, lng1] = ring[i];
    const [lat2, lng2] = ring[(i + 1) % ring.length];
    area += lng1 * lat2 - lng2 * lat1;
  }
  return area / 2;
}

const GERMANY_HOLE_PATHS: google.maps.LatLngLiteral[][] = GERMANY_BORDER_RINGS.map((ring) => {
  // WORLD_OUTER_RING is clockwise (negative area); holes must be counter-clockwise (positive area)
  const ordered = ringSignedArea(ring) < 0 ? [...ring].reverse() : ring;
  return ordered.map(([lat, lng]) => ({ lat, lng }));
});

const GERMANY_OUTLINE_PATHS: google.maps.LatLngLiteral[][] = GERMANY_BORDER_RINGS.map((ring) =>
  ring.map(([lat, lng]) => ({ lat, lng }))
);

function mapBoundsToLiteral(b: google.maps.LatLngBounds | null | undefined): MapBounds | null {
  if (!b) return null;
  const ne = b.getNorthEast();
  const sw = b.getSouthWest();
  return {
    north: ne.lat(),
    south: sw.lat(),
    east: ne.lng(),
    west: sw.lng(),
  };
}

/**
 * Imperative overlays inside GoogleMap:
 * - Germany focus veil (native inverse Polygon + OverlayView optical backdrop blur)
 * - Radius circle & drawn polygon overlays (stored in useRef, never useState)
 * - Saved roadtrip route dashed polyline
 * - Projection bridge for smooth freehand polygon drawing
 */
function GoogleMapImperativeLayers({
  satellite,
  areaSelection,
  savedSpots,
  focusTarget,
  drawTool,
  onAreaSelectionChange,
  onViewportMoved,
  projectionRef,
  draftOverlayRef,
}: {
  satellite: boolean;
  areaSelection: AreaSelection | null;
  savedSpots: Spot[];
  focusTarget: { lat: number; lng: number; zoom: number; nonce: number } | null;
  drawTool: MapDrawTool;
  onAreaSelectionChange: (area: AreaSelection | null) => void;
  onViewportMoved: (bounds: MapBounds) => void;
  projectionRef: React.MutableRefObject<google.maps.MapCanvasProjection | null>;
  draftOverlayRef: React.MutableRefObject<{
    line: google.maps.Polyline | null;
    poly: google.maps.Polygon | null;
  }>;
}) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');

  const maskPolyRef = useRef<google.maps.Polygon | null>(null);
  const borderPolysRef = useRef<google.maps.Polygon[]>([]);
  const radiusCircleRef = useRef<google.maps.Circle | null>(null);
  const areaPolygonRef = useRef<google.maps.Polygon | null>(null);
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const overlayViewRef = useRef<google.maps.OverlayView | null>(null);
  const blurVeilRef = useRef<HTMLDivElement | null>(null);

  const areaSelectionRef = useRef(areaSelection);
  areaSelectionRef.current = areaSelection;
  const onAreaSelectionChangeRef = useRef(onAreaSelectionChange);
  onAreaSelectionChangeRef.current = onAreaSelectionChange;
  const onViewportMovedRef = useRef(onViewportMoved);
  onViewportMovedRef.current = onViewportMoved;
  const satelliteRef = useRef(satellite);
  satelliteRef.current = satellite;
  const userInteractedRef = useRef(false);

  // 1. Germany Focus Mask (inverse frosted Polygon + hairline border + OverlayView backdrop blur & projection helper)
  useEffect(() => {
    if (!map || !mapsLib) return;
    const mapInstance = map;

    const maskPoly = new mapsLib.Polygon({
      paths: [WORLD_OUTER_RING, ...GERMANY_HOLE_PATHS],
      fillColor: satelliteRef.current ? '#0B0D12' : '#F4F6FA',
      fillOpacity: satelliteRef.current ? 0.36 : 0.48,
      strokeOpacity: 0,
      clickable: false,
      zIndex: 1,
      map: mapInstance,
    });
    maskPolyRef.current = maskPoly;

    const borders = GERMANY_OUTLINE_PATHS.map(
      (path) =>
        new mapsLib.Polygon({
          paths: path,
          fillOpacity: 0,
          strokeColor: satelliteRef.current ? '#FFFFFF' : '#111318',
          strokeOpacity: satelliteRef.current ? 0.45 : 0.24,
          strokeWeight: 1.25,
          clickable: false,
          zIndex: 2,
          map: mapInstance,
        })
    );
    borderPolysRef.current = borders;

    class GermanyProjectionAndBlurOverlay extends google.maps.OverlayView {
      veilEl: HTMLDivElement | null = null;

      onAdd() {
        const panes = this.getPanes();
        if (!panes) return;
        const el = document.createElement('div');
        el.style.position = 'absolute';
        el.style.top = '0';
        el.style.left = '0';
        el.style.pointerEvents = 'none';
        el.style.backdropFilter = 'blur(3px) saturate(0.72)';
        (el.style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter =
          'blur(3px) saturate(0.72)';
        panes.overlayLayer.appendChild(el);
        this.veilEl = el;
        blurVeilRef.current = el;
      }

      draw() {
        const proj = this.getProjection();
        projectionRef.current = proj || null;
        const el = this.veilEl;
        if (!proj || !el) return;

        const mapDiv = mapInstance.getDiv();
        const width = mapDiv.clientWidth;
        const height = mapDiv.clientHeight;
        if (width <= 0 || height <= 0) return;

        const PAD = 180;
        const topLeftLatLng = proj.fromContainerPixelToLatLng(new google.maps.Point(-PAD, -PAD));
        if (!topLeftLatLng) return;
        const topLeftDiv = proj.fromLatLngToDivPixel(topLeftLatLng);
        if (!topLeftDiv) return;

        const w = width + PAD * 2;
        const h = height + PAD * 2;
        el.style.width = `${w}px`;
        el.style.height = `${h}px`;
        el.style.left = `${Math.round(topLeftDiv.x)}px`;
        el.style.top = `${Math.round(topLeftDiv.y)}px`;

        const parts: string[] = [`M 0 0 H ${w} V ${h} H 0 Z`];
        for (let r = 0; r < GERMANY_BORDER_RINGS.length; r++) {
          const ring = GERMANY_BORDER_RINGS[r];
          if (ring.length < 3) continue;
          let seg = '';
          for (let i = 0; i < ring.length; i++) {
            const pt = proj.fromLatLngToContainerPixel(
              new google.maps.LatLng(ring[i][0], ring[i][1])
            );
            if (!pt) continue;
            const x = Math.round(pt.x + PAD);
            const y = Math.round(pt.y + PAD);
            seg += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
          }
          if (seg) parts.push(`${seg} Z`);
        }

        const clipVal = `path(evenodd, "${parts.join(' ')}")`;
        el.style.clipPath = clipVal;
        (el.style as CSSStyleDeclaration & { webkitClipPath?: string }).webkitClipPath = clipVal;
      }

      onRemove() {
        projectionRef.current = null;
        if (this.veilEl && this.veilEl.parentNode) {
          this.veilEl.parentNode.removeChild(this.veilEl);
        }
        this.veilEl = null;
        blurVeilRef.current = null;
      }
    }

    const overlay = new GermanyProjectionAndBlurOverlay();
    overlay.setMap(map);
    overlayViewRef.current = overlay;

    const dragListener = map.addListener('dragstart', () => {
      userInteractedRef.current = true;
    });
    const zoomListener = map.addListener('zoom_changed', () => {
      userInteractedRef.current = true;
    });
    const boundsListener = map.addListener('bounds_changed', () => {
      overlay.draw();
    });
    const idleListener = map.addListener('idle', () => {
      overlay.draw();
      if (userInteractedRef.current) {
        const b = mapBoundsToLiteral(map.getBounds());
        if (b) onViewportMovedRef.current(b);
      }
    });

    return () => {
      dragListener.remove();
      zoomListener.remove();
      boundsListener.remove();
      idleListener.remove();
      overlay.setMap(null);
      overlayViewRef.current = null;
      maskPoly.setMap(null);
      maskPolyRef.current = null;
      borders.forEach((b) => b.setMap(null));
      borderPolysRef.current = [];
    };
  }, [map, mapsLib, projectionRef]);

  // 2. Sync Map / Satellite theme on Germany focus mask
  useEffect(() => {
    maskPolyRef.current?.setOptions({
      fillColor: satellite ? '#0B0D12' : '#F4F6FA',
      fillOpacity: satellite ? 0.36 : 0.48,
    });
    borderPolysRef.current.forEach((b) =>
      b.setOptions({
        strokeColor: satellite ? '#FFFFFF' : '#111318',
        strokeOpacity: satellite ? 0.45 : 0.24,
      })
    );
  }, [satellite]);

  // 3. Smooth fly/pan to focus target
  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo({ lat: focusTarget.lat, lng: focusTarget.lng });
    map.setZoom(focusTarget.zoom);
  }, [map, focusTarget]);

  // 4. Radius click-to-reposition listener
  useEffect(() => {
    if (!map) return;
    if (drawTool !== 'radius') {
      map.setOptions({ draggableCursor: null });
      return;
    }

    map.setOptions({ draggableCursor: 'crosshair' });
    const clickListener = map.addListener('click', (e: google.maps.MapMouseEvent) => {
      if (!e.latLng) return;
      const curr = areaSelectionRef.current;
      const radiusKm = curr?.type === 'radius' ? curr.radiusKm : 45;
      onAreaSelectionChangeRef.current({
        type: 'radius',
        center: [e.latLng.lat(), e.latLng.lng()],
        radiusKm,
      });
    });

    return () => {
      clickListener.remove();
      map.setOptions({ draggableCursor: null });
    };
  }, [map, drawTool]);

  // 5. Render active Radius Circle or Drawn Polygon imperatively via useRef
  useEffect(() => {
    if (!map || !mapsLib) return;

    if (radiusCircleRef.current) {
      radiusCircleRef.current.setMap(null);
      radiusCircleRef.current = null;
    }
    if (areaPolygonRef.current) {
      areaPolygonRef.current.setMap(null);
      areaPolygonRef.current = null;
    }

    if (!areaSelection) return;

    if (areaSelection.type === 'radius') {
      radiusCircleRef.current = new mapsLib.Circle({
        center: { lat: areaSelection.center[0], lng: areaSelection.center[1] },
        radius: areaSelection.radiusKm * 1000,
        strokeColor: '#111318',
        strokeOpacity: 0.85,
        strokeWeight: 2,
        fillColor: '#111318',
        fillOpacity: 0.08,
        clickable: false,
        zIndex: 10,
        map,
      });
    } else if (areaSelection.points.length >= 3) {
      areaPolygonRef.current = new mapsLib.Polygon({
        paths: areaSelection.points.map(([lat, lng]) => ({ lat, lng })),
        strokeColor: '#111318',
        strokeOpacity: 0.9,
        strokeWeight: 2,
        fillColor: '#111318',
        fillOpacity: 0.09,
        clickable: false,
        zIndex: 10,
        map,
      });
    }

    return () => {
      if (radiusCircleRef.current) {
        radiusCircleRef.current.setMap(null);
        radiusCircleRef.current = null;
      }
      if (areaPolygonRef.current) {
        areaPolygonRef.current.setMap(null);
        areaPolygonRef.current = null;
      }
    };
  }, [map, mapsLib, areaSelection]);

  // 6. Subtle dashed connecting line between saved stops
  useEffect(() => {
    if (!map || !mapsLib) return;
    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }
    if (savedSpots.length < 2) return;

    routePolylineRef.current = new mapsLib.Polyline({
      path: savedSpots.map((s) => ({ lat: s.lat, lng: s.lng })),
      strokeOpacity: 0,
      icons: [
        {
          icon: {
            path: 'M 0,-1 0,1',
            strokeOpacity: 0.72,
            strokeColor: '#111318',
            scale: 2.5,
          },
          offset: '0',
          repeat: '12px',
        },
      ],
      clickable: false,
      zIndex: 12,
      map,
    });

    return () => {
      if (routePolylineRef.current) {
        routePolylineRef.current.setMap(null);
        routePolylineRef.current = null;
      }
    };
  }, [map, mapsLib, savedSpots]);

  // Clean up any stray freehand draft overlays on unmount
  useEffect(() => {
    return () => {
      draftOverlayRef.current.line?.setMap(null);
      draftOverlayRef.current.poly?.setMap(null);
      draftOverlayRef.current = { line: null, poly: null };
    };
  }, [draftOverlayRef]);

  return null;
}

export function GoogleMapCanvas({
  lang,
  spots,
  savedSpots,
  savedIds,
  hoveredSpotId,
  focusTarget,
  drawTool,
  areaSelection,
  isSearching,
  areaDirty,
  onSearchViewport,
  onViewportMoved,
  onToggleSave,
  onOpenSpotInBilderbuch,
  onDrawToolChange,
  onAreaSelectionChange,
  onUseGpsForRadius,
  onOpenBilderbuch,
}: GoogleMapCanvasProps) {
  const map = useMap();
  const mapsLib = useMapsLibrary('maps');
  const apiStatus = useApiLoadingStatus();

  const [satellite, setSatellite] = useState(false);
  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const projectionRef = useRef<google.maps.MapCanvasProjection | null>(null);
  const draftOverlayRef = useRef<{
    line: google.maps.Polyline | null;
    poly: google.maps.Polygon | null;
  }>({ line: null, poly: null });
  const drawStateRef = useRef<{ active: boolean; pts: [number, number][] }>({
    active: false,
    pts: [],
  });

  const t = TRANSLATIONS[lang].map;
  const catLabels = CATEGORY_TAB_LABELS[lang];

  const selectedSpot = selectedSpotId
    ? spots.find((s) => s.id === selectedSpotId) ||
      savedSpots.find((s) => s.id === selectedSpotId) ||
      null
    : null;

  const clearDraft = useCallback(() => {
    draftOverlayRef.current.line?.setMap(null);
    draftOverlayRef.current.poly?.setMap(null);
    draftOverlayRef.current = { line: null, poly: null };
  }, []);

  const toLatLng = useCallback((clientX: number, clientY: number): [number, number] | null => {
    const proj = projectionRef.current;
    const el = containerRef.current;
    if (!proj || !el) return null;
    const rect = el.getBoundingClientRect();
    const ll = proj.fromContainerPixelToLatLng(
      new google.maps.Point(clientX - rect.left, clientY - rect.top)
    );
    if (!ll) return null;
    return [ll.lat(), ll.lng()];
  }, []);

  const handleDrawPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!map || !mapsLib) return;
    const pt = toLatLng(e.clientX, e.clientY);
    if (!pt) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    clearDraft();
    drawStateRef.current = { active: true, pts: [pt] };

    const latLngPath = [{ lat: pt[0], lng: pt[1] }];
    draftOverlayRef.current.line = new mapsLib.Polyline({
      path: latLngPath,
      strokeColor: '#111318',
      strokeOpacity: 0.9,
      strokeWeight: 2.5,
      clickable: false,
      zIndex: 25,
      map,
    });
    draftOverlayRef.current.poly = new mapsLib.Polygon({
      paths: latLngPath,
      strokeOpacity: 0,
      fillColor: '#111318',
      fillOpacity: 0.1,
      clickable: false,
      zIndex: 24,
      map,
    });
  };

  const handleDrawPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawStateRef.current.active) return;
    const pt = toLatLng(e.clientX, e.clientY);
    if (!pt) return;
    const pts = drawStateRef.current.pts;
    const last = pts[pts.length - 1];
    if (Math.hypot(pt[0] - last[0], pt[1] - last[1]) < 0.008) return;
    pts.push(pt);
    const path = pts.map(([lat, lng]) => ({ lat, lng }));
    draftOverlayRef.current.line?.setPath(path);
    draftOverlayRef.current.poly?.setPath(path);
  };

  const handleDrawPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drawStateRef.current.active) return;
    drawStateRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    const pts = [...drawStateRef.current.pts];
    drawStateRef.current.pts = [];
    clearDraft();
    if (pts.length >= 3) {
      onAreaSelectionChange({ type: 'polygon', points: pts });
      onDrawToolChange('none');
    }
  };

  const handleToggleRadius = () => {
    if (drawTool === 'radius') {
      onDrawToolChange('none');
      return;
    }
    onDrawToolChange('radius');
    if (areaSelection?.type !== 'radius') {
      const c = map?.getCenter();
      const lat = c ? c.lat() : 48.1351;
      const lng = c ? c.lng() : 11.582;
      onAreaSelectionChange({ type: 'radius', center: [lat, lng], radiusKm: 45 });
    }
  };

  const handleSearchHereClick = () => {
    const b = mapBoundsToLiteral(map?.getBounds());
    if (b) onSearchViewport(b);
  };

  const isAuthError =
    apiStatus === APILoadingStatus.AUTH_FAILURE || apiStatus === APILoadingStatus.FAILED;

  // Combine current live spots + saved spots (deduplicated by place id using plain object dictionary — never shadow Map!)
  const markerMap: Record<string, Spot> = {};
  savedSpots.forEach((s) => {
    markerMap[s.id] = s;
  });
  spots.forEach((s) => {
    markerMap[s.id] = s;
  });
  const visibleMarkers = Object.values(markerMap);

  return (
    <div ref={containerRef} className="relative h-full w-full overflow-hidden bg-[#EDF1F5]">
      <GoogleMap
        mapId={GOOGLE_MAPS_MAP_ID}
        defaultBounds={GERMANY_DEFAULT_BOUNDS}
        mapTypeId={satellite ? 'hybrid' : 'roadmap'}
        gestureHandling={drawTool === 'draw' ? 'none' : 'greedy'}
        disableDefaultUI={true}
        zoomControl={true}
        clickableIcons={false}
        minZoom={5.5}
        maxZoom={18}
        restriction={{
          latLngBounds: { north: 57.5, south: 45.2, east: 18.5, west: 2.5 },
          strictBounds: false,
        }}
        internalUsageAttributionIds={GOOGLE_MAPS_ATTRIBUTION_IDS}
        style={{ width: '100%', height: '100%' }}
        onClick={() => setSelectedSpotId(null)}
      >
        <GoogleMapImperativeLayers
          satellite={satellite}
          areaSelection={areaSelection}
          savedSpots={savedSpots}
          focusTarget={focusTarget}
          drawTool={drawTool}
          onAreaSelectionChange={onAreaSelectionChange}
          onViewportMoved={onViewportMoved}
          projectionRef={projectionRef}
          draftOverlayRef={draftOverlayRef}
        />

        {/* Radius Center Dot via AdvancedMarker */}
        {areaSelection?.type === 'radius' && (
          <AdvancedMarker
            position={{ lat: areaSelection.center[0], lng: areaSelection.center[1] }}
            zIndex={500}
          >
            <div className="h-3 w-3 rounded-full border-2 border-white bg-[#111318] shadow-md" />
          </AdvancedMarker>
        )}

        {/* Live Google-Rated Places via Modern AdvancedMarker (Zero Legacy google.maps.Marker) */}
        {visibleMarkers.map((spot) => {
          const cat = CATEGORIES[spot.category];
          const isSaved = savedIds.has(spot.id);
          const isHovered = hoveredSpotId === spot.id || selectedSpotId === spot.id;
          const shortName = spot.name.length > 22 ? `${spot.name.slice(0, 21)}…` : spot.name;

          return (
            <AdvancedMarker
              key={spot.id}
              position={{ lat: spot.lat, lng: spot.lng }}
              zIndex={isHovered ? 900 : isSaved ? 700 : 300}
              onClick={() => setSelectedSpotId(spot.id)}
            >
              {isHovered ? (
                <div className="atlas-pin atlas-pin-hovered inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white bg-[#111318] px-2.5 py-1 text-[11px] font-semibold text-white shadow-[0_6px_16px_rgba(17,19,24,0.3)] whitespace-nowrap">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
                  <span className="tabular-nums">{spot.rating.toFixed(1)}</span>
                  <span>{shortName}</span>
                </div>
              ) : isSaved ? (
                <div className="atlas-pin inline-flex cursor-pointer items-center gap-1 rounded-full border-2 border-white bg-[#111318] px-2 py-0.5 text-[11px] font-semibold text-white shadow-[0_4px_12px_rgba(17,19,24,0.28)] tabular-nums">
                  <span>♥</span>
                  <span>{spot.rating.toFixed(1)}</span>
                </div>
              ) : (
                <div className="atlas-pin inline-flex cursor-pointer items-center gap-1 rounded-full border border-black/12 bg-white/96 px-2 py-0.5 text-[11px] font-semibold text-[#111318] shadow-[0_2px_8px_rgba(17,19,24,0.14)] tabular-nums">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span>{spot.rating.toFixed(1)}</span>
                </div>
              )}
            </AdvancedMarker>
          );
        })}

        {/* Modern InfoWindow with Photo + Mandatory Google Author Attribution */}
        {selectedSpot && (
          <InfoWindow
            position={{ lat: selectedSpot.lat, lng: selectedSpot.lng }}
            pixelOffset={[0, -24]}
            maxWidth={264}
            onCloseClick={() => setSelectedSpotId(null)}
          >
            <div className="w-[238px] overflow-hidden bg-white text-[#111318] sm:w-[252px]">
              <div className="relative h-[132px] w-full overflow-hidden rounded-xl bg-[#F3F4F6]">
                <img
                  src={
                    selectedSpot.thumbUrl ||
                    selectedSpot.photoUrl ||
                    STATIC_CATEGORY_THUMB_FALLBACKS[selectedSpot.category]
                  }
                  alt={selectedSpot.name}
                  className="h-full w-full object-cover"
                />
                <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-lg bg-black/72 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums backdrop-blur-md">
                  <Star className="h-2.5 w-2.5 fill-[#F59E0B] text-[#F59E0B]" />
                  <span>{selectedSpot.rating.toFixed(1)}</span>
                  <span className="text-white/75">
                    · {formatReviewCount(selectedSpot.reviewCount)}
                  </span>
                </span>
                {selectedSpot.photoAttributions?.[0] && (
                  <span className="absolute right-2 bottom-2 max-w-[120px] truncate rounded bg-black/55 px-1.5 py-0.5 text-[9.5px] text-white/85 backdrop-blur-sm">
                    {selectedSpot.photoAttributions[0].uri ? (
                      <a
                        href={selectedSpot.photoAttributions[0].uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:underline"
                      >
                        © {selectedSpot.photoAttributions[0].displayName}
                      </a>
                    ) : (
                      `© ${selectedSpot.photoAttributions[0].displayName}`
                    )}
                  </span>
                )}
              </div>

              <div className="pt-2.5 pb-1">
                <div className="truncate text-[13.5px] font-semibold text-[#111318]">
                  {selectedSpot.name}
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-[#6B7280]">
                  {formatCityDisplay(selectedSpot.city, lang)} · {catLabels[selectedSpot.category]}
                </div>
                <div className="mt-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleSave(selectedSpot.id)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold text-white transition ${
                      savedIds.has(selectedSpot.id)
                        ? 'bg-[#262933]'
                        : 'bg-[#111318] hover:bg-[#262933]'
                    }`}
                  >
                    <Heart
                      className={`h-3 w-3 ${savedIds.has(selectedSpot.id) ? 'fill-white' : ''}`}
                    />
                    <span>{savedIds.has(selectedSpot.id) ? t.popupSaved : t.popupSave}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedSpot.id;
                      setSelectedSpotId(null);
                      onOpenSpotInBilderbuch(id);
                    }}
                    className="rounded-lg border border-[#E2E5EC] bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-[#111318] hover:bg-[#F7F8FA]"
                  >
                    {t.popupPhotos}
                  </button>

                  <a
                    href={selectedSpot.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 rounded-lg border border-[#E2E5EC] bg-[#F7F8FA] px-2 py-1.5 text-[11.5px] font-semibold text-[#374151] hover:text-[#111318]"
                  >
                    <span>Maps</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Freehand Draw Capture Layer (Only active while drawTool === 'draw') */}
      {drawTool === 'draw' && (
        <div
          onPointerDown={handleDrawPointerDown}
          onPointerMove={handleDrawPointerMove}
          onPointerUp={handleDrawPointerUp}
          onPointerCancel={handleDrawPointerUp}
          style={{ touchAction: 'none' }}
          className="absolute inset-0 z-[430] cursor-crosshair ring-2 ring-inset ring-[#111318]/30"
        />
      )}

      {/* Auth / API Load Failure Banner */}
      {isAuthError && (
        <div className="pointer-events-auto absolute top-16 left-1/2 z-[470] -translate-x-1/2">
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-white/96 px-4 py-2.5 text-xs font-medium text-red-700 shadow-lg backdrop-blur-md">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{t.apiKeyError}</span>
          </div>
        </div>
      )}

      {/* Minimal Floating Glass Controls — Zero-Overlap iPhone Stack */}
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[450] flex flex-col gap-2 sm:top-4 sm:right-4 sm:left-4">
        <div className="flex items-center justify-between gap-2">
          <div className="pointer-events-auto flex items-center gap-0.5 rounded-xl bg-white/95 p-1 shadow-[0_2px_12px_rgba(17,19,24,0.10)] ring-1 ring-black/[0.06] backdrop-blur-md">
            <button
              type="button"
              onClick={handleToggleRadius}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition sm:h-auto sm:px-3 sm:py-1.5 ${
                drawTool === 'radius'
                  ? 'bg-[#111318] text-white'
                  : areaSelection?.type === 'radius'
                    ? 'bg-[#F3F4F6] text-[#111318] hover:bg-[#E7E9EE]'
                    : 'text-[#4B5563] hover:text-[#111318]'
              }`}
            >
              {drawTool === 'radius' ? (
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
              ) : (
                <CircleDot className="h-3.5 w-3.5" />
              )}
              <span>{t.radius}</span>
            </button>

            <button
              type="button"
              onClick={() => onDrawToolChange(drawTool === 'draw' ? 'none' : 'draw')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition sm:h-auto sm:px-3 sm:py-1.5 ${
                drawTool === 'draw'
                  ? 'bg-[#111318] text-white'
                  : areaSelection?.type === 'polygon'
                    ? 'bg-[#F3F4F6] text-[#111318] hover:bg-[#E7E9EE]'
                    : 'text-[#4B5563] hover:text-[#111318]'
              }`}
            >
              {drawTool === 'draw' ? (
                <>
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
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
                className="ml-0.5 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] transition hover:bg-[#F3F4F6] hover:text-[#111318] sm:h-7 sm:w-7"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSatellite((s) => !s)}
            className="pointer-events-auto inline-flex h-10 items-center gap-1.5 rounded-xl bg-white/95 px-3 text-xs font-medium text-[#111318] shadow-[0_2px_12px_rgba(17,19,24,0.10)] ring-1 ring-black/[0.06] backdrop-blur-md transition hover:bg-white sm:h-auto sm:px-3.5 sm:py-2"
          >
            <Layers className="h-3.5 w-3.5 text-[#6B7280]" />
            <span>{satellite ? t.mapView : t.satelliteView}</span>
          </button>
        </div>

        {/* Row 2 (centered cleanly below controls on iPhone so buttons never collide) */}
        {(isSearching || (areaDirty && !areaSelection && drawTool === 'none')) && (
          <div className="pointer-events-none flex justify-center sm:pointer-events-none sm:absolute sm:top-0 sm:right-0 sm:left-0">
            {isSearching ? (
              <div className="pointer-events-auto inline-flex items-center gap-2 rounded-xl bg-white/95 px-3.5 py-2 text-xs font-medium text-[#111318] shadow-[0_2px_12px_rgba(17,19,24,0.10)] ring-1 ring-black/[0.06] backdrop-blur-md">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#111318]" />
                <span>{t.searchingLive}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSearchHereClick}
                className="pointer-events-auto inline-flex items-center gap-1.5 rounded-xl bg-white/96 px-3.5 py-2 text-xs font-medium text-[#111318] shadow-[0_4px_16px_rgba(17,19,24,0.14)] ring-1 ring-black/[0.08] backdrop-blur-md transition hover:bg-[#111318] hover:text-white"
              >
                <Search className="h-3.5 w-3.5" />
                <span>{t.searchThisArea}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Draw Prompt (Safe-area aware for iPhone home indicator) */}
      {drawTool === 'draw' && (
        <div className="bottom-safe-map pointer-events-none absolute right-3 left-3 z-[460] flex justify-center sm:bottom-6">
          <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-[#111318] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
            <span>{t.drawPrompt}</span>
            <button
              type="button"
              onClick={() => onDrawToolChange('none')}
              className="shrink-0 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] hover:bg-white/25"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      )}

      {/* Active Area Bar -> Direct Launch into Bilderbuch (iPhone safe-area + thumb friendly) */}
      {drawTool !== 'draw' && areaSelection && (
        <div className="bottom-safe-map pointer-events-none absolute right-3 left-3 z-[460] flex justify-center sm:right-14 sm:bottom-6 sm:left-3.5">
          <div className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border border-black/[0.06] bg-white/96 px-3 py-2 text-xs shadow-[0_10px_30px_rgba(17,19,24,0.16)] backdrop-blur-md sm:rounded-xl sm:px-3.5">
            {areaSelection.type === 'radius' ? (
              <>
                <button
                  type="button"
                  onClick={onUseGpsForRadius}
                  className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#F3F4F6] px-2.5 text-[11.5px] font-medium text-[#111318] hover:bg-[#E7E9EE] sm:h-auto sm:py-1"
                >
                  <LocateFixed className="h-3 w-3 text-[#111318]" />
                  <span>{t.myGps}</span>
                </button>
                <span className="text-xs font-semibold text-[#111318] tabular-nums">
                  {areaSelection.radiusKm} km
                </span>
                <input
                  type="range"
                  aria-label={t.radiusAria}
                  min={10}
                  max={150}
                  step={5}
                  value={areaSelection.radiusKm}
                  onChange={(e) =>
                    onAreaSelectionChange({
                      ...areaSelection,
                      radiusKm: Number(e.target.value),
                    })
                  }
                  className="w-24 accent-[#111318] sm:w-28"
                />
              </>
            ) : (
              <button
                type="button"
                onClick={() => onDrawToolChange('draw')}
                className="inline-flex h-8 items-center rounded-lg bg-[#F3F4F6] px-2.5 text-[11.5px] font-medium text-[#111318] hover:bg-[#E7E9EE] sm:h-auto sm:py-1"
              >
                {t.redraw}
              </button>
            )}

            <span className="text-xs text-[#6B7280] tabular-nums">
              {t.placesCount(formatNumber(spots.length, lang))}
            </span>

            {spots.length > 0 && (
              <button
                type="button"
                onClick={onOpenBilderbuch}
                className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-[#111318] px-3 text-xs font-medium text-white transition hover:bg-[#262933] sm:h-auto sm:py-1.5"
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
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111318] sm:h-auto sm:w-auto sm:p-1"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
