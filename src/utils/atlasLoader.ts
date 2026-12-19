import type { CategoryId, RegionId, Spot, WeatherMode } from '../types';
import { toFastThumbUrl } from './photos';

interface CompactAtlasPayload {
  v: number;
  cats: CategoryId[];
  regs: Exclude<RegionId, 'all'>[];
  p: string[];
  rows: Array<unknown[]>;
}

function unpackUrl(
  packed: string,
  thumbPrefix: string,
  uploadPrefix: string,
  flickrPrefix: string
): string {
  if (!packed) return '';
  if (packed.startsWith('T:')) return thumbPrefix + packed.slice(2);
  if (packed.startsWith('U:')) return uploadPrefix + packed.slice(2);
  if (packed.startsWith('F:')) return flickrPrefix + packed.slice(2);
  return packed;
}

function refineCategory(baseCat: CategoryId, name: string, subtitle: string): CategoryId {
  const hay = `${name} ${subtitle}`.toLowerCase();
  if (
    baseCat === 'gorges' &&
    /(höhle|hoehle|bergwerk|salz|grube|stollen|grotte|mine|cave|schacht)/i.test(hay)
  ) {
    return 'caves_mines';
  }
  if (
    baseCat === 'unique_dining' &&
    /(weingut|brennerei|destillerie|brauerei|winery|brewery|distillery|whisky|gin|sekt|keller|wein)/i.test(
      hay
    )
  ) {
    return 'wineries';
  }
  if (
    baseCat === 'roadtrip' &&
    /(freizeitpark|erlebnispark|europa-park|phantasialand|heide park|hansa-park|legoland|movie park|belantis|tripsdrill|holiday park|rodelbahn|baumwipfel|kletterwald|zipline|theme park|coaster|seilbahn|bergbahn|schwebebahn|achterbahn|abenteuer)/i.test(
      hay
    )
  ) {
    return 'theme_parks';
  }
  if (
    baseCat === 'exhibitions' &&
    /(technik|auto|fahrzeug|luftfahrt|eisenbahn|planetarium|miniatur|autostadt|porsche|mercedes|bmw|wissenschaft|science|klimahaus|universum|gasometer|zeche|schiff|marine|u-boot|bergbaumuseum|sternwarte|observatorium|lok|bahn|industrie|kraftwerk|werft)/i.test(
      hay
    )
  ) {
    return 'tech_science';
  }
  if (
    (baseCat === 'scenic' ||
      baseCat === 'castles' ||
      baseCat === 'roadtrip' ||
      baseCat === 'exhibitions') &&
    /(altstadt|fachwerk|marktplatz|stadtmauer|stadttor|rathaus|historische stadt|rothenburg|quedlinburg|bamberg|monschau|dinkelsbühl|goslar|görlitz|miltenberg|meersburg|speicherstadt|schnoor|krämerbrücke)/i.test(
      hay
    )
  ) {
    return 'old_towns';
  }
  return baseCat;
}

const INDOOR_CATEGORIES = new Set<CategoryId>([
  'caves_mines',
  'spas',
  'exhibitions',
  'tech_science',
  'wineries',
  'unique_dining',
]);
const BOTH_WEATHER_CATEGORIES = new Set<CategoryId>(['castles', 'monasteries']);

function inferWeatherMode(category: CategoryId): WeatherMode {
  if (INDOOR_CATEGORIES.has(category)) return 'indoor';
  if (BOTH_WEATHER_CATEGORIES.has(category)) return 'both';
  return 'outdoor';
}

export function decodeCompactAtlas(data: CompactAtlasPayload): Spot[] {
  const thumbPrefix = data.p[0] || 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
  const uploadPrefix = data.p[1] || 'https://upload.wikimedia.org/wikipedia/commons/';
  const flickrPrefix = data.p[2] || 'https://live.staticflickr.com/';
  const isV2 = (data.v || 1) >= 2;
  const { cats, regs, rows } = data;

  return rows.map((r) => {
    const id = String(r[0]);
    const name = String(r[1]);
    const baseCategory = cats[Number(r[2])] || 'scenic';
    const region = regs[Number(r[3])] || 'harz_central';
    const city = String(r[4] || '') || 'Germany';
    const lat = Number(r[5]);
    const lng = Number(r[6]);
    const rawCuratedFlag = Number(r[7]) > 0;
    const wikiSitelinks = Number(r[9]) || 0;
    const rawWikiViews = isV2 ? Number(r[10]) || 0 : 0;
    // Discard corrupted redirect/city-page view counts on obscure <=3-language Wikidata stubs (e.g. König-Wilhelm-Turm, Lichtenturm)
    const wikiViews = !rawCuratedFlag && wikiSitelinks <= 3 && rawWikiViews > 15000 ? 0 : rawWikiViews;

    const photoSlot = isV2 ? r[11] : r[10];
    const rawPhotos = Array.isArray(photoSlot)
      ? (photoSlot as string[])
      : photoSlot
        ? [String(photoSlot)]
        : [];
    const photoUrls = rawPhotos.map((u) => unpackUrl(u, thumbPrefix, uploadPrefix, flickrPrefix));
    const photoUrl = photoUrls[0] || '';
    const thumbUrl = photoUrl ? toFastThumbUrl(photoUrl) : '';

    const wikiTitle = String((isV2 ? r[12] : r[11]) || '');
    const subtitle = String((isV2 ? r[13] : r[12]) || '');
    const category = refineCategory(baseCategory, name, subtitle);
    const q = city !== 'Germany' ? `${name} ${city} Germany` : `${name} Germany`;

    return {
      id,
      name,
      subtitle,
      category,
      region,
      state: 'Germany',
      city,
      lat,
      lng,
      // Zero out prototype benchmark numbers so every ★ shown on Fernweh is 100% real (live Google Places or Fernweh Community)
      rating: 0,
      reviewCount: 0,
      isCuratedHighlight: rawCuratedFlag,
      wikiSitelinks,
      wikiViews,
      source: rawCuratedFlag ? 'curated' : 'wikidata',
      weather: inferWeatherMode(category),
      durationHours: 2,
      priceTier: 'low',
      bestSeason: 'Year-round',
      bestTime: 'Daytime',
      vibes: [],
      description: subtitle,
      dateTip: '',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      photoUrl,
      thumbUrl,
      photoUrls,
      wikipediaTag: wikiTitle ? `de:${wikiTitle}` : undefined,
      reviews: [],
    };
  });
}

export async function loadGermanyAtlas(): Promise<Spot[]> {
  try {
    const resp = await fetch('./atlas.json');
    if (resp.ok) {
      const data = await resp.json();
      if (data && Array.isArray(data.rows)) {
        return decodeCompactAtlas(data as CompactAtlasPayload);
      }
    }
  } catch {
    // fall through to API
  }

  const fallback = await fetch('/api/spots');
  const json = await fallback.json();
  return Array.isArray(json.spots) ? (json.spots as Spot[]) : [];
}
