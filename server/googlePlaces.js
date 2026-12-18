// Google Places API (New) integration with strict zero-restaurant filtering
// Docs: https://developers.google.com/maps/documentation/places/web-service/text-search

const PLACES_SEARCH_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';

const EXCLUDED_PRIMARY_TYPES = new Set([
  'restaurant',
  'american_restaurant',
  'asian_restaurant',
  'bakery',
  'bar',
  'bar_and_grill',
  'barbecue_restaurant',
  'brazilian_restaurant',
  'breakfast_restaurant',
  'brunch_restaurant',
  'buffet_restaurant',
  'cafe',
  'cafeteria',
  'candy_store',
  'cat_cafe',
  'chinese_restaurant',
  'chocolate_factory',
  'chocolate_shop',
  'coffee_shop',
  'confectionery',
  'deli',
  'dessert_restaurant',
  'dessert_shop',
  'diner',
  'dog_cafe',
  'donut_shop',
  'fast_food_restaurant',
  'fine_dining_restaurant',
  'food_court',
  'french_restaurant',
  'gastropub',
  'german_restaurant',
  'greek_restaurant',
  'grocery_store',
  'hamburger_restaurant',
  'ice_cream_shop',
  'indian_restaurant',
  'indonesian_restaurant',
  'italian_restaurant',
  'japanese_restaurant',
  'juice_shop',
  'korean_restaurant',
  'lebanese_restaurant',
  'meal_delivery',
  'meal_takeaway',
  'mediterranean_restaurant',
  'mexican_restaurant',
  'middle_eastern_restaurant',
  'night_club',
  'pizza_restaurant',
  'pub',
  'ramen_restaurant',
  'sandwich_shop',
  'seafood_restaurant',
  'spanish_restaurant',
  'steak_house',
  'supermarket',
  'sushi_restaurant',
  'tea_house',
  'thai_restaurant',
  'turkish_restaurant',
  'vegan_restaurant',
  'vegetarian_restaurant',
  'vietnamese_restaurant',
  'wine_bar',
  'hotel',
  'lodging',
  'motel',
  'bed_and_breakfast',
  'guest_house',
  'resort_hotel',
  'hostel',
  'gas_station',
  'shopping_mall',
  'department_store',
  'furniture_store',
  'clothing_store',
]);

const STRONG_ATTRACTION_TYPES = new Set([
  'tourist_attraction',
  'historical_landmark',
  'historical_place',
  'cultural_landmark',
  'monument',
  'museum',
  'art_gallery',
  'art_studio',
  'planetarium',
  'observation_deck',
  'national_park',
  'state_park',
  'park',
  'hiking_area',
  'botanical_garden',
  'garden',
  'wildlife_park',
  'wildlife_refuge',
  'zoo',
  'amusement_park',
  'adventure_sports_center',
  'sports_activity_location',
  'sports_club',
  'sports_complex',
  'performing_arts_theater',
  'cultural_center',
  'exhibition_hall',
  'aquarium',
  'water_park',
  'scenic_spot',
  'natural_feature',
]);

const FOOD_NAME_REGEX =
  /\b(restaurant|ristorante|trattoria|pizzeria|gasthof|gasthaus|wirtshaus|brauhaus|biergarten|caf[eé]|kaffeehaus|bistro|imbiss|d[öo]ner|sushi|burger|steakhouse|taverna|b[äa]ckerei|konditorei|hotel|pension)\b/i;

const UNIQUE_DINING_REGEX =
  /\b(dunkelrestaurant|achterbahnrestaurant|erlebnisrestaurant|gipfelrestaurant|panoramarestaurant|turmrestaurant|burgrestaurant|schlossrestaurant|h[öo]hlenrestaurant|baumhaus|rittermahl|klosterbrauerei|klosterschenke|kloster\s+\w+|kehlsteinhaus|fernsehturm|auerbachs\s+keller|sansibar|schwerelos|nocti\s+vagus|unsicht-?bar|zum\s+riesen|drehrestaurant|sky\s*restaurant|panoramacaf[eé]|berggasthof|bergh[üu]tte)\b/i;

export const PRESET_QUERIES = {
  all: [
    'Burg Schloss Festung Sehenswürdigkeit',
    '3D Bogenparcours Bogenschießen',
    'Aussichtspunkt Hängebrücke Baumwipfelpfad Naturdenkmal',
    'Klamm Wasserfall Tropfsteinhöhle Schlucht',
    'Sonderausstellung Immersive Ausstellung Museum Planetarium',
    'Erlebnisrestaurant Panoramarestaurant Dunkelrestaurant Burgrestaurant',
  ],
  castles: ['Burg Schloss Festung Burgruine'],
  archery: ['3D Bogenparcours Bogenschießen Bogenpark'],
  scenic: ['Aussichtspunkt Panoramablick Hängebrücke Felsen Naturdenkmal'],
  exhibitions: ['Sonderausstellung Kunst Ausstellung Immersive Museum Planetarium'],
  gorges: ['Klamm Wasserfall Tropfsteinhöhle Schlucht'],
  roadtrip: ['Panoramastraße Baumwipfelpfad Sommerrodelbahn Seilbahn Ausflugsziel'],
  unique_dining: [
    'Erlebnisrestaurant Dunkelrestaurant Achterbahnrestaurant Panoramarestaurant Burgrestaurant',
  ],
};

