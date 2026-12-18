// Free, keyless live discovery of real Germany places via OpenStreetMap Overpass API
// Fetches castles, 3D archery courses, viewpoints, gorges, waterfalls, caves, museums/exhibitions,
// and lookout towers inside any user-drawn polygon, radius circle, or map viewport!
// Strictly excludes ordinary restaurants/cafés/bars.

import type { AreaSelection, CategoryId, MapBounds, RegionId, Spot } from '../types';
import { isSpotInArea } from './ranking';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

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

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

function classifyOsmElement(tags: Record<string, string>): {
  category: CategoryId;
  subtitle: string;
  weather: Spot['weather'];
} | null {
  const name = tags.name || '';
  if (!name || name.length < 3) return null;

  // Exclude generic food/lodging/everyday infrastructure
  if (
    tags.amenity &&
    /^(restaurant|cafe|bar|pub|fast_food|biergarten|ice_cream|bakery|hotel|parking|toilets)$/i.test(
      tags.amenity
    )
  ) {
    return null;
  }

  if (tags.sport === 'archery' || /bogenparcours|bogenschießen|bogenpark/i.test(name)) {
    return { category: 'archery', subtitle: 'Archery & 3D Bogenparcours', weather: 'outdoor' };
  }
  if (
    tags.historic === 'castle' ||
    tags.historic === 'fort' ||
    tags.historic === 'manor' ||
    tags.castle_type ||
    /\b(burg|schloss|festung|burgruine)\b/i.test(name)
  ) {
    const typeLabel =
      tags.castle_type === 'palace'
        ? 'Historic Palace'
        : tags.castle_type === 'fortress'
          ? 'Hilltop Fortress'
          : tags.ruins === 'yes'
            ? 'Medieval Castle Ruin'
            : 'Historic Castle';
    return { category: 'castles', subtitle: typeLabel, weather: 'both' };
  }
  if (
    tags.natural === 'cave_entrance' ||
    tags.waterway === 'waterfall' ||
    tags.natural === 'gorge' ||
    /klamm|wasserfall|höhle|grotte|schlucht/i.test(name)
  ) {
    const label =
      tags.waterway === 'waterfall' || /wasserfall/i.test(name)
        ? 'Natural Waterfall'
        : tags.natural === 'cave_entrance' || /höhle|grotte/i.test(name)
          ? 'Cave & Grotto'
          : 'Gorge & Canyon';
    return {
      category: 'gorges',
      subtitle: label,
      weather: tags.natural === 'cave_entrance' ? 'indoor' : 'outdoor',
    };
  }
  if (
    tags.tourism === 'museum' ||
    tags.tourism === 'gallery' ||
    tags.amenity === 'planetarium' ||
    /ausstellung|museum|planetarium|panometer|science/i.test(name)
  ) {
    return {
      category: 'exhibitions',
      subtitle:
        tags.amenity === 'planetarium'
          ? 'Planetarium & Dome'
          : tags.tourism === 'gallery'
            ? 'Art Gallery & Exhibition'
            : 'Museum & Exhibition',
      weather: 'indoor',
    };
  }
  if (
    tags.tourism === 'viewpoint' ||
    tags['tower:type'] === 'observation' ||
    tags.natural === 'cliff' ||
    tags.natural === 'peak' ||
    /aussicht|turm|brücke|felsen|kliff/i.test(name)
  ) {
    return {
      category: 'scenic',
      subtitle:
        tags['tower:type'] === 'observation'
          ? 'Observation Tower & Panorama'
          : 'Scenic Viewpoint',
      weather: 'outdoor',
    };
  }
  if (
    tags.tourism === 'attraction' ||
    tags.tourism === 'theme_park' ||
    tags.leisure === 'nature_reserve' ||
    /baumwipfel|rodelbahn|seilbahn|wildpark|falknerei/i.test(name)
  ) {
    return {
      category: 'roadtrip',
      subtitle: 'Roadtrip Attraction & Landmark',
      weather: 'outdoor',
    };
  }
  return null;
}

