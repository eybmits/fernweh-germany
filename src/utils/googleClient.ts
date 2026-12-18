// Client-side Google Places API (New) helper — used transparently as a fallback
// when the local Node backend runs without outbound internet (e.g. sandboxed preview),
// and mirrors the exact same ordinary-restaurant blocker & unique-dining exception.

import type { CategoryId, MapBounds, RegionId, Spot } from '../types';

const PLACES_SEARCH_URL = 'https://places.googleapis.com/v1/places:searchText';

const EXCLUDED_PRIMARY = new Set([
  'restaurant',
  'american_restaurant',
  'asian_restaurant',
  'bakery',
  'bar',
  'barbecue_restaurant',
  'breakfast_restaurant',
  'brunch_restaurant',
  'cafe',
  'coffee_shop',
  'fast_food_restaurant',
  'german_restaurant',
  'greek_restaurant',
  'grocery_store',
  'hamburger_restaurant',
  'ice_cream_shop',
  'indian_restaurant',
  'italian_restaurant',
  'japanese_restaurant',
  'meal_delivery',
  'meal_takeaway',
  'night_club',
  'pizza_restaurant',
  'pub',
  'steak_house',
  'supermarket',
  'sushi_restaurant',
  'turkish_restaurant',
  'wine_bar',
  'hotel',
  'lodging',
  'motel',
  'bed_and_breakfast',
  'guest_house',
  'hostel',
  'gas_station',
  'shopping_mall',
]);

const UNIQUE_DINING_RE =
  /\b(dunkelrestaurant|achterbahnrestaurant|erlebnisrestaurant|gipfelrestaurant|panoramarestaurant|turmrestaurant|burgrestaurant|schlossrestaurant|h[öo]hlenrestaurant|baumhaus|rittermahl|klosterbrauerei|klosterschenke|kehlsteinhaus|fernsehturm|berggasthof|bergh[üu]tte)\b/i;

const QUERIES: Record<CategoryId | 'all', string[]> = {
  all: [
    'Burg Schloss Festung Sehenswürdigkeit',
    'Aussichtspunkt Aussichtsturm Naturdenkmal',
    '3D Bogenparcours Bogenschießen Kletterwald Sommerrodelbahn',
    'Klamm Wasserfall Höhle Wildpark Therme',
    'Sonderausstellung Museum Planetarium',
  ],
  castles: ['Burg Schloss Festung'],
  ruins: ['Burgruine Schlossruine Ruine'],
  lakes: ['See Insel Kliff Strand Maar Talsperre'],
  scenic: ['Aussichtspunkt Aussichtsturm Naturdenkmal Brücke'],
  gorges: ['Klamm Wasserfall Schlucht'],
  caves_mines: ['Salzbergwerk Besucherbergwerk Tropfsteinhöhle Schauhöhle'],
  old_towns: ['Altstadt Fachwerkstadt historischer Marktplatz'],
  wineries: ['Weingut Destillerie Brennerei Klosterbrauerei'],
  theme_parks: ['Freizeitpark Erlebnispark Baumwipfelpfad Sommerrodelbahn Kletterwald'],
  tech_science: ['Technikmuseum Planetarium Automuseum Erlebniswelt'],
  archery: ['3D Bogenparcours Bogenschießen Bogenpark'],
  exhibitions: ['Sonderausstellung Museum Galerie Planetarium'],
  gardens: ['Botanischer Garten Schlosspark Kurpark Park'],
  wildlife: ['Wildpark Wildgehege Falknerei Adlerwarte Zoo Aquarium'],
  monasteries: ['Kloster Abtei Stiftskirche'],
  spas: ['Therme Thermalbad Wellness Spa Sauna'],
  roadtrip: ['Panoramastraße Baumwipfelpfad Sommerrodelbahn Hängebrücke'],
  unique_dining: ['Erlebnisrestaurant Panoramarestaurant Burgrestaurant Klosterbrauerei'],
};

function inferRegion(lat: number, lng: number): Exclude<RegionId, 'all'> {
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

interface GoogleRawPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  googleMapsUri?: string;
  primaryType?: string;
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  editorialSummary?: { text?: string };
  photos?: Array<{ name?: string; widthPx?: number; heightPx?: number }>;
}

function isBlockedFood(p: GoogleRawPlace): boolean {
  const name = p.displayName?.text || '';
  const summary = p.editorialSummary?.text || '';
  if (UNIQUE_DINING_RE.test(`${name} ${summary}`) && (p.rating || 0) >= 4.3 && (p.userRatingCount || 0) >= 150) {
    return false;
  }
  const primary = (p.primaryType || '').toLowerCase();
  if (EXCLUDED_PRIMARY.has(primary) || primary.includes('restaurant') || primary.includes('cafe') || primary.includes('bar')) {
    return true;
  }
  return false;
}

