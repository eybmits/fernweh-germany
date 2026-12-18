import type { AreaSelection, CategoryId, MapBounds, PhotoAttribution, Spot } from '../types';
import type { Lang } from '../i18n';
import { isSpotInArea } from './ranking';
import { GOOGLE_MAPS_ATTRIBUTION_IDS } from './googleMapsConfig';

// Strict minimal fields requested from Places API (New) — never persist ratings/photos to disk.
// Doc reference: https://developers.google.com/maps/documentation/javascript/place-class-data-fields?utm_campaign=gmp_git_agentskills_v1
export const LIVE_PLACE_FIELDS = [
  'id',
  'displayName',
  'location',
  'rating',
  'userRatingCount',
  'photos',
  'googleMapsURI',
  'primaryType',
  'primaryTypeDisplayName',
  'formattedAddress',
  'types',
] as const;

const GERMANY_BOUNDS_LITERAL: MapBounds = {
  south: 47.27,
  west: 5.86,
  north: 55.05,
  east: 15.04,
};

// Primary types used for Places API (New) Nearby Search when browsing "All" within <= 50 km
const ALL_NEARBY_PRIMARY_TYPES = [
  'tourist_attraction',
  'historical_landmark',
  'national_park',
  'museum',
  'spa',
  'amusement_park',
  'zoo',
  'aquarium',
  'botanical_garden',
  'winery',
  'hiking_area',
  'observation_deck',
];

// Exclude everyday errands / lodging / ordinary fast food unless explicitly searched
const EXCLUDED_GENERIC_TYPES = new Set([
  'gas_station',
  'supermarket',
  'grocery_store',
  'convenience_store',
  'fast_food_restaurant',
  'lodging',
  'hotel',
  'motel',
  'car_dealer',
  'car_repair',
  'bank',
  'atm',
  'pharmacy',
  'hospital',
  'parking',
]);

const CATEGORY_TEXT_QUERIES: Record<Lang, Record<CategoryId | 'all', string>> = {
  de: {
    all: 'schönste Sehenswürdigkeiten Burgen Seen Natur Ausflugsziele',
    castles: 'Burg Schloss Palast Festung',
    lakes: 'See Bergsee Insel Küste Strand',
    scenic: 'Aussichtspunkt Gipfel Panorama Felsen',
    gorges: 'Klamm Schlucht Höhle Salzbergwerk Besucherbergwerk',
    unique_dining: 'Destillerie Brennerei Weingut historische Brauerei Erlebnisrestaurant',
    roadtrip: 'Panoramastraße Hängebrücke Freizeitpark Bergbahn Sommerrodelbahn',
    exhibitions: 'Museum Sonderausstellung Technikmuseum Planetarium Oper',
    spas: 'Therme Thermalbad Spa Wellness',
    archery: '3D Bogenparcours Bogenschießen',
    wildlife: 'Wildpark Zoo Falknerei Aquarium Tierpark',
    gardens: 'Schlosspark Botanischer Garten Landschaftspark',
    monasteries: 'Kloster Abtei Stift Wallfahrtskirche',
    ruins: 'Burgruine Schlossruine',
  },
  en: {
    all: 'top landmarks castles alpine lakes scenic attractions Germany',
    castles: 'castle palace fortress',
    lakes: 'lake alpine lake island coast',
    scenic: 'scenic viewpoint mountain peak panorama',
    gorges: 'gorge canyon cave salt mine',
    unique_dining: 'distillery winery historic brewery destination restaurant',
    roadtrip: 'scenic drive suspension bridge theme park mountain railway',
    exhibitions: 'museum exhibition technology museum planetarium opera',
    spas: 'thermal spa therme wellness',
    archery: '3D archery range Bogenschießen',
    wildlife: 'wildlife park zoo falconry aquarium',
    gardens: 'botanical garden palace garden park',
    monasteries: 'monastery abbey',
    ruins: 'castle ruins medieval ruins',
  },
};