function scoreOsmImportance(tags: Record<string, string>): number {
  let score = 0;
  if (tags.wikipedia) score += 50;
  if (tags.wikidata) score += 35;
  if (tags.wikimedia_commons || tags.image) score += 25;
  if (tags.website || tags['contact:website']) score += 15;
  if (tags.heritage) score += 20;
  if (tags.sport === 'archery') score += 45; // Always boost 3D archery!
  if (tags.historic === 'castle') score += 18;
  if (tags.waterway === 'waterfall' || tags.natural === 'cave_entrance') score += 22;
  if (tags.description || tags['description:de'] || tags['description:en']) score += 10;
  return score;
}

function bboxFromAreaOrBounds(area: AreaSelection | null, bounds: MapBounds | null): MapBounds {
  if (area?.type === 'radius') {
    const [lat, lng] = area.center;
    const dLat = area.radiusKm / 111.0;
    const dLng = area.radiusKm / (111.0 * Math.max(0.3, Math.cos((lat * Math.PI) / 180)));
    return {
      south: Math.max(47.2, lat - dLat),
      north: Math.min(55.1, lat + dLat),
      west: Math.max(5.8, lng - dLng),
      east: Math.min(15.1, lng + dLng),
    };
  }
  if (area?.type === 'polygon' && area.points.length >= 3) {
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
    return {
      south: Math.max(47.2, south),
      north: Math.min(55.1, north),
      west: Math.max(5.8, west),
      east: Math.min(15.1, east),
    };
  }
  if (bounds) {
    // Clamp giant Germany-wide zooms to a sensible centered regional box so Overpass responds fast
    const latSpan = bounds.north - bounds.south;
    const lngSpan = bounds.east - bounds.west;
    if (latSpan > 2.4 || lngSpan > 3.2) {
      const cLat = (bounds.north + bounds.south) / 2;
      const cLng = (bounds.east + bounds.west) / 2;
      return {
        south: Math.max(47.2, cLat - 1.0),
        north: Math.min(55.1, cLat + 1.0),
        west: Math.max(5.8, cLng - 1.3),
        east: Math.min(15.1, cLng + 1.3),
      };
    }
    return {
      south: Math.max(47.2, bounds.south),
      north: Math.min(55.1, bounds.north),
      west: Math.max(5.8, bounds.west),
      east: Math.min(15.1, bounds.east),
    };
  }
  return { south: 47.4, north: 48.6, west: 10.2, east: 12.6 };
}

