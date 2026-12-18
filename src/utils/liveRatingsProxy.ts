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

// Concise 1–2 word queries perform dramatically better with Places API (New) Text Search
const CATEGORY_PROXY_QUERIES: Record<Lang, Record<CategoryId | 'all', string>> = {
  de: {
    all: 'Sehenswürdigkeiten',
    castles: 'Burg Schloss',
    lakes: 'See Badesee',
    old_towns: 'Altstadt',
    scenic: 'Aussichtspunkt',
    gorges: 'Klamm Wasserfall',
    caves_mines: 'Bergwerk Höhle',
    wineries: 'Weingut Brennerei',
    unique_dining: 'Berghütte Burggaststätte',
    theme_parks: 'Freizeitpark Baumwipfelpfad',
    tech_science: 'Technikmuseum Planetarium',
    exhibitions: 'Museum',
    spas: 'Therme',
    roadtrip: 'Hängebrücke Bergbahn',
    archery: 'Bogenparcours',
    wildlife: 'Wildpark Zoo',
    gardens: 'Schlosspark Botanischer Garten',
    monasteries: 'Kloster Abtei',
    ruins: 'Burgruine',
  },
  en: {
    all: 'tourist attraction',
    castles: 'castle palace',
    lakes: 'lake',
    old_towns: 'historic old town',
    scenic: 'viewpoint',
    gorges: 'gorge waterfall',
    caves_mines: 'salt mine cave',
    wineries: 'winery distillery',
    unique_dining: 'mountain hut',
    theme_parks: 'theme park',
    tech_science: 'technology museum',
    exhibitions: 'museum',
    spas: 'thermal spa',
    roadtrip: 'suspension bridge cable car',
    archery: '3D archery',
    wildlife: 'wildlife park zoo',
    gardens: 'botanical garden',
    monasteries: 'monastery abbey',
    ruins: 'castle ruins',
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

const GENERIC_TOKENS = new Set([
  'schloss',
  'burg',
  'festung',
  'residenz',
  'kloster',
  'abtei',
  'stift',
  'benediktinerkloster',
  'benediktinerabtei',
  'zisterzienserkloster',
  'birgittenkloster',
  'ruine',
  'burgruine',
  'schlossruine',
  'museum',
  'park',
  'see',
  'turm',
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
  'grosser',
  'großer',
  'kleiner',
  'altstadt',
  'historische',
  'historisches',
  'deutschland',
  'germany',
  'bayern',
  'oberbayern',
  'mittelfranken',
  'franken',
]);

function extractDistinctiveTokens(norm: string): string[] {
  return norm.split(' ').filter((w) => w.length >= 4 && !GENERIC_TOKENS.has(w));
}

function namesMatchWell(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  if (na === nb || na.includes(nb) || nb.includes(na)) return true;

  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  if (compactA.length >= 6 && compactB.length >= 6) {
    if (compactA.includes(compactB) || compactB.includes(compactA)) return true;
  }

  const tokensA = extractDistinctiveTokens(na);
  const tokensB = extractDistinctiveTokens(nb);
  if (tokensA.length === 0 || tokensB.length === 0) return false;

  for (const wa of tokensA) {
    for (const wb of tokensB) {
      if (wa === wb) return true;
      // Handle German compounds & inflections (e.g. "kuchlbauer" vs "kuchlbauers", "ellingen" vs "ellinger")
      if (wa.length >= 5 && wb.length >= 5) {
        if (wa.includes(wb) || wb.includes(wa)) return true;
        if (wa.slice(0, 6) === wb.slice(0, 6) && Math.min(wa.length, wb.length) >= 6) return true;
      }
    }
  }
  return false;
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

function areaToCircle(area: AreaSelection): { lat: number; lng: number; radiusKm: number } {
  if (area.type === 'radius') {
    return { lat: area.center[0], lng: area.center[1], radiusKm: area.radiusKm };
  }
  const b = areaToBounds(area);
  const centerLat = (b.south + b.north) / 2;
  const centerLng = (b.west + b.east) / 2;
  const halfDiagKm = haversineKm(b.south, b.west, b.north, b.east) / 2;
  return {
    lat: centerLat,
    lng: centerLng,
    radiusKm: Math.max(5, Math.min(50, Math.round(halfDiagKm))),
  };
}

async function callProxy(proxyUrl: string, payload: Record<string, unknown>): Promise<ProxyPlace[]> {
  const resp = await fetch(`${proxyUrl}/places`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(`Proxy HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as { ok?: boolean; places?: ProxyPlace[] };
  return Array.isArray(json.places) ? json.places : [];
}

/**
 * Fetches live Google ★ ratings for the user's currently selected area/search via our hidden
 * server-side proxy (never caches ratings to localStorage; never auto-retries on 429/403).
 * For drawn areas on "All", combines 1 popularity-ranked Nearby call + 1 targeted Landmarks/Castles
 * Text call (separate 1,000 free calls/month SKUs) to enrich up to 40 places per area selection.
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

  const payloads: Array<Record<string, unknown>> = [];

  if (areaSelection && category === 'all' && !trimmed) {
    const circle = areaToCircle(areaSelection);
    const bounds = areaToBounds(areaSelection);

    // Bucket 1 (Nearby Search Enterprise — 1,000 free/mo): top 20 most popular landmarks/lakes/spas/castles
    payloads.push({
      mode: 'nearby',
      lat: circle.lat,
      lng: circle.lng,
      radiusMeters: Math.round(Math.min(50, circle.radiusKm) * 1000),
      lang,
    });

    // Bucket 2 (Text Search Enterprise — separate 1,000 free/mo): top 20 castles, palaces & abbeys in bounds
    if (candidateSpots.length >= 12) {
      payloads.push({
        mode: 'text',
        textQuery: lang === 'de' ? 'Burg Schloss Kloster' : 'castle palace monastery',
        lang,
        strictBounds: true,
        bounds,
      });
    }
  } else {
    const baseQuery = CATEGORY_PROXY_QUERIES[lang][category];
    const textQuery = trimmed
      ? category === 'all'
        ? `${trimmed} Deutschland`
        : `${trimmed} ${baseQuery}`
      : baseQuery;
    payloads.push({
      mode: 'text',
      textQuery,
      lang,
      strictBounds: !trimmed,
      bounds: areaSelection ? areaToBounds(areaSelection) : undefined,
    });
  }

  const settled = await Promise.allSettled(payloads.map((p) => callProxy(proxyUrl, p)));
  const liveById = new Map<string, ProxyPlace>();
  let anySucceeded = false;
  let firstErr: unknown = null;

  for (const res of settled) {
    if (res.status === 'fulfilled') {
      anySucceeded = true;
      for (const p of res.value) {
        if (p?.id && p.rating > 0) liveById.set(p.id, p);
      }
    } else if (!firstErr) {
      firstErr = res.reason;
    }
  }

  if (!anySucceeded && firstErr) {
    // Throw so caller latches the failed key and halts without auto-retrying (429/403/400 guardrail)
    throw firstErr;
  }

  const livePlaces = Array.from(liveById.values());
  if (livePlaces.length === 0) return {};

  const patches: Record<string, LiveRatingPatch> = {};

  for (const spot of candidateSpots) {
    let best: ProxyPlace | null = null;
    let bestScore = Infinity;

    for (const lp of livePlaces) {
      const distKm = haversineKm(spot.lat, spot.lng, lp.lat, lp.lng);
      if (distKm > 3.2) continue;

      const nameMatch = namesMatchWell(spot.name, lp.name);
      // Allow wider radius (<= 3.0 km) when distinctive name matches (lakes, big parks, castle parking vs peak),
      // or strict co-location (<= 0.30 km) when Google uses a venue/commercial name at the exact same spot
      if ((nameMatch && distKm <= 3.0) || distKm <= 0.3) {
        const score = nameMatch ? distKm * 0.25 : distKm + 0.5;
        if (score < bestScore) {
          bestScore = score;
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