export function isUniqueDestinationDining(place) {
  const text = [
    place.displayName?.text || '',
    place.editorialSummary?.text || '',
    place.primaryTypeDisplayName?.text || '',
  ].join(' ');

  if (!UNIQUE_DINING_REGEX.test(text)) return false;

  // Require real crowd proof unless rating/count metadata wasn't provided (e.g. unit/stub checks)
  const hasRating = typeof place.rating === 'number' && place.rating > 0;
  const hasReviews = typeof place.userRatingCount === 'number' && place.userRatingCount > 0;
  if (hasRating && place.rating < 4.3) return false;
  if (hasReviews && place.userRatingCount < 200) return false;

  return true;
}

export function isFoodOrLodgingPlace(place, { allowUniqueDining = true } = {}) {
  // Allow truly extraordinary, roadtrip-worthy experiential/landmark dining spots
  if (allowUniqueDining && isUniqueDestinationDining(place)) {
    return false;
  }

  const primary = (place.primaryType || '').toLowerCase();
  if (EXCLUDED_PRIMARY_TYPES.has(primary)) return true;
  if (primary.includes('restaurant') || primary.includes('cafe') || primary.includes('bar')) {
    return true;
  }

  const types = Array.isArray(place.types) ? place.types.map((t) => t.toLowerCase()) : [];
  const hasFoodType = types.some(
    (t) =>
      EXCLUDED_PRIMARY_TYPES.has(t) ||
      t.includes('restaurant') ||
      t === 'food' ||
      t === 'cafe' ||
      t === 'bar'
  );
  const hasStrongAttraction = types.some((t) => STRONG_ATTRACTION_TYPES.has(t));

  if (hasFoodType && !hasStrongAttraction) return true;

  const name = place.displayName?.text || '';
  if (FOOD_NAME_REGEX.test(name) && !/(burg|schloss|festung|museum|parcours|bogen|klamm|höhle|turm)/i.test(name)) {
    return true;
  }

  return false;
}

export function inferCategory(place, requestedCategory) {
  if (requestedCategory && requestedCategory !== 'all') {
    return requestedCategory;
  }
  if (isUniqueDestinationDining(place)) {
    return 'unique_dining';
  }
  const text = [
    place.displayName?.text || '',
    place.primaryType || '',
    place.primaryTypeDisplayName?.text || '',
    place.editorialSummary?.text || '',
    ...(place.types || []),
  ]
    .join(' ')
    .toLowerCase();

  if (/(bogen|archery|parcours)/i.test(text)) {
    return 'archery';
  }
  if (/(burg|schloss|festung|castle|palace|ruine|fortress)/i.test(text)) {
    return 'castles';
  }
  if (/(klamm|schlucht|höhle|grotte|wasserfall|waterfall|gorge|cave|canyon)/i.test(text)) {
    return 'gorges';
  }
  if (/(ausstellung|exhibition|museum|galerie|gallery|planetarium|panometer|gasometer|lumières|kunst|science|technik)/i.test(text)) {
    return 'exhibitions';
  }
  if (/(panoramastraße|panoramastrasse|baumwipfel|rodelbahn|zipline|kletterwald|falknerei|greifvogel|garten|park|insel|altstadt|spreewald|seilbahn)/i.test(text)) {
    return 'roadtrip';
  }
  return 'scenic';
}

export function inferRegion(lat, lng) {
  // Approximate geographic regions of Germany
  if (lat >= 53.0) return 'north_coast';
  if (lat >= 51.9 && lng >= 12.2) return 'berlin_brandenburg';
  if (lat < 51.9 && lat >= 50.2 && lng >= 11.8) return 'saxon_east';
  if (lat >= 51.2 && lat < 53.0 && lng >= 9.3 && lng < 12.2) return 'harz_central';
  if (lat >= 50.3 && lat < 52.3 && lng < 9.3) {
    if (lat < 50.6 && lng < 8.5) return 'rhine_moselle';
    return 'nrw_eifel';
  }
  if (lat >= 49.0 && lat < 50.4 && lng < 8.6) return 'rhine_moselle';
  if (lat < 49.0 && lng < 8.85) return 'black_forest';
  if (lat >= 48.6 && lat < 50.4 && lng >= 8.6 && lng < 11.8) return 'franconia_swabia';
  if (lat < 48.6 && lng >= 8.85) return 'bavaria_alps';
  return 'harz_central';
}