function inferCategoryFromPlace(
  place: google.maps.places.Place,
  fallbackCategory: CategoryId | 'all'
): CategoryId {
  if (fallbackCategory !== 'all') return fallbackCategory;
  const hay = `${place.displayName || ''} ${place.primaryType || ''} ${
    place.primaryTypeDisplayName || ''
  } ${(place.types || []).join(' ')}`.toLowerCase();

  if (/bogen|archery/.test(hay)) return 'archery';
  if (/ruine|ruins/.test(hay)) return 'ruins';
  if (/schloss|burg|festung|castle|palace|fortress/.test(hay)) return 'castles';
  if (/klamm|schlucht|höhle|hoehle|bergwerk|salz|cave|gorge|canyon|mine/.test(hay)) return 'gorges';
  if (/therme|thermal|spa|sauna|wellness/.test(hay)) return 'spas';
  if (/kloster|abtei|stift|monastery|abbey/.test(hay)) return 'monasteries';
  if (/zoo|wildpark|tierpark|aquarium|falkner|wildlife/.test(hay)) return 'wildlife';
  if (/botanisch|schlosspark|garten|garden/.test(hay)) return 'gardens';
  if (/destillerie|brennerei|weingut|brauerei|winery|brewery|distillery|restaurant|gaststätte/.test(hay))
    return 'unique_dining';
  if (/museum|ausstellung|oper|planetarium|gallery|exhibition/.test(hay)) return 'exhibitions';
  if (/see|insel|küste|strand|wasserfall|lake|island|beach|waterfall/.test(hay)) return 'lakes';
  if (/freizeitpark|brücke|bahn|rodel|amusement_park|roller/.test(hay)) return 'roadtrip';
  return 'scenic';
}

function extractCity(formattedAddress?: string | null): string {
  if (!formattedAddress) return 'Deutschland';
  const parts = formattedAddress
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  // German addresses look like: "Neuschwansteinstraße 20, 87645 Schwangau, Deutschland"
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i];
    if (/^(germany|deutschland)$/i.test(part)) continue;
    const cleaned = part.replace(/^\d{4,5}\s+/, '').trim();
    if (cleaned && !/^\d+$/.test(cleaned)) return cleaned;
  }
  return 'Deutschland';
}

function isWithinGermanyEnvelope(lat: number, lng: number): boolean {
  return (
    lat >= GERMANY_BOUNDS_LITERAL.south - 0.15 &&
    lat <= GERMANY_BOUNDS_LITERAL.north + 0.15 &&
    lng >= GERMANY_BOUNDS_LITERAL.west - 0.2 &&
    lng <= GERMANY_BOUNDS_LITERAL.east + 0.2
  );
}

