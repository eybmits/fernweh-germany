import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { CURATED_SPOTS } from './curatedSpots.js';
import { searchGooglePlaces, enrichSpotWithGoogle } from './googlePlaces.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const ATLAS_JSON_PATH = path.join(__dirname, 'germanyAtlas.json');

let ATLAS_SPOTS = CURATED_SPOTS;
try {
  if (fs.existsSync(ATLAS_JSON_PATH)) {
    const parsed = JSON.parse(fs.readFileSync(ATLAS_JSON_PATH, 'utf8'));
    if (Array.isArray(parsed) && parsed.length >= CURATED_SPOTS.length) {
      ATLAS_SPOTS = parsed;
      console.log(`Loaded nationwide Germany atlas: ${ATLAS_SPOTS.length} places`);
    }
  }
} catch (err) {
  console.warn('Could not read germanyAtlas.json, falling back to curated spots:', err.message);
}

// Pre-serialize & pre-gzip the 7,800+ spot payload once at startup so GET /api/spots is instant (<10ms)
const SPOTS_JSON_BUFFER = Buffer.from(
  JSON.stringify({
    spots: ATLAS_SPOTS,
    meta: { total: ATLAS_SPOTS.length, zeroRestaurantsEnforced: true },
  })
);
const SPOTS_GZIP_BUFFER = zlib.gzipSync(SPOTS_JSON_BUFFER, { level: 6 });

const app = express();
const PORT = Number(process.env.PORT) || 3456;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

function resolveApiKey(req) {
  const headerKey = req.headers['x-google-maps-key'];
  if (typeof headerKey === 'string' && headerKey.trim().length > 10) {
    return headerKey.trim();
  }
  const envKey = process.env.GOOGLE_MAPS_API_KEY;
  if (typeof envKey === 'string' && envKey.trim().length > 10) {
    return envKey.trim();
  }
  return null;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    hasServerGoogleKey: Boolean(
      process.env.GOOGLE_MAPS_API_KEY && process.env.GOOGLE_MAPS_API_KEY.trim().length > 10
    ),
    curatedCount: ATLAS_SPOTS.length,
    zeroRestaurantsEnforced: true,
  });
});

app.get('/api/spots', (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (acceptEncoding.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    res.send(SPOTS_GZIP_BUFFER);
  } else {
    res.send(SPOTS_JSON_BUFFER);
  }
});

app.post('/api/google/search', async (req, res) => {
  try {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      return res.status(400).json({
        error:
          'No Google Maps API key configured. Add GOOGLE_MAPS_API_KEY in .env or connect your key in the Live Google Places settings modal.',
      });
    }

    const { query, category, bounds, minRating, maxResults } = req.body || {};
    const result = await searchGooglePlaces({
      apiKey,
      query,
      category,
      bounds,
      minRating,
      maxResults,
    });

    res.json({
      spots: result.spots,
      filteredOutRestaurants: result.filteredOutRestaurants,
    });
  } catch (err) {
    console.error('[google/search]', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to query Google Places API',
    });
  }
});

app.post('/api/google/enrich', async (req, res) => {
  try {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      return res.status(400).json({
        error: 'No Google Maps API key configured.',
      });
    }

    const { name, city, lat, lng } = req.body || {};
    if (!name || typeof lat !== 'number' || typeof lng !== 'number') {
      return res.status(400).json({ error: 'name, lat, and lng are required' });
    }

    const enriched = await enrichSpotWithGoogle({ apiKey, name, city: city || '', lat, lng });
    if (!enriched) {
      return res.status(404).json({ error: 'No matching Google Place found' });
    }

    res.json({ enriched });
  } catch (err) {
    console.error('[google/enrich]', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Failed to enrich spot via Google Places API',
    });
  }
});

app.post('/api/google/enrich-batch', async (req, res) => {
  try {
    const apiKey = resolveApiKey(req);
    if (!apiKey) {
      return res.status(400).json({ error: 'No Google Maps API key configured.' });
    }
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 15) : [];
    const results = await Promise.all(
      items.map(async (item) => {
        try {
          const enriched = await enrichSpotWithGoogle({
            apiKey,
            name: item.name,
            city: item.city || '',
            lat: item.lat,
            lng: item.lng,
          });
          return enriched ? { id: item.id, enriched } : null;
        } catch {
          return null;
        }
      })
    );
    res.json({ updates: results.filter(Boolean) });
  } catch (err) {
    console.error('[google/enrich-batch]', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Batch Google Places enrich failed',
    });
  }
});

app.post('/api/route', async (req, res) => {
  try {
    const { coordinates } = req.body || {};
    if (!Array.isArray(coordinates) || coordinates.length < 2 || coordinates.length > 16) {
      return res.status(400).json({ error: 'Provide between 2 and 16 [lat, lng] coordinates' });
    }

    const valid = coordinates.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        typeof pair[0] === 'number' &&
        typeof pair[1] === 'number' &&
        Number.isFinite(pair[0]) &&
        Number.isFinite(pair[1])
    );
    if (!valid) {
      return res.status(400).json({ error: 'Invalid coordinates array' });
    }

    // OSRM expects "lng,lat;lng,lat;..."
    const coordStr = coordinates.map(([lat, lng]) => `${lng.toFixed(5)},${lat.toFixed(5)}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=simplified&geometries=geojson&steps=false`;

    const upstream = await fetch(url, {
      headers: { 'User-Agent': 'FernwehDE-RoadtripAtlas/1.0' },
      signal: AbortSignal.timeout(4500),
    });

    if (!upstream.ok) {
      return res.json({ fallback: true });
    }

    const data = await upstream.json();
    const route = data.routes?.[0];
    if (!route || !route.geometry?.coordinates) {
      return res.json({ fallback: true });
    }

    // Convert GeoJSON [lng, lat] -> Leaflet [lat, lng]
    const geometry = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const legs = Array.isArray(route.legs)
      ? route.legs.map((leg) => ({
          distanceKm: Math.max(1, Math.round((leg.distance || 0) / 1000)),
          durationMinutes: Math.max(1, Math.round((leg.duration || 0) / 60)),
        }))
      : [];

    res.json({
      fallback: false,
      provider: 'osrm',
      geometry,
      totalDistanceKm: Math.max(1, Math.round((route.distance || 0) / 1000)),
      totalDurationMinutes: Math.max(1, Math.round((route.duration || 0) / 60)),
      legs,
    });
  } catch {
    res.json({ fallback: true });
  }
});

app.get('/api/photo', async (req, res) => {
  try {
    const apiKey = resolveApiKey(req);
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    const validPhotoPattern = /^places\/[A-Za-z0-9_-]+\/photos\/[A-Za-z0-9_-]+$/;
    if (!apiKey || !validPhotoPattern.test(name)) {
      return res.status(400).send('Invalid photo request');
    }

    const url = `https://places.googleapis.com/v1/${name}/media?maxWidthPx=1600&key=${encodeURIComponent(
      apiKey
    )}`;
    const upstream = await fetch(url);
    if (!upstream.ok) {
      return res.status(upstream.status).send('Photo unavailable');
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await upstream.arrayBuffer();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(Buffer.from(arrayBuffer));
  } catch (err) {
    console.error('[photo]', err);
    res.status(502).send('Failed to fetch photo');
  }
});

// Serve built frontend in production or when dist/ exists
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.use((req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Fernweh DE API listening on http://localhost:${PORT}`);
});