export async function discoverAllOsmSpotsInArea({
  area,
  bounds,
  category = 'all',
  limit = 90,
}: {
  area: AreaSelection | null;
  bounds: MapBounds | null;
  category?: CategoryId | 'all';
  limit?: number;
}): Promise<Spot[]> {
  const box = bboxFromAreaOrBounds(area, bounds);
  const b = `${box.south.toFixed(4)},${box.west.toFixed(4)},${box.north.toFixed(4)},${box.east.toFixed(4)}`;

  // Build targeted, fast Overpass QL query strictly for roadtrip attractions (zero restaurants!)
  const filters: string[] = [];
  if (category === 'all' || category === 'castles') {
    filters.push(`nwr["historic"="castle"]["name"](${b});`);
  }
  if (category === 'all' || category === 'archery') {
    filters.push(`nwr["sport"="archery"]["name"](${b});`);
  }
  if (category === 'all' || category === 'scenic') {
    filters.push(`node["tourism"="viewpoint"]["name"]["wikipedia"](${b});`);
    filters.push(`nwr["man_made"="tower"]["tower:type"="observation"]["name"](${b});`);
  }
  if (category === 'all' || category === 'gorges') {
    filters.push(`nwr["waterway"="waterfall"]["name"](${b});`);
    filters.push(`nwr["natural"="cave_entrance"]["name"](${b});`);
    filters.push(`nwr["natural"="gorge"]["name"](${b});`);
  }
  if (category === 'all' || category === 'exhibitions') {
    filters.push(`nwr["tourism"="museum"]["name"]["wikipedia"](${b});`);
    filters.push(`nwr["amenity"="planetarium"]["name"](${b});`);
  }
  if (category === 'all' || category === 'roadtrip') {
    filters.push(`nwr["tourism"="attraction"]["name"]["wikipedia"](${b});`);
  }
  if (filters.length === 0) {
    // e.g. unique_dining requested: fall back to landmark castles/attractions
    filters.push(`nwr["historic"="castle"]["name"]["wikipedia"](${b});`);
  }

  const query = `[out:json][timeout:18];(${filters.join('')});out center 280;`;

  let elements: OverpassElement[] = [];
  let lastErr: Error | null = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(16000),
      });
      if (!resp.ok) {
        lastErr = new Error(`Overpass HTTP ${resp.status}`);
        continue;
      }
      const data = await resp.json();
      elements = Array.isArray(data.elements) ? data.elements : [];
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Overpass request failed');
    }
  }

  if (lastErr && elements.length === 0) {
    throw lastErr;
  }

  const seenNames = new Set<string>();
  const scored: Array<{ spot: Spot; importance: number }> = [];

  for (const el of elements) {
    const tags = el.tags || {};
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (area && !isSpotInArea({ lat, lng }, area)) continue;

    const classified = classifyOsmElement(tags);
    if (!classified) continue;
    if (category !== 'all' && classified.category !== category) continue;

    const name = tags.name.trim();
    const nameKey = name.toLowerCase();
    if (seenNames.has(nameKey)) continue;
    seenNames.add(nameKey);

    const city =
      tags['addr:city'] ||
      tags['addr:municipality'] ||
      tags['addr:village'] ||
      tags['is_in:city'] ||
      'Germany';
    const importance = scoreOsmImportance(tags);

    const wikipediaTag = tags.wikipedia || undefined;
    const desc =
      tags['description:en'] ||
      tags.description ||
      tags['description:de'] ||
      `${classified.subtitle} in ${city}, discovered live on the Germany map. Open on Google Maps to inspect live traveler reviews and opening hours.`;

    const vibes = ['Live Map Discovery'];
    if (wikipediaTag) vibes.push('Noted Landmark');
    if (classified.category === 'archery') vibes.push('Bogenschießen');
    if (classified.category === 'castles') vibes.push('Castle');
    if (classified.weather === 'indoor') vibes.push('Rain-Safe');

    // Note: OSM has no Google star ratings — set 0 unless enriched via live Google Places API
    // Ranking treats unrated OSM discoveries cleanly without fabricating fake stars.
    const spot: Spot = {
      id: `osm-${el.type}-${el.id}`,
      name,
      subtitle: classified.subtitle,
      category: classified.category,
      region: inferRegion(lat, lng),
      state: 'Germany',
      city,
      lat,
      lng,
      rating: 0,
      reviewCount: 0,
      source: 'osm_live',
      weather: classified.weather,
      durationHours: classified.category === 'exhibitions' || classified.category === 'archery' ? 2.5 : 1.5,
      priceTier: classified.category === 'scenic' ? 'free' : 'low',
      bestSeason: classified.weather === 'indoor' ? 'Year-round' : 'Apr – Oct',
      bestTime: classified.category === 'scenic' ? 'Golden hour / Sunset' : 'Daytime',
      vibes,
      description: desc,
      dateTip:
        'Discovered live across Germany — tap "Open in Google Maps" to check exact Google star reviews, live hours, and parking, or connect your Google Maps API key to auto-enrich ratings.',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${name} ${city} Germany`
      )}`,
      wikipediaTag,
      reviews: [],
    };

    scored.push({ spot, importance });
  }

  scored.sort((a, b) => b.importance - a.importance);
  return scored.slice(0, limit).map((x) => x.spot);
}
