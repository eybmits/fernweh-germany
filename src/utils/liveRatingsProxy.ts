import type { AreaSelection, CategoryId, Spot } from '../types';
import type { Lang } from '../i18n';
import { haversineKm } from './ranking';

export interface LiveRatingPatch {
  rating: number;
  reviewCount: number;
  googleMapsUrl?: string;
}

interface ProxyPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  googleMapsUri?: string | null;
}

const CATEGORY_PROXY_QUERIES: Record<Lang, Record<CategoryId | 'all', string>> = {
  de: {
    all: 'Sehenswürdigkeiten Burg Schloss See Natur Ausflugsziele',
    castles: 'Burg Schloss Palast Festung',
    lakes: 'See Bergsee Insel Küste Strand',
    old_towns: 'Altstadt Fachwerkstadt Marktplatz',
    scenic: 'Aussichtspunkt Gipfel Panorama',
    gorges: 'Klamm Schlucht Wasserfall',
    caves_mines: 'Salzbergwerk Besucherbergwerk Höhle',
    wineries: 'Weingut Brennerei Destillerie Klosterbrauerei',
    unique_dining: 'Berghütte Panoramarestaurant Burgrestaurant',
    theme_parks: 'Freizeitpark Baumwipfelpfad Sommerrodelbahn Kletterwald',
    tech_science: 'Technikmuseum Automuseum Planetarium',
    exhibitions: 'Museum Ausstellung Oper',
    spas: 'Therme Thermalbad Spa',
    roadtrip: 'Panoramastraße Hängebrücke Bergbahn',
    archery: '3D Bogenparcours Bogenschießen',
    wildlife: 'Wildpark Zoo Falknerei Aquarium',
    gardens: 'Schlosspark Botanischer Garten Park',
    monasteries: 'Kloster Abtei Stift',
    ruins: 'Burgruine Schlossruine',
  },
  en: {
    all: 'top landmarks castles lakes scenic attractions',
    castles: 'castle palace fortress',
    lakes: 'lake alpine lake island coast',
    old_towns: 'historic old town half-timbered square',
    scenic: 'scenic viewpoint peak panorama',
    gorges: 'gorge canyon waterfall',
    caves_mines: 'salt mine historic mine show cave',
    wineries: 'winery distillery historic brewery',
    unique_dining: 'mountain hut panorama restaurant castle restaurant',
    theme_parks: 'theme park treetop walk alpine coaster',
    tech_science: 'technology museum car museum planetarium',
    exhibitions: 'art museum exhibition opera',
    spas: 'thermal spa therme wellness',
    roadtrip: 'scenic drive suspension bridge mountain railway',
    archery: '3D archery range Bogenschießen',
    wildlife: 'wildlife park zoo falconry aquarium',
    gardens: 'botanical garden palace park',
    monasteries: 'monastery abbey',
    ruins: 'castle ruins medieval ruins',
  },
};

export function getRatingsProxyUrl(): string {
  const raw = (import.meta.env.VITE_RATINGS_PROXY_URL as string | undefined) || '';
  return raw.trim().replace(/\/+$/, '');
}

function normalizeName(input: string): string {
  return input
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function namesShareToken(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na.includes(nb) || nb.includes(na)) return true;

  const stop = new Set([
    'schloss',
    'burg',
    'kloster',
    'abtei',
    'ruine',
    'burgruine',
    'museum',
    'park',
    'see',
    'bad',
    'st',
    'sankt',
    'am',
    'an',
    'der',
    'die',
    'das',
    'im',
    'in',
    'von',
    'zu',
    'bei',
    'und',
  ]);
  const tokensA = na.split(' ').filter((w) => w.length >= 4 && !stop.has(w));
  const tokensB = new Set(nb.split(' ').filter((w) => w.length >= 4 && !stop.has(w)));
  return tokensA.some((w) => tokensB.has(w));
}

function areaToBounds(area: AreaSelection): {
  south: number;
  west: number;
  north: number;
  east: number;
} {
  if (area.type === 'radius') {
    const [lat, lng] = area.center;
    const latDelta = area.radiusKm / 111.32;
    const lngDelta = area.radiusKm / (111.32 * Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
    return {
      south: lat - latDelta,
      north: lat + latDelta,
      west: lng - lngDelta,
      east: lng + lngDelta,
    };
  }
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const [lat, lng] of area.points) {
    if (lat < south) south = lat;
    if (lat > north) north = lat;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
  }
  return { south, north, west, east };
}

/**
 * Fetches live Google ★ ratings for the user's currently selected area/search via our hidden
 * Cloudflare Worker proxy (never caches ratings to localStorage; never auto-retries on 429/403).
 */
export async function fetchLiveAreaRatings(params: {
  areaSelection: AreaSelection | null;
  category: CategoryId | 'all';
  searchQuery: string;
  lang: Lang;
  candidateSpots: Spot[];
}): Promise<Record<string, LiveRatingPatch>> {
  const proxyUrl = getRatingsProxyUrl();
  if (!proxyUrl) return {};

  const { areaSelection, category, searchQuery, lang, candidateSpots } = params;
  const trimmed = searchQuery.trim();

  // Only invoke proxy when user intentionally explores a region (radius/polygon) or enters a search
  if (!areaSelection && trimmed.length < 3) return {};

  let payload: Record<string, unknown>;
  if (
    areaSelection?.type === 'radius' &&
    areaSelection.radiusKm <= 50 &&
    category === 'all' &&
    !trimmed
  ) {
    payload = {
      mode: 'nearby',
      lat: areaSelection.center[0],
      lng: areaSelection.center[1],
      radiusMeters: Math.round(areaSelection.radiusKm * 1000),
      lang,
    };
  } else {
    const baseQuery = CATEGORY_PROXY_QUERIES[lang][category];
    const textQuery = trimmed
      ? category === 'all'
        ? `${trimmed} Deutschland`
        : `${trimmed} ${baseQuery}`
      : baseQuery;
    payload = {
      mode: 'text',
      textQuery,
      lang,
      strictBounds: !trimmed,
      bounds: areaSelection ? areaToBounds(areaSelection) : undefined,
    };
  }

  const resp = await fetch(`${proxyUrl}/places`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!resp.ok) {
    // Throw so caller latches the failed key and halts without auto-retrying (429/403/400 guardrail)
    throw new Error(`Proxy HTTP ${resp.status}`);
  }

  const json = (await resp.json()) as { ok?: boolean; places?: ProxyPlace[] };
  const livePlaces = Array.isArray(json.places) ? json.places : [];
  if (livePlaces.length === 0) return {};

  const patches: Record<string, LiveRatingPatch> = {};

  for (const spot of candidateSpots) {
    let best: ProxyPlace | null = null;
    let bestDist = Infinity;

    for (const lp of livePlaces) {
      const distKm = haversineKm(spot.lat, spot.lng, lp.lat, lp.lng);
      if (distKm > 0.65) continue;
      const nameMatch = namesShareToken(spot.name, lp.name);
      if ((nameMatch && distKm <= 0.65) || distKm <= 0.12) {
        if (distKm < bestDist) {
          bestDist = distKm;
          best = lp;
        }
      }
    }

    if (best && best.rating > 0) {
      patches[spot.id] = {
        rating: best.rating,
        reviewCount: best.reviewCount,
        googleMapsUrl: best.googleMapsUri || undefined,
      };
    }
  }

  return patches;
}