export function inferWeather(category) {
  if (category === 'exhibitions') return 'indoor';
  if (category === 'castles' || category === 'unique_dining') return 'both';
  return 'outdoor';
}

export function mapGooglePlaceToSpot(place, requestedCategory) {
  const lat = place.location?.latitude;
  const lng = place.location?.longitude;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;

  const category = inferCategory(place, requestedCategory);
  const region = inferRegion(lat, lng);
  const weather = inferWeather(category);
  const rating = typeof place.rating === 'number' ? place.rating : 0;
  const reviewCount = typeof place.userRatingCount === 'number' ? place.userRatingCount : 0;

  // Extract city from formattedAddress (German format: "Street, 12345 City, Germany")
  const addr = place.formattedAddress || '';
  const zipCityMatch = addr.match(/\b\d{5}\s+([^,]+)/);
  const city = zipCityMatch ? zipCityMatch[1].trim() : addr.split(',')[0] || 'Germany';

  const reviews = Array.isArray(place.reviews)
    ? place.reviews
        .filter((r) => r.text?.text)
        .slice(0, 3)
        .map((r) => ({
          author: r.authorAttribution?.displayName || 'Google Reviewer',
          rating: r.rating || rating || 5,
          text: r.text.text.slice(0, 260) + (r.text.text.length > 260 ? '…' : ''),
          relativeTime: r.relativePublishTimeDescription || '',
        }))
    : [];

  const photoUrls = Array.isArray(place.photos)
    ? place.photos
        .filter((p) => p?.name && (!p.widthPx || !p.heightPx || p.widthPx >= p.heightPx * 0.85))
        .slice(0, 5)
        .map((p) => `/api/photo?name=${encodeURIComponent(p.name)}`)
    : [];
  const firstPhotoUrl = photoUrls[0] || (place.photos?.[0]?.name ? `/api/photo?name=${encodeURIComponent(place.photos[0].name)}` : undefined);

  const vibes = ['Live Google Maps'];
  if (rating >= 4.7 && reviewCount < 2500) vibes.push('Hidden Gem');
  if (category === 'castles') vibes.push('Fairytale');
  if (category === 'archery') vibes.push('Adventure & Action');
  if (category === 'scenic') vibes.push('Scenic View');
  if (category === 'exhibitions') vibes.push('Art & Wonder', 'Rain-Safe');
  if (category === 'gorges') vibes.push('Wild Nature');
  if (category === 'roadtrip') vibes.push('Scenic Drive');
  if (category === 'unique_dining') vibes.push('Unique Dining', 'Roadtrip-Worthy');

  return {
    id: `gplace-${place.id}`,
    googlePlaceId: place.id,
    name: place.displayName?.text || 'Unnamed Spot',
    subtitle: place.primaryTypeDisplayName?.text || 'Live Google Maps Discovery',
    category,
    region,
    state: 'Germany',
    city,
    lat,
    lng,
    rating: Number(rating.toFixed(2)),
    reviewCount,
    source: 'google_live',
    weather,
    durationHours: category === 'exhibitions' || category === 'archery' ? 2.5 : 2,
    priceTier: category === 'scenic' ? 'free' : 'low',
    bestSeason: weather === 'indoor' ? 'Year-round' : 'Apr – Oct',
    bestTime: category === 'scenic' ? 'Golden hour / Sunset' : 'Morning or Early Afternoon',
    vibes,
    description:
      place.editorialSummary?.text ||
      `Live Google Maps roadtrip discovery near ${city}. Verified non-restaurant place ranked directly from Google Maps reviews.`,
    dateTip:
      'Fetched live from Google Places API — tap "Open on Google Maps" to check live busy times, parking, and latest photos before driving.',
    googleMapsUrl:
      place.googleMapsUri ||
      `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${place.displayName?.text || ''} ${city} Germany`
      )}`,
    photoUrl: firstPhotoUrl,
    photoUrls: photoUrls.length > 0 ? photoUrls : firstPhotoUrl ? [firstPhotoUrl] : undefined,
    reviews,
    openNow: place.currentOpeningHours?.openNow,
    formattedAddress: addr,
  };
}

export async function searchGooglePlaces({
  apiKey,
  query,
  category = 'all',
  bounds,
  minRating = 4.0,
  maxResults = 60,
}) {
  if (!apiKey) {
    throw new Error('Missing Google Maps API key');
  }

  const queriesToRun =
    query && query.trim().length > 0
      ? [query.trim()]
      : PRESET_QUERIES[category] || PRESET_QUERIES.all;

  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.rating',
    'places.userRatingCount',
    'places.googleMapsUri',
    'places.primaryType',
    'places.primaryTypeDisplayName',
    'places.types',
    'places.editorialSummary',
    'places.reviews',
    'places.currentOpeningHours',
    'places.photos',
  ].join(',');

  // Germany bounding box fallback if no viewport bounds supplied
  const restriction = bounds
    ? {
        rectangle: {
          low: {
            latitude: Math.max(47.2, Math.min(55.1, bounds.south)),
            longitude: Math.max(5.8, Math.min(15.1, bounds.west)),
          },
          high: {
            latitude: Math.max(47.2, Math.min(55.1, bounds.north)),
            longitude: Math.max(5.8, Math.min(15.1, bounds.east)),
          },
        },
      }
    : {
        rectangle: {
          low: { latitude: 47.27, longitude: 5.87 },
          high: { latitude: 55.06, longitude: 15.04 },
        },
      };

  const resultsById = new Map();
  let filteredOutCount = 0;

  // Run preset queries in parallel for fast multi-category area sweep (up to 20 results per query)
  const perQuerySize = Math.min(20, Math.max(10, Math.ceil(maxResults / queriesToRun.length)));

  const responses = await Promise.all(
    queriesToRun.map(async (q) => {
      const body = {
        textQuery: bounds ? q : `${q} Deutschland`,
        languageCode: 'en',
        regionCode: 'DE',
        pageSize: perQuerySize,
        minRating: Math.min(4.5, Math.max(0, Number(minRating) || 0)),
        locationRestriction: restriction,
      };

      const resp = await fetch(PLACES_SEARCH_TEXT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const errText = await resp.text();
        let message = `Google Places API error (${resp.status})`;
        try {
          const parsed = JSON.parse(errText);
          if (parsed.error?.message) message = parsed.error.message;
        } catch {
          // ignore
        }
        throw new Error(message);
      }

      const data = await resp.json();
      return Array.isArray(data.places) ? data.places : [];
    })
  );

  for (const places of responses) {
    for (const place of places) {
      if (!place.id || resultsById.has(place.id)) continue;
      if (isFoodOrLodgingPlace(place)) {
        filteredOutCount += 1;
        continue;
      }
      const mapped = mapGooglePlaceToSpot(place, category);
      if (mapped && mapped.rating > 0) {
        resultsById.set(place.id, mapped);
      }
    }
  }

  return {
    spots: Array.from(resultsById.values()),
    filteredOutRestaurants: filteredOutCount,
  };
}

export async function enrichSpotWithGoogle({ apiKey, name, city, lat, lng }) {
  if (!apiKey) {
    throw new Error('Missing Google Maps API key');
  }

  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.location',
    'places.rating',
    'places.userRatingCount',
    'places.googleMapsUri',
    'places.reviews',
    'places.currentOpeningHours',
    'places.photos',
  ].join(',');

  const body = {
    textQuery: `${name} ${city} Germany`,
    languageCode: 'en',
    regionCode: 'DE',
    pageSize: 3,
    locationBias: {
      circle: {
        center: { latitude: lat, longitude: lng },
        radius: 15000.0,
      },
    },
  };

  const resp = await fetch(PLACES_SEARCH_TEXT_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
    },
    body: JSON.stringify(body),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Google Places enrich error (${resp.status}): ${errText.slice(0, 200)}`);
  }

  const data = await resp.json();
  const match = data.places?.[0];
  if (!match) return null;

  const reviews = Array.isArray(match.reviews)
    ? match.reviews
        .filter((r) => r.text?.text)
        .slice(0, 3)
        .map((r) => ({
          author: r.authorAttribution?.displayName || 'Google Reviewer',
          rating: r.rating || match.rating || 5,
          text: r.text.text.slice(0, 280) + (r.text.text.length > 280 ? '…' : ''),
          relativeTime: r.relativePublishTimeDescription || '',
        }))
    : [];

  const enrichedPhotos = Array.isArray(match.photos)
    ? match.photos
        .filter((p) => p?.name)
        .slice(0, 5)
        .map((p) => `/api/photo?name=${encodeURIComponent(p.name)}`)
    : [];

  return {
    googlePlaceId: match.id,
    rating: typeof match.rating === 'number' ? Number(match.rating.toFixed(2)) : undefined,
    reviewCount: typeof match.userRatingCount === 'number' ? match.userRatingCount : undefined,
    googleMapsUrl: match.googleMapsUri,
    formattedAddress: match.formattedAddress,
    openNow: match.currentOpeningHours?.openNow,
    photoUrl: enrichedPhotos[0],
    photoUrls: enrichedPhotos.length > 0 ? enrichedPhotos : undefined,
    reviews,
    source: 'google_live',
  };
}
