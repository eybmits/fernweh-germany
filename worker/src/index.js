/**
 * Fernweh — Live Google Places API (New) Proxy (Cloudflare Worker)
 *
 * Security, Cost & ToS Compliance:
 * - Keeps GOOGLE_MAPS_API_KEY hidden on the server as an encrypted Cloudflare Worker Secret.
 * - Never stores or caches Google ratings/reviews (pure pass-through, Cache-Control: no-store).
 * - Uses official Places API (New) REST endpoints (places:searchNearby & places:searchText)
 *   with minimal X-Goog-FieldMask and mandatory X-Goog-Maps-Solution-ID: gmp_git_agentskills_v1.
 * - Enforces a strict CORS origin allowlist + in-isolate daily request ceiling (default 28/day,
 *   paired with a hard daily quota in Google Cloud Console <= 30/day) to stay within Google's
 *   1,000 free Enterprise calls/month tier ($0/month).
 * - Never auto-retries 429 / 403 / 400 responses.
 */

const PLACES_NEARBY_URL = 'https://places.googleapis.com/v1/places:searchNearby';
const PLACES_TEXT_URL = 'https://places.googleapis.com/v1/places:searchText';

// Strict minimal Enterprise field mask (exact 6 fields used; no wildcard, no Atmosphere SKU)
const FIELD_MASK = [
  'places.id',
  'places.displayName',
  'places.location',
  'places.rating',
  'places.userRatingCount',
  'places.googleMapsUri',
].join(',');

const DEFAULT_ALLOWED_ORIGINS = [
  'https://eybmits.github.io',
  'http://localhost:5173',
  'http://localhost:3456',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:3456',
];

// Valid Table A primary types covering Germany's castles, lakes, scenic viewpoints, spas, parks & attractions
// (Excludes generic commercial breweries/garden stores so real landmarks fill all 20 slots)
const ALL_NEARBY_PRIMARY_TYPES = [
  'castle',
  'historical_landmark',
  'historical_place',
  'cultural_landmark',
  'monument',
  'tourist_attraction',
  'scenic_spot',
  'observation_deck',
  'lake',
  'mountain_peak',
  'national_park',
  'nature_preserve',
  'hiking_area',
  'museum',
  'planetarium',
  'spa',
  'water_park',
  'amusement_park',
  'wildlife_park',
  'zoo',
  'aquarium',
  'botanical_garden',
  'winery',
  'vineyard',
];

// Separate per-SKU soft daily guards (Google grants 1,000 free calls/mo EACH for Nearby & Text Search;
// paired with hard 30/day quotas per SKU in Google Cloud Console for $0.00/mo guarantee)
let counterDay = '';
let dailyNearby = 0;
let dailyText = 0;

function getAllowedOrigins(env) {
  if (env.ALLOWED_ORIGINS && typeof env.ALLOWED_ORIGINS === 'string') {
    return env.ALLOWED_ORIGINS.split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return DEFAULT_ALLOWED_ORIGINS;
}

function corsHeaders(origin, allowed) {
  const allowOrigin = origin && allowed.includes(origin) ? origin : allowed[0] || '*';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(data, status, origin, allowed) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      ...corsHeaders(origin, allowed),
    },
  });
}

