import L from 'leaflet';
import { GERMANY_BORDER_RINGS } from '../data/germanyBorder';

export interface GermanyFocusHandle {
  setSatellite: (satellite: boolean) => void;
  update: () => void;
  destroy: () => void;
}

/**
 * Adds a smooth 60fps cartographic focus mask to a Leaflet map:
 * - Everything outside Germany's national border (mainland + North/Baltic Sea islands)
 *   is softly blurred & frosted with CSS backdrop-filter + clip-path: path(evenodd, ...).
 * - Germany itself remains 100% razor-sharp in focus, framed by a subtle hairline border.
 * - Sits in dedicated panes (z-index 250/255) above map tiles (200) and strictly below
 *   place dots (400), star markers (600), and popups (700).
 */
export function attachGermanyFocusOverlay(
  map: L.Map,
  options?: { blurPx?: number; satellite?: boolean }
): GermanyFocusHandle {
  const blurPx = options?.blurPx ?? 3.2;

  const maskPane = map.getPane('germanyFocusPane') || map.createPane('germanyFocusPane');
  maskPane.style.zIndex = '250';
  maskPane.style.pointerEvents = 'none';

  const borderPane = map.getPane('germanyBorderPane') || map.createPane('germanyBorderPane');
  borderPane.style.zIndex = '255';
  borderPane.style.pointerEvents = 'none';

  const veil = document.createElement('div');
  veil.className = 'germany-blur-veil leaflet-zoom-animated';
  veil.style.position = 'absolute';
  veil.style.top = '0';
  veil.style.left = '0';
  veil.style.transformOrigin = '0 0';
  veil.style.pointerEvents = 'none';
  veil.style.willChange = 'transform';
  maskPane.appendChild(veil);

  const borderLayer = L.polygon(
    GERMANY_BORDER_RINGS.map((ring) => ring.map(([lat, lng]) => [lat, lng] as L.LatLngTuple)),
    {
      pane: 'germanyBorderPane',
      fill: false,
      color: 'rgba(17, 19, 24, 0.22)',
      weight: 1.25,
      lineJoin: 'round',
      interactive: false,
    }
  ).addTo(map);

  const applyTheme = (satellite: boolean) => {
    const filterVal = satellite
      ? `blur(${blurPx}px) saturate(0.75) brightness(0.92)`
      : `blur(${blurPx}px) saturate(0.62) brightness(1.03)`;
    veil.style.backdropFilter = filterVal;
    (veil.style as CSSStyleDeclaration & { webkitBackdropFilter?: string }).webkitBackdropFilter =
      filterVal;
    veil.style.backgroundColor = satellite
      ? 'rgba(11, 13, 18, 0.26)'
      : 'rgba(247, 249, 252, 0.36)';

    borderLayer.setStyle({
      color: satellite ? 'rgba(255, 255, 255, 0.42)' : 'rgba(17, 19, 24, 0.22)',
    });
  };

  applyTheme(Boolean(options?.satellite));

  const PAD = 240;
  let lastTopLeftLatLng: L.LatLng | null = null;
  let lastZoom = map.getZoom();
  let isZoomAnimating = false;

  const update = () => {
    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;

    const topLeft = map.containerPointToLayerPoint([-PAD, -PAD]);
    const w = size.x + PAD * 2;
    const h = size.y + PAD * 2;

    lastTopLeftLatLng = map.containerPointToLatLng([-PAD, -PAD]);
    lastZoom = map.getZoom();

    veil.style.width = `${w}px`;
    veil.style.height = `${h}px`;
    L.DomUtil.setTransform(veil, topLeft, 1);

    const parts: string[] = [`M 0 0 H ${w} V ${h} H 0 Z`];

    for (let r = 0; r < GERMANY_BORDER_RINGS.length; r++) {
      const ring = GERMANY_BORDER_RINGS[r];
      const len = ring.length;
      if (len < 3) continue;

      let seg = '';
      for (let i = 0; i < len; i++) {
        const [lat, lng] = ring[i];
        const pt = map.latLngToContainerPoint([lat, lng]);
        const x = Math.round(pt.x + PAD);
        const y = Math.round(pt.y + PAD);
        seg += i === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
      }
      seg += ' Z';
      parts.push(seg);
    }

    const clipVal = `path(evenodd, "${parts.join(' ')}")`;
    veil.style.clipPath = clipVal;
    (veil.style as CSSStyleDeclaration & { webkitClipPath?: string }).webkitClipPath = clipVal;
  };

  let raf = 0;
  const scheduleUpdate = () => {
    if (isZoomAnimating || raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      if (!isZoomAnimating) update();
    });
  };

  const onZoomAnim = (e: L.ZoomAnimEvent) => {
    if (!lastTopLeftLatLng) return;
    isZoomAnimating = true;
    const scale = map.getZoomScale(e.zoom, lastZoom);
    const newTopLeftWorld = map.project(lastTopLeftLatLng, e.zoom);
    const newCenterWorld = map.project(e.center, e.zoom);
    const halfSize = map.getSize().divideBy(2);
    const newContainerPt = newTopLeftWorld.subtract(newCenterWorld).add(halfSize);
    const newLayerPt = map.containerPointToLayerPoint(newContainerPt);
    L.DomUtil.setTransform(veil, newLayerPt, scale);
  };

  const onZoomEnd = () => {
    isZoomAnimating = false;
    update();
  };

  map.on('move', scheduleUpdate);
  map.on('zoomanim', onZoomAnim);
  map.on('zoomend', onZoomEnd);
  map.on('viewreset', onZoomEnd);
  map.on('resize', update);

  // Initial paint
  update();

  return {
    setSatellite: applyTheme,
    update,
    destroy: () => {
      if (raf) cancelAnimationFrame(raf);
      map.off('move', scheduleUpdate);
      map.off('zoomanim', onZoomAnim);
      map.off('zoomend', onZoomEnd);
      map.off('viewreset', onZoomEnd);
      map.off('resize', update);
      borderLayer.remove();
      veil.remove();
    },
  };
}
