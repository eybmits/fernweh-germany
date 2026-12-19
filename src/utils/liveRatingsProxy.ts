import type { AreaSelection, CategoryId, RegionId, Spot, WeatherMode } from '../types';
import type { Lang } from '../i18n';
import { haversineKm, isSpotInArea } from './ranking';

export const MIN_QUALITY_RATING = 4.5;

export interface LiveRatingPatch {
  rating: number;
  reviewCount: number;
  googleMapsUrl?: string;
}

export interface LiveTextPageCursor {
  payload: Record<string, unknown>;
  pageToken: string;
}

export interface LiveAreaResult {
  patches: Record<string, LiveRatingPatch>;
  extraSpots: Spot[];
  nextTextPage: LiveTextPageCursor | null;
}

interface ProxyPlace {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  googleMapsUri?: string | null;
  primaryType?: string | null;
  shortAddress?: string | null;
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

const PLACE_KIND_GROUPS: Array<RegExp> = [
  /(burg|schloss|festung|residenz|palais|ruine)/,
  /(kloster|abtei|stift|kirche|dom|kapelle)/,
  /(therme|thermalbad|bad|spa|sauna)/,
  /(see|weiher|teich|insel|strand|meer)/,
  /(bogenparcours|bogenschiessen|archery)/,
  /(brauerei|brauhaus|gasthof|restaurant|weingut)/,
  /(altstadt|marktplatz|stadtmauer)/,
  /(museum|galerie|ausstellung)/,
];

function getKindGroup(norm: string): number {
  for (let i = 0; i < PLACE_KIND_GROUPS.length; i++) {
    if (PLACE_KIND_GROUPS[i].test(norm)) return i;
  }
  return -1;
}

function classifyNameMatch(a: string, b: string): 'exact' | 'token' | 'none' {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 'none';
  if (na === nb || na.includes(nb) || nb.includes(na)) return 'exact';

  const compactA = na.replace(/\s+/g, '');
  const compactB = nb.replace(/\s+/g, '');
  if (compactA.length >= 6 && compactB.length >= 6) {
    if (compactA.includes(compactB) || compactB.includes(compactA)) return 'exact';
  }

  // Prevent cross-kind town-name collisions (e.g. "Burg Treuchtlingen" vs "Altmühltherme Treuchtlingen")
  const kindA = getKindGroup(na);
  const kindB = getKindGroup(nb);
  if (kindA !== -1 && kindB !== -1 && kindA !== kindB) return 'none';

  const tokensA = extractDistinctiveTokens(na);
  const tokensB = extractDistinctiveTokens(nb);
  if (tokensA.length === 0 || tokensB.length === 0) return 'none';

  for (const wa of tokensA) {
    for (const wb of tokensB) {
      if (wa === wb) return 'token';
      if (wa.length >= 5 && wb.length >= 5) {
        if (wa.includes(wb) || wb.includes(wa)) return 'token';
        if (wa.slice(0, 6) === wb.slice(0, 6) && Math.min(wa.length, wb.length) >= 6) return 'token';
      }
    }
  }
  return 'none';
}

function mapGoogleCategory(lp: ProxyPlace, fallbackCategory: CategoryId | 'all'): CategoryId {
  const name = lp.name.toLowerCase();
  const pt = (lp.primaryType || '').toLowerCase();

  if (/(burgruine|ruine)/.test(name)) return 'ruins';
  if (pt === 'castle' || /(burg\b|schloss|festung|residenz|palais)/.test(name)) return 'castles';
  if (/(kloster|abtei|stift)/.test(name)) return 'monasteries';
  if (pt === 'spa' || pt === 'water_park' || /(therme|thermalbad|sauna|spa)/.test(name)) return 'spas';
  if (pt === 'lake' || /(see\b|weiher|insel|strand)/.test(name)) return 'lakes';
  if (/(klamm|schlucht|wasserfall)/.test(name)) return 'gorges';
  if (/(höhle|bergwerk|salz|stollen|grotte)/.test(name)) return 'caves_mines';
  if (pt === 'winery' || pt === 'vineyard' || /(weingut|brennerei|destillerie|brauerei)/.test(name)) return 'wineries';
  if (pt === 'amusement_park' || /(freizeitpark|baumwipfel|rodelbahn|kletterwald)/.test(name)) return 'theme_parks';
  if (pt === 'planetarium' || /(technik|eisenbahn|auto|planetarium|sternwarte)/.test(name)) return 'tech_science';
  if (pt === 'museum' || pt === 'art_gallery' || /(museum|galerie|oper)/.test(name)) return 'exhibitions';
  if (pt === 'zoo' || pt === 'aquarium' || pt === 'wildlife_park' || /(zoo|wildpark|tierpark|falknerei)/.test(name)) return 'wildlife';
  if (pt === 'botanical_garden' || pt === 'garden' || /(garten|park\b)/.test(name)) return 'gardens';
  if (/(bogenparcours|bogenschießen)/.test(name)) return 'archery';
  if (/(altstadt|stadtmauer|marktplatz|fachwerk)/.test(name)) return 'old_towns';
  if (pt === 'observation_deck' || pt === 'mountain_peak' || pt === 'scenic_spot' || pt === 'hiking_area') return 'scenic';
  if (fallbackCategory !== 'all') return fallbackCategory;
  return 'scenic';
}

function inferWeather(category: CategoryId): WeatherMode {
  if (
    category === 'caves_mines' ||
    category === 'spas' ||
    category === 'exhibitions' ||
    category === 'tech_science' ||
    category === 'wineries' ||
    category === 'unique_dining'
  ) {
    return 'indoor';
  }
  if (category === 'castles' || category === 'monasteries') return 'both';
  return 'outdoor';
}

function inferRegion(lat: number, lng: number): Exclude<RegionId, 'all'> {
  if (lat >= 53.0) return 'north_coast';
  if (lat >= 51.9 && lng >= 12.2) return 'berlin_brandenburg';
  if (lat < 51.9 && lat >= 50.2 && lng >= 11.8) return 'saxon_east';
  if (lat >= 51.2 && lat < 53.0 && lng >= 9.3 && lng < 12.2) return 'harz_central';
  if (lat >= 50.3 && lat < 52.3 && lng < 9.3) return lat < 50.6 && lng < 8.5 ? 'rhine_moselle' : 'nrw_eifel';
  if (lat >= 49.0 && lat < 50.4 && lng < 8.6) return 'rhine_moselle';
  if (lat < 49.0 && lng < 8.85) return 'black_forest';
  if (lat >= 48.6 && lat < 50.4 && lng >= 8.6 && lng < 11.8) return 'franconia_swabia';
  if (lat < 48.6 && lng >= 8.85) return 'bavaria_alps';
  return 'harz_central';
}

function extractCityFromAddress(shortAddress?: string | null): string {
  if (!shortAddress) return 'Deutschland';
  const parts = shortAddress.split(',').map((p) => p.trim()).filter(Boolean);
  const last = parts[parts.length - 1] || '';
  const cleaned = last.replace(/^\d{5}\s+/, '').trim();
  return cleaned || 'Deutschland';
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

async function callProxy(
  proxyUrl: string,
  payload: Record<string, unknown>
): Promise<{ places: ProxyPlace[]; nextPageToken: string | null }> {
  const resp = await fetch(`${proxyUrl}/places`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    throw new Error(`Proxy HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as {
    ok?: boolean;
    places?: ProxyPlace[];
    nextPageToken?: string | null;
  };
  return {
    places: Array.isArray(json.places) ? json.places : [],
    nextPageToken: typeof json.nextPageToken === 'string' && json.nextPageToken ? json.nextPageToken : null,
  };
}

function reconcilePlacesWithAtlas(
  livePlaces: ProxyPlace[],
  candidateSpots: Spot[],
  areaSelection: AreaSelection | null,
  activeCategory: CategoryId | 'all'
): { patches: Record<string, LiveRatingPatch>; extraSpots: Spot[] } {
  const patches: Record<string, LiveRatingPatch> = {};
  const candidates: Array<{ spot: Spot; lp: ProxyPlace; score: number }> = [];

  for (const spot of candidateSpots) {
    for (const lp of livePlaces) {
      const distKm = haversineKm(spot.lat, spot.lng, lp.lat, lp.lng);
      if (distKm > 3.0) continue;

      const matchKind = classifyNameMatch(spot.name, lp.name);
      if (spot.rating > 0 && matchKind === 'none') continue;

      if (matchKind === 'exact' && distKm <= 3.0) {
        candidates.push({ spot, lp, score: distKm * 0.2 });
      } else if (matchKind === 'token' && distKm <= 0.55) {
        candidates.push({ spot, lp, score: distKm * 0.5 + 0.2 });
      } else if (matchKind === 'none' && distKm <= 0.08) {
        const kindA = getKindGroup(normalizeName(spot.name));
        const kindB = getKindGroup(normalizeName(lp.name));
        if (kindA === -1 || kindB === -1 || kindA === kindB) {
          candidates.push({ spot, lp, score: distKm + 0.8 });
        }
      }
    }
  }

  // Greedy 1-to-1 assignment so one Google place never patches two separate atlas spots
  candidates.sort((a, b) => a.score - b.score);
  const usedSpotIds = new Set<string>();
  const usedPlaceIds = new Set<string>();

  for (const { spot, lp } of candidates) {
    if (usedSpotIds.has(spot.id) || usedPlaceIds.has(lp.id)) continue;
    usedSpotIds.add(spot.id);
    usedPlaceIds.add(lp.id);
    patches[spot.id] = {
      rating: lp.rating,
      reviewCount: lp.reviewCount,
      googleMapsUrl: lp.googleMapsUri || undefined,
    };
  }

  // Surface unmatched 4.5★+ live Google Places right inside the user's selected area
  const extraSpots: Spot[] = [];
  for (const lp of livePlaces) {
    if (usedPlaceIds.has(lp.id)) continue;
    if (lp.rating < MIN_QUALITY_RATING || lp.reviewCount < 15) continue;
    if (areaSelection && !isSpotInArea({ lat: lp.lat, lng: lp.lng }, areaSelection)) continue;

    const category = mapGoogleCategory(lp, activeCategory);
    const city = extractCityFromAddress(lp.shortAddress);

    extraSpots.push({
      id: `g-${lp.id}`,
      googlePlaceId: lp.id,
      name: lp.name,
      subtitle: lp.shortAddress || '',
      category,
      region: inferRegion(lp.lat, lp.lng),
      state: 'Germany',
      city,
      lat: lp.lat,
      lng: lp.lng,
      rating: lp.rating,
      reviewCount: lp.reviewCount,
      ratingSource: 'google',
      source: 'google_live',
      weather: inferWeather(category),
      durationHours: 2,
      priceTier: 'low',
      bestSeason: 'Year-round',
      bestTime: 'Daytime',
      vibes: [],
      description: lp.shortAddress || '',
      dateTip: '',
      googleMapsUrl:
        lp.googleMapsUri ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lp.name} ${city}`)}`,
      // Leave blank so SpotPhoto / Bilderbuch resolves the real high-res Wikimedia photo for this landmark
      photoUrl: '',
      thumbUrl: '',
      photoUrls: [],
      wikipediaTag: `de:${lp.name}`,
      reviews: [],
    });
  }

  return { patches, extraSpots };
}

/**
 * Fetches live Google ★ ratings for the user's currently selected area/search via our hidden
 * Cloud Run proxy (never caches Google ratings to localStorage; never auto-retries on 429/403).
 */
export async function fetchLiveAreaRatings(params: {
  areaSelection: AreaSelection | null;
  category: CategoryId | 'all';
  searchQuery: string;
  lang: Lang;
  candidateSpots: Spot[];
}): Promise<LiveAreaResult> {
  const proxyUrl = getRatingsProxyUrl();
  if (!proxyUrl) return { patches: {}, extraSpots: [], nextTextPage: null };

  const { areaSelection, category, searchQuery, lang, candidateSpots } = params;
  const trimmed = searchQuery.trim();

  const payloads: Array<{ kind: 'nearby' | 'text'; payload: Record<string, unknown> }> = [];

  if (!areaSelection && !trimmed) {
    // Opening full-Germany view (or nationwide category view): fetch top 4.5★+ icons live
    const query =
      category === 'all'
        ? lang === 'de'
          ? 'berühmteste Sehenswürdigkeiten Deutschland'
          : 'most famous landmarks Germany'
        : `${CATEGORY_PROXY_QUERIES[lang][category]} ${lang === 'de' ? 'Deutschland' : 'Germany'}`;
    payloads.push({
      kind: 'text',
      payload: {
        mode: 'text',
        textQuery: query,
        lang,
        strictBounds: false,
      },
    });
  } else if (areaSelection && category === 'all' && !trimmed) {
    const circle = areaToCircle(areaSelection);
    const bounds = areaToBounds(areaSelection);

    payloads.push({
      kind: 'nearby',
      payload: {
        mode: 'nearby',
        lat: circle.lat,
        lng: circle.lng,
        radiusMeters: Math.round(Math.min(50, circle.radiusKm) * 1000),
        lang,
      },
    });

    if (candidateSpots.length >= 10) {
      payloads.push({
        kind: 'text',
        payload: {
          mode: 'text',
          textQuery: lang === 'de' ? 'Burg Schloss Kloster' : 'castle palace monastery',
          lang,
          strictBounds: true,
          bounds,
        },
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
      kind: 'text',
      payload: {
        mode: 'text',
        textQuery,
        lang,
        strictBounds: !trimmed,
        bounds: areaSelection ? areaToBounds(areaSelection) : undefined,
      },
    });
  }

  const settled = await Promise.allSettled(payloads.map((p) => callProxy(proxyUrl, p.payload)));
  const liveById = new Map<string, ProxyPlace>();
  let anySucceeded = false;
  let firstErr: unknown = null;
  let nextTextPage: LiveTextPageCursor | null = null;

  settled.forEach((res, idx) => {
    if (res.status === 'fulfilled') {
      anySucceeded = true;
      for (const p of res.value.places) {
        if (p?.id && p.rating > 0) liveById.set(p.id, p);
      }
      if (payloads[idx].kind === 'text' && res.value.nextPageToken) {
        nextTextPage = {
          payload: payloads[idx].payload,
          pageToken: res.value.nextPageToken,
        };
      }
    } else if (!firstErr) {
      firstErr = res.reason;
    }
  });

  if (!anySucceeded && firstErr) {
    throw firstErr;
  }

  const livePlaces = Array.from(liveById.values());
  if (livePlaces.length === 0) return { patches: {}, extraSpots: [], nextTextPage };

  const { patches, extraSpots } = reconcilePlacesWithAtlas(
    livePlaces,
    candidateSpots,
    areaSelection,
    category
  );

  return { patches, extraSpots, nextTextPage };
}

/**
 * Fetches the next page (+20 places, up to 60 total) via Text Search nextPageToken on explicit user click.
 */
export async function fetchMoreLiveAreaRatings(params: {
  cursor: LiveTextPageCursor;
  areaSelection: AreaSelection | null;
  category: CategoryId | 'all';
  candidateSpots: Spot[];
}): Promise<LiveAreaResult> {
  const proxyUrl = getRatingsProxyUrl();
  if (!proxyUrl) return { patches: {}, extraSpots: [], nextTextPage: null };

  const { cursor, areaSelection, category, candidateSpots } = params;
  const res = await callProxy(proxyUrl, {
    ...cursor.payload,
    pageToken: cursor.pageToken,
  });

  const { patches, extraSpots } = reconcilePlacesWithAtlas(
    res.places,
    candidateSpots,
    areaSelection,
    category
  );

  return {
    patches,
    extraSpots,
    nextTextPage: res.nextPageToken
      ? { payload: cursor.payload, pageToken: res.nextPageToken }
      : null,
  };
}