function inferCategory(p: GoogleRawPlace, reqCat: CategoryId | 'all'): CategoryId {
  if (reqCat !== 'all') return reqCat;
  const text = `${p.displayName?.text || ''} ${p.primaryType || ''} ${(p.types || []).join(' ')}`.toLowerCase();
  if (UNIQUE_DINING_RE.test(text)) return 'unique_dining';
  if (/(bogen|archery|parcours)/i.test(text)) return 'archery';
  if (/(burg|schloss|festung|kloster|castle|palace)/i.test(text)) return 'castles';
  if (/(klamm|höhle|grotte|wasserfall|schlucht|bergwerk)/i.test(text)) return 'gorges';
  if (/(museum|ausstellung|galerie|planetarium)/i.test(text)) return 'exhibitions';
  if (/(wildpark|zoo|therme|baumwipfel|rodelbahn|freizeitpark|park)/i.test(text)) return 'roadtrip';
  return 'scenic';
}

export async function searchGooglePlacesDirectBrowser({
  apiKey,
  category,
  bounds,
  minRating = 4.2,
}: {
  apiKey: string;
  category: CategoryId | 'all';
  bounds: MapBounds;
  minRating?: number;
}): Promise<Spot[]> {
  const queries = QUERIES[category] || QUERIES.all;
  const fieldMask =
    'places.id,places.displayName,places.formattedAddress,places.location,places.rating,places.userRatingCount,places.googleMapsUri,places.primaryType,places.primaryTypeDisplayName,places.types,places.editorialSummary,places.photos';

  const restriction = {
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
  };

  const results = new Map<string, Spot>();

  const batches = await Promise.all(
    queries.map(async (q) => {
      const resp = await fetch(PLACES_SEARCH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify({
          textQuery: q,
          languageCode: 'de',
          regionCode: 'DE',
          pageSize: 20,
          minRating,
          locationRestriction: restriction,
        }),
      });
      if (!resp.ok) {
        const txt = await resp.text();
        let msg = `Google Places error (${resp.status})`;
        try {
          const parsed = JSON.parse(txt);
          if (parsed.error?.message) msg = parsed.error.message;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }
      const data = await resp.json();
      return (Array.isArray(data.places) ? data.places : []) as GoogleRawPlace[];
    })
  );

  for (const list of batches) {
    for (const p of list) {
      if (!p.id || results.has(p.id) || isBlockedFood(p)) continue;
      const lat = p.location?.latitude;
      const lng = p.location?.longitude;
      if (typeof lat !== 'number' || typeof lng !== 'number') continue;
      const rating = typeof p.rating === 'number' ? Number(p.rating.toFixed(1)) : 0;
      if (rating < minRating) continue;

      const addr = p.formattedAddress || '';
      const zipCity = addr.match(/\b\d{5}\s+([^,]+)/);
      const city = zipCity ? zipCity[1].trim() : addr.split(',')[0] || 'Germany';
      const cat = inferCategory(p, category);

      const photoUrls = (p.photos || [])
        .filter((ph) => ph.name && (!ph.widthPx || !ph.heightPx || ph.widthPx >= ph.heightPx * 0.85))
        .slice(0, 5)
        .map(
          (ph) =>
            `https://places.googleapis.com/v1/${ph.name}/media?maxWidthPx=1400&key=${encodeURIComponent(
              apiKey
            )}`
        );

      results.set(p.id, {
        id: `gplace-${p.id}`,
        googlePlaceId: p.id,
        name: p.displayName?.text || 'Unnamed Place',
        subtitle: p.primaryTypeDisplayName?.text || 'Google Maps Highlight',
        category: cat,
        region: inferRegion(lat, lng),
        state: 'Germany',
        city,
        lat,
        lng,
        rating,
        reviewCount: p.userRatingCount || 0,
        source: 'google_live',
        weather: cat === 'exhibitions' ? 'indoor' : 'outdoor',
        durationHours: 2,
        priceTier: 'low',
        bestSeason: 'Year-round',
        bestTime: 'Daytime',
        vibes: ['Google Maps'],
        description: p.editorialSummary?.text || `Top-rated Google Maps spot near ${city}.`,
        dateTip: 'Live Google Maps discovery — open in Google Maps for hours and latest photos.',
        googleMapsUrl:
          p.googleMapsUri ||
          `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${p.displayName?.text || ''} ${city} Germany`
          )}`,
        photoUrl: photoUrls[0],
        photoUrls: photoUrls.length > 0 ? photoUrls : undefined,
        reviews: [],
      });
    }
  }

  return Array.from(results.values());
}
