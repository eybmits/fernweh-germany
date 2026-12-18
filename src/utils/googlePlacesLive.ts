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

// Biggest categories run 2 complementary Place.searchByText queries (up to ~35-40 deduplicated Google-rated places);
// focused categories run 1 targeted query to keep quota usage clean and fast.
const CATEGORY_TEXT_QUERIES: Record<Lang, Record<CategoryId | 'all', string[]>> = {
  de: {
    all: [
      'schönste Burgen Schlösser Altstädte Sehenswürdigkeiten',
      'schönste Seen Klammen Wasserfälle Aussichtspunkte Naturwunder',
    ],
    castles: ['Schloss Palast Residenz', 'Burg Festung Wasserschloss'],
    lakes: ['Bergsee See Stausee', 'Insel Küste Strand Steilküste'],
    old_towns: ['historische Altstadt Fachwerkstadt', 'Marktplatz Fachwerkhäuser Altstadt'],
    scenic: ['Aussichtspunkt Aussichtsturm Skywalk', 'Berggipfel Panorama Felsen'],
    gorges: ['Klamm Schlucht', 'Wasserfall'],
    caves_mines: ['Salzbergwerk Besucherbergwerk Erlebnisbergwerk', 'Tropfsteinhöhle Schauhöhle'],
    wineries: ['Weingut Vinothek', 'Destillerie Brennerei Klosterbrauerei'],
    unique_dining: ['Berghütte Panoramarestaurant Burgrestaurant Erlebnisrestaurant'],
    theme_parks: ['Freizeitpark Erlebnispark', 'Baumwipfelpfad Sommerrodelbahn Kletterwald'],
    tech_science: ['Technikmuseum Automuseum Luftfahrtmuseum', 'Planetarium Erlebniswelt'],
    exhibitions: ['Kunstmuseum Museum Ausstellung', 'Oper Konzerthaus Kultur'],
    spas: ['Therme Thermalbad Spa Saunalandschaft'],
    roadtrip: ['Panoramastraße Hängebrücke Bergbahn Museumsbahn'],
    archery: ['3D Bogenparcours Bogenschießen'],
    wildlife: ['Wildpark Zoo Falknerei Aquarium Tierpark'],
    gardens: ['Schlosspark Botanischer Garten Landschaftspark'],
    monasteries: ['Kloster Abtei Stift Wallfahrtskirche'],
    ruins: ['Burgruine Schlossruine'],
  },
  en: {
    all: [
      'top castles palaces historic old towns landmarks Germany',
      'top alpine lakes gorges waterfalls scenic viewpoints Germany',
    ],
    castles: ['palace royal residence castle', 'medieval castle fortress'],
    lakes: ['alpine lake scenic lake', 'island coast beach chalk cliffs'],
    old_towns: ['historic old town half-timbered', 'medieval town square Germany'],
    scenic: ['scenic viewpoint lookout tower', 'mountain peak panorama rock formation'],
    gorges: ['gorge canyon', 'waterfall'],
    caves_mines: ['salt mine historic mine museum', 'show cave stalactite cave'],
    wineries: ['winery vineyard estate', 'distillery historic monastery brewery'],
    unique_dining: ['mountain hut panorama restaurant castle restaurant unique dining'],
    theme_parks: ['theme park amusement park', 'treetop walk alpine coaster zipline'],
    tech_science: ['technology museum car museum aviation museum', 'planetarium science center'],
    exhibitions: ['art museum exhibition gallery', 'opera house concert hall'],
    spas: ['thermal spa therme sauna wellness'],
    roadtrip: ['scenic mountain road suspension bridge mountain railway'],
    archery: ['3D archery range Bogenschießen'],
    wildlife: ['wildlife park zoo falconry aquarium'],
    gardens: ['botanical garden palace park landscape park'],
    monasteries: ['monastery abbey'],
    ruins: ['castle ruins medieval ruins'],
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
  if (/schloss|burg|festung|residenz|castle|palace|fortress/.test(hay)) return 'castles';
  if (/salzbergwerk|bergwerk|grube|höhle|hoehle|grotte|cave|mine/.test(hay)) return 'caves_mines';
  if (/klamm|schlucht|wasserfall|gorge|canyon|waterfall/.test(hay)) return 'gorges';
  if (/altstadt|fachwerk|marktplatz|old town/.test(hay)) return 'old_towns';
  if (/therme|thermal|spa|sauna|wellness/.test(hay)) return 'spas';
  if (/kloster|abtei|stift|monastery|abbey/.test(hay)) return 'monasteries';
  if (/zoo|wildpark|tierpark|aquarium|falkner|wildlife/.test(hay)) return 'wildlife';
  if (/botanisch|schlosspark|garten|garden/.test(hay)) return 'gardens';
  if (/destillerie|brennerei|weingut|vinothek|brauerei|winery|brewery|distillery/.test(hay))
    return 'wineries';
  if (/restaurant|berghütte|berggasthof|gaststätte|gasthaus/.test(hay)) return 'unique_dining';
  if (/freizeitpark|erlebnispark|baumwipfel|rodelbahn|kletterwald|zipline|amusement_park/.test(hay))
    return 'theme_parks';
  if (/technikmuseum|automuseum|planetarium|miniatur|autostadt|porsche|mercedes|bmw|science/.test(hay))
    return 'tech_science';
  if (/museum|ausstellung|oper|galerie|gallery|exhibition/.test(hay)) return 'exhibitions';
  if (/see|insel|küste|strand|kliff|lake|island|beach/.test(hay)) return 'lakes';
  if (/panoramastraße|hängebrücke|bergbahn|brücke|railway/.test(hay)) return 'roadtrip';
  return 'scenic';
}

function extractCity(formattedAddress?: string | null): string {
  if (!formattedAddress) return 'Deutschland';
  const parts = formattedAddress
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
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
        attr?.displayName ? { displayName: attr.displayName, uri: attr.uri || null } : null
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
    weather:
      category === 'exhibitions' ||
      category === 'spas' ||
      category === 'tech_science' ||
      category === 'caves_mines'
        ? 'indoor'
        : 'outdoor',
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
 * Executes quota-efficient live Places API (New) search via the official JS SDK
 * (`Place.searchNearby` or 1-2 complementary `Place.searchByText` queries for broad categories),
 * returning only genuinely Google-rated spots with dynamic photo URIs and mandatory author attributions.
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
  const baseQueries = CATEGORY_TEXT_QUERIES[lang][category];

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
    const queries = trimmedQuery
      ? [
          category === 'all'
            ? `${trimmedQuery} Deutschland`
            : `${trimmedQuery} ${baseQueries[0]}`,
        ]
      : baseQueries.map((q) => (areaSelection || viewportBounds ? q : `${q} Deutschland`));

    const settled = await Promise.allSettled(
      queries.map((textQuery) => {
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

        return Place.searchByText(request);
      })
    );

    let firstError: unknown = null;
    for (const item of settled) {
      if (item.status === 'fulfilled') {
        rawPlaces.push(...(item.value.places || []));
      } else if (!firstError) {
        firstError = item.reason;
      }
    }

    if (rawPlaces.length === 0 && firstError) {
      throw firstError;
    }
  }

  const seen: Record<string, boolean> = {};
  const mapped: Spot[] = [];

  for (const p of rawPlaces) {
    if (!p.id || seen[p.id]) continue;
    if (
      !trimmedQuery &&
      category !== 'unique_dining' &&
      category !== 'wineries' &&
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