export function mapGooglePlaceToSpot(
  place: google.maps.places.Place,
  fallbackCategory: CategoryId | 'all'
): Spot | null {
  const id = place.id;
  const name = place.displayName;
  const loc = place.location;
  const rating = typeof place.rating === 'number' ? place.rating : 0;
  const reviewCount = typeof place.userRatingCount === 'number' ? place.userRatingCount : 0;

  // Strictly require real live Google star ratings so every displayed spot is Google-rated
  if (!id || !name || !loc || rating <= 0 || reviewCount <= 0) return null;

  const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
  const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (!isWithinGermanyEnvelope(lat, lng)) return null;

  const photos = (place.photos || []).slice(0, 6);
  const photoUrls: string[] = [];
  const photoAttributions: Array<PhotoAttribution | null> = [];

  for (const photo of photos) {
    try {
      const hdUri = photo.getURI({ maxWidth: 1400 });
      if (!hdUri) continue;
      photoUrls.push(hdUri);
      const attr = photo.authorAttributions?.[0];
      photoAttributions.push(
        attr?.displayName
          ? { displayName: attr.displayName, uri: attr.uri || null }
          : null
      );
    } catch {
      // skip malformed photo object
    }
  }

  let thumbUrl: string | undefined;
  if (photos[0]) {
    try {
      thumbUrl = photos[0].getURI({ maxWidth: 520 });
    } catch {
      thumbUrl = photoUrls[0];
    }
  }

  const category = inferCategoryFromPlace(place, fallbackCategory);
  const city = extractCity(place.formattedAddress);
  const googleMapsUrl =
    place.googleMapsURI ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}&query_place_id=${encodeURIComponent(id)}`;

  return {
    id,
    googlePlaceId: id,
    name,
    subtitle: place.primaryTypeDisplayName || '',
    category,
    region: 'bavaria_alps',
    state: 'Deutschland',
    city,
    lat,
    lng,
    rating: Number(rating.toFixed(1)),
    reviewCount,
    source: 'google_live',
    weather: category === 'exhibitions' || category === 'spas' ? 'indoor' : 'outdoor',
    durationHours: 2,
    priceTier: 'low',
    bestSeason: 'Ganzjährig',
    bestTime: '',
    vibes: [],
    description: place.formattedAddress || '',
    dateTip: '',
    googleMapsUrl,
    photoUrl: photoUrls[0],
    thumbUrl: thumbUrl || photoUrls[0],
    photoUrls: photoUrls.length > 0 ? photoUrls : undefined,
    photoAttributions: photoAttributions.length > 0 ? photoAttributions : undefined,
    reviews: [],
    formattedAddress: place.formattedAddress || undefined,
  };
}

function circleToBounds(center: [number, number], radiusKm: number): MapBounds {
  const [lat, lng] = center;
  const latDelta = radiusKm / 111.32;
  const lngDelta = radiusKm / (111.32 * Math.max(0.25, Math.cos((lat * Math.PI) / 180)));
  return {
    south: Math.max(GERMANY_BOUNDS_LITERAL.south - 0.1, lat - latDelta),
    north: Math.min(GERMANY_BOUNDS_LITERAL.north + 0.1, lat + latDelta),
    west: Math.max(GERMANY_BOUNDS_LITERAL.west - 0.2, lng - lngDelta),
    east: Math.min(GERMANY_BOUNDS_LITERAL.east + 0.2, lng + lngDelta),
  };
}

function polygonToBounds(points: [number, number][]): MapBounds {
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const [lat, lng] of points) {
    if (lat < south) south = lat;
    if (lat > north) north = lat;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
  }
  return {
    south: Math.max(GERMANY_BOUNDS_LITERAL.south - 0.1, south),
    north: Math.min(GERMANY_BOUNDS_LITERAL.north + 0.1, north),
    west: Math.max(GERMANY_BOUNDS_LITERAL.west - 0.2, west),
    east: Math.min(GERMANY_BOUNDS_LITERAL.east + 0.2, east),
  };
}

function clampToGermanyBounds(bounds: MapBounds | null): MapBounds {
  if (!bounds) return GERMANY_BOUNDS_LITERAL;
  const south = Math.max(GERMANY_BOUNDS_LITERAL.south, bounds.south);
  const north = Math.min(GERMANY_BOUNDS_LITERAL.north, bounds.north);
  const west = Math.max(GERMANY_BOUNDS_LITERAL.west, bounds.west);
  const east = Math.min(GERMANY_BOUNDS_LITERAL.east, bounds.east);
  if (south >= north || west >= east) return GERMANY_BOUNDS_LITERAL;
  return { south, north, west, east };
}

export interface LivePlacesSearchParams {
  placesLib: google.maps.PlacesLibrary;
  lang: Lang;
  category: CategoryId | 'all';
  searchQuery: string;
  areaSelection: AreaSelection | null;
  viewportBounds: MapBounds | null;
}

/**
 * Executes a single quota-efficient live Places API (New) query via the official JS SDK
 * (`Place.searchNearby` or `Place.searchByText`), returning only genuinely Google-rated spots
 * with dynamic photo URIs and mandatory author attributions.
 */
export async function searchLiveGooglePlaces({
  placesLib,
  lang,
  category,
  searchQuery,
  areaSelection,
  viewportBounds,
}: LivePlacesSearchParams): Promise<Spot[]> {
  const { Place, SearchNearbyRankPreference } = placesLib;
  const trimmedQuery = searchQuery.trim();
  const baseCategoryQuery = CATEGORY_TEXT_QUERIES[lang][category];

  let rawPlaces: google.maps.places.Place[] = [];

  // Use Place.searchNearby for clean radius exploration up to 50 km when browsing "All" without text query
  if (
    areaSelection?.type === 'radius' &&
    areaSelection.radiusKm <= 50 &&
    category === 'all' &&
    !trimmedQuery
  ) {
    const request: google.maps.places.SearchNearbyRequest & {
      internalUsageAttributionIds?: string[];
    } = {
      fields: [...LIVE_PLACE_FIELDS],
      locationRestriction: {
        center: { lat: areaSelection.center[0], lng: areaSelection.center[1] },
        radius: Math.min(50000, Math.max(500, areaSelection.radiusKm * 1000)),
      },
      includedPrimaryTypes: ALL_NEARBY_PRIMARY_TYPES,
      maxResultCount: 20,
      rankPreference: SearchNearbyRankPreference.POPULARITY,
      language: lang,
      region: 'DE',
      internalUsageAttributionIds: GOOGLE_MAPS_ATTRIBUTION_IDS,
    };

    const res = await Place.searchNearby(request);
    rawPlaces = res.places || [];
  } else {
    // Use Place.searchByText for Germany-wide discovery, specific categories, drawn polygons, >50 km radii, or custom search
    const textQuery = trimmedQuery
      ? category === 'all'
        ? `${trimmedQuery} Deutschland`
        : `${trimmedQuery} ${baseCategoryQuery}`
      : areaSelection || viewportBounds
        ? baseCategoryQuery
        : `${baseCategoryQuery} Deutschland`;

    const request: google.maps.places.SearchByTextRequest & {
      internalUsageAttributionIds?: string[];
    } = {
      textQuery,
      fields: [...LIVE_PLACE_FIELDS],
      maxResultCount: 20,
      minRating: trimmedQuery ? 3.5 : 4.2,
      language: lang,
      region: 'DE',
      internalUsageAttributionIds: GOOGLE_MAPS_ATTRIBUTION_IDS,
    };

    if (areaSelection?.type === 'radius') {
      request.locationRestriction = circleToBounds(areaSelection.center, areaSelection.radiusKm);
    } else if (areaSelection?.type === 'polygon' && areaSelection.points.length >= 3) {
      request.locationRestriction = polygonToBounds(areaSelection.points);
    } else if (viewportBounds) {
      request.locationRestriction = clampToGermanyBounds(viewportBounds);
    } else {
      request.locationBias = GERMANY_BOUNDS_LITERAL;
    }

    const res = await Place.searchByText(request);
    rawPlaces = res.places || [];
  }

  const seen: Record<string, boolean> = {};
  const mapped: Spot[] = [];

  for (const p of rawPlaces) {
    if (!p.id || seen[p.id]) continue;
    if (
      !trimmedQuery &&
      category !== 'unique_dining' &&
      p.primaryType &&
      EXCLUDED_GENERIC_TYPES.has(p.primaryType)
    ) {
      continue;
    }
    const spot = mapGooglePlaceToSpot(p, category);
    if (!spot) continue;
    if (areaSelection && !isSpotInArea(spot, areaSelection)) continue;
    seen[p.id] = true;
    mapped.push(spot);
  }

  return mapped;
}

/**
 * Re-hydrates saved Google Place IDs at runtime (storing only place_id is permitted indefinitely
 * under Google Maps Platform Terms of Service; ratings/photos are fetched fresh each session).
 */
export async function hydrateSavedPlaceIds(
  placesLib: google.maps.PlacesLibrary,
  placeIds: string[],
  lang: Lang
): Promise<Spot[]> {
  if (placeIds.length === 0) return [];
  const { Place } = placesLib;
  const results = await Promise.allSettled(
    placeIds.slice(0, 25).map(async (id) => {
      const place = new Place({ id, requestedLanguage: lang, requestedRegion: 'DE' });
      await place.fetchFields({ fields: [...LIVE_PLACE_FIELDS] });
      return mapGooglePlaceToSpot(place, 'all');
    })
  );

  const hydrated: Spot[] = [];
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value) {
      hydrated.push(r.value);
    }
  }
  return hydrated;
}