function isWithinGermany(lat, lng) {
  return lat >= 47.0 && lat <= 55.3 && lng >= 5.5 && lng <= 15.4;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowed = getAllowedOrigins(env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin, allowed) });
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      const today = new Date().toISOString().slice(0, 10);
      const limit = Number(env.DAILY_QUOTA_LIMIT || 28);
      return jsonResponse(
        {
          ok: true,
          configured: Boolean(env.GOOGLE_MAPS_API_KEY),
          day: today,
          nearbyCount: counterDay === today ? dailyNearby : 0,
          textCount: counterDay === today ? dailyText : 0,
          dailyLimitPerSku: limit,
        },
        200,
        origin,
        allowed
      );
    }

    if (url.pathname !== '/places' || request.method !== 'POST') {
      return jsonResponse({ ok: false, error: 'Not found' }, 404, origin, allowed);
    }

    if (origin && !allowed.includes(origin)) {
      return jsonResponse({ ok: false, error: 'Origin not allowed' }, 403, origin, allowed);
    }

    const apiKey = (env.GOOGLE_MAPS_API_KEY || '').trim();
    if (!apiKey) {
      return jsonResponse({ ok: false, error: 'Server API key not configured' }, 503, origin, allowed);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, origin, allowed);
    }

    const mode = body.mode === 'nearby' ? 'nearby' : 'text';
    const languageCode = body.lang === 'en' ? 'en' : 'de';

    // Check per-SKU daily free-tier safeguard (28/day Nearby + 28/day Text = strictly under 1,000 free/mo each)
    const today = new Date().toISOString().slice(0, 10);
    if (counterDay !== today) {
      counterDay = today;
      dailyNearby = 0;
      dailyText = 0;
    }
    const dailyLimit = Math.max(1, Math.min(30, Number(env.DAILY_QUOTA_LIMIT || 28)));
    if ((mode === 'nearby' && dailyNearby >= dailyLimit) || (mode === 'text' && dailyText >= dailyLimit)) {
      return jsonResponse(
        { ok: false, error: 'Daily free-tier limit reached', quotaLimited: true },
        429,
        origin,
        allowed
      );
    }

    let endpoint = PLACES_TEXT_URL;
    let googlePayload;

    if (mode === 'nearby') {
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      const radiusMeters = Math.max(500, Math.min(50000, Number(body.radiusMeters) || 25000));
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || !isWithinGermany(lat, lng)) {
        return jsonResponse({ ok: false, error: 'Coordinates outside Germany' }, 400, origin, allowed);
      }

      endpoint = PLACES_NEARBY_URL;
      googlePayload = {
        includedPrimaryTypes: ALL_NEARBY_PRIMARY_TYPES,
        maxResultCount: 20,
        rankPreference: 'POPULARITY',
        languageCode,
        regionCode: 'DE',
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: radiusMeters,
          },
        },
      };
    } else {
      const textQuery = String(body.textQuery || '').trim().slice(0, 120);
      if (!textQuery) {
        return jsonResponse({ ok: false, error: 'Missing textQuery' }, 400, origin, allowed);
      }

      googlePayload = {
        textQuery,
        pageSize: 20,
        minRating: 3.5,
        languageCode,
        regionCode: 'DE',
      };

      const b = body.bounds;
      if (
        b &&
        Number.isFinite(Number(b.south)) &&
        Number.isFinite(Number(b.west)) &&
        Number.isFinite(Number(b.north)) &&
        Number.isFinite(Number(b.east))
      ) {
        const south = Math.max(47.1, Math.min(55.2, Number(b.south)));
        const north = Math.max(47.1, Math.min(55.2, Number(b.north)));
        const west = Math.max(5.6, Math.min(15.3, Number(b.west)));
        const east = Math.max(5.6, Math.min(15.3, Number(b.east)));
        if (south < north && west < east) {
          const rect = {
            rectangle: {
              low: { latitude: south, longitude: west },
              high: { latitude: north, longitude: east },
            },
          };
          // Places API (New): locationRestriction is for categorical queries only; use locationBias for specific text searches
          if (body.strictBounds === false) {
            googlePayload.locationBias = rect;
          } else {
            googlePayload.locationRestriction = rect;
          }
        }
      }
    }

    if (mode === 'nearby') dailyNearby += 1;
    else dailyText += 1;

    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': FIELD_MASK,
        'X-Goog-Maps-Solution-ID': 'gmp_git_agentskills_v1',
      },
      body: JSON.stringify(googlePayload),
    });

    if (!upstream.ok) {
      // Never auto-retry 429 / 403 / 400 upstream errors
      const status = upstream.status === 429 ? 429 : upstream.status === 403 ? 403 : 502;
      return jsonResponse(
        {
          ok: false,
          error: `Upstream Places API returned HTTP ${upstream.status}`,
          quotaLimited: upstream.status === 429,
        },
        status,
        origin,
        allowed
      );
    }

    const raw = await upstream.json();
    const places = Array.isArray(raw.places)
      ? raw.places
          .filter(
            (p) =>
              p &&
              p.id &&
              p.displayName?.text &&
              p.location &&
              typeof p.rating === 'number' &&
              p.rating > 0 &&
              typeof p.userRatingCount === 'number' &&
              p.userRatingCount > 0
          )
          .map((p) => ({
            id: p.id,
            name: p.displayName.text,
            lat: p.location.latitude,
            lng: p.location.longitude,
            rating: Number(p.rating.toFixed(1)),
            reviewCount: p.userRatingCount,
            googleMapsUri: p.googleMapsUri || null,
          }))
      : [];

    return jsonResponse({ ok: true, places }, 200, origin, allowed);
  },
};
