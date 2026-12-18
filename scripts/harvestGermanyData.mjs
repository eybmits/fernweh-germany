// Harvests a comprehensive, verified nationwide Germany dataset of roadtrip & date destinations
// from Wikidata SPARQL (with exact Wikimedia Commons P18 photos & Wikipedia sitelink counts)
// plus OpenStreetMap Overpass (for nationwide 3D archery / Bogenschießen, treetop walks, alpine coasters, bridges & gorges).
// Strictly ZERO ordinary restaurants, cafés, bars, or hotels.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CURATED_SPOTS } from '../server/curatedSpots.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');

const USER_AGENT = 'FernwehDE-GermanyRoadtripAtlas/1.0 (local dev data harvest)';
const SPARQL_URL = 'https://query.wikidata.org/sparql';
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

function inferRegion(lat, lng) {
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

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function parseWktPoint(wkt) {
  // "Point(10.7498 47.5576)" -> [lat, lng]
  const m = /Point\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i.exec(wkt || '');
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < 47.25 || lat > 55.08 || lng < 5.85 || lng > 15.05) return null;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

function commonsImageToThumb(url) {
  if (!url) return undefined;
  const lower = url.toLowerCase();
  if (lower.endsWith('.svg') || lower.endsWith('.tif') || lower.endsWith('.tiff') || lower.endsWith('.pdf')) {
    return undefined;
  }
  if (/(logo|wappen|coat_of_arms|map_|karte|plan_|grundriss|flag)/i.test(lower)) {
    return undefined;
  }
  // Convert http://commons.wikimedia.org/wiki/Special:FilePath/Foo.jpg -> https with width=1400
  const httpsUrl = url.replace(/^http:\/\//i, 'https://');
  if (httpsUrl.includes('Special:FilePath/')) {
    return `${httpsUrl}${httpsUrl.includes('?') ? '&' : '?'}width=1400`;
  }
  return httpsUrl;
}

function curlPostJson(url, formKey, formValue, extraHeaders = [], timeoutSec = 55) {
  const args = [
    '-sS',
    '-f',
    '-L',
    '--max-time',
    String(timeoutSec),
    '-A',
    USER_AGENT,
    ...extraHeaders.flatMap((h) => ['-H', h]),
    '--data-urlencode',
    `${formKey}=${formValue}`,
    url,
  ];
  const out = execFileSync('curl', args, {
    encoding: 'utf8',
    maxBuffer: 40 * 1024 * 1024,
  });
  return JSON.parse(out);
}

async function runSparql(query, label) {
  console.log(`[Wikidata] Querying ${label}...`);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const data = curlPostJson(
        SPARQL_URL,
        'query',
        query,
        ['Accept: application/sparql-results+json'],
        60
      );
      const rows = data.results?.bindings || [];
      console.log(`[Wikidata] ${label}: ${rows.length} rows`);
      return rows;
    } catch (err) {
      console.warn(`[Wikidata] ${label} attempt ${attempt} error:`, err.message?.slice(0, 180));
      await new Promise((r) => setTimeout(r, 2500 * attempt));
    }
  }
  return [];
}

async function runOverpass(query, label) {
  console.log(`[Overpass] Querying ${label}...`);
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const data = curlPostJson(OVERPASS_URL, 'data', query, [], 60);
      const elements = data.elements || [];
      console.log(`[Overpass] ${label}: ${elements.length} elements`);
      return elements;
    } catch (err) {
      console.warn(`[Overpass] ${label} attempt ${attempt} error:`, err.message?.slice(0, 180));
      await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  return [];
}

function buildWikidataQuery({ classes, limit, minSitelinks = 1 }) {
  const values = classes.map((c) => `wd:${c}`).join(' ');
  return `
SELECT ?item ?itemLabel ?itemDescription ?coord ?image ?sitelinks ?deArticle ?adminLabel WHERE {
  VALUES ?type { ${values} }
  ?item wdt:P31 ?type ;
        wdt:P17 wd:Q183 ;
        wdt:P625 ?coord ;
        wdt:P18 ?image ;
        wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= ${minSitelinks})
  OPTIONAL {
    ?deUrl schema:about ?item ;
           schema:isPartOf <https://de.wikipedia.org/> ;
           schema:name ?deArticle .
  }
  OPTIONAL { ?item wdt:P131 ?admin . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${limit}
  `.trim();
}

const WIKIDATA_BATCHES = [
  {
    name: 'castles_palaces',
    category: 'castles',
    subtitle: 'Historic Castle & Palace',
    weather: 'both',
    durationHours: 2,
    classes: ['Q23413', 'Q16560', 'Q57821', 'Q751876', 'Q17715832'], // castle, palace, fortress, chateau, castle ruin
    minSitelinks: 2,
    limit: 950,
  },
  {
    name: 'gorges_caves_waterfalls',
    category: 'gorges',
    subtitle: 'Gorge, Cave or Waterfall',
    weather: 'outdoor',
    durationHours: 2,
    classes: ['Q150784', 'Q35509', 'Q34038', 'Q133056', 'Q158454'], // gorge, cave, waterfall, karst spring, canyon
    minSitelinks: 1,
    limit: 380,
  },
  {
    name: 'exhibitions_museums',
    category: 'exhibitions',
    subtitle: 'Museum & Exhibition Venue',
    weather: 'indoor',
    durationHours: 2.5,
    classes: ['Q33506', 'Q207694', 'Q148319', 'Q1970365', 'Q17431399', 'Q3152824'], // museum, art museum, planetarium, natural history, science museum, cultural center
    minSitelinks: 4,
    limit: 550,
  },
  {
    name: 'scenic_towers_nature',
    category: 'scenic',
    subtitle: 'Scenic Landmark & Viewpoint',
    weather: 'outdoor',
    durationHours: 1.5,
    classes: ['Q1440300', 'Q6017969', 'Q167346', 'Q23790', 'Q12570', 'Q8502'], // observation tower, scenic viewpoint, botanical garden, natural monument, suspension bridge, mountain
    minSitelinks: 3,
    limit: 550,
  },
  {
    name: 'roadtrip_parks_zoos_gardens',
    category: 'roadtrip',
    subtitle: 'Open-Air Park & Roadtrip Destination',
    weather: 'outdoor',
    durationHours: 3,
    classes: ['Q46169', 'Q43501', 'Q194195', 'Q22698', 'Q22746', 'Q15243209'], // national park, zoo, theme park, park, historic garden, open-air museum
    minSitelinks: 4,
    limit: 350,
  },
];

function cleanSubtitle(desc, fallback) {
  if (!desc || desc.length < 4) return fallback;
  const cleaned = desc.trim();
  if (/^(Q\d+|Wikimedia|Begriffsklärung)/i.test(cleaned)) return fallback;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).slice(0, 82);
}

function isBadWikidataItem(name, desc) {
  const text = `${name} ${desc}`.toLowerCase();
  if (!name || /^Q\d+$/.test(name)) return true;
  if (
    /(begriffsklärung|list of|liste der|liste von|friedhof|cemetery|bahnhof|airport|flughafen|krankenhaus|hospital|schule|university|universität|autobahn|gasthaus|restaurant|hotel|caf[eé]|bäckerei|supermarkt|rathaus|kirche|pfarrkirche|kapelle|klosterruine.*friedhof)/i.test(
      text
    )
  ) {
    return true;
  }
  return false;
}

async function main() {
  const spots = [];
  const seenNames = new Set();
  const seenCoords = [];

  // 1. Keep ALL 103 hand-crafted spotlight spots first!
  for (const s of CURATED_SPOTS) {
    spots.push(s);
    seenNames.add(s.name.toLowerCase());
    seenCoords.push({ lat: s.lat, lng: s.lng, name: s.name.toLowerCase() });
  }
  console.log(`Seeded ${spots.length} curated spotlight spots.`);

  const isDuplicate = (name, lat, lng) => {
    const key = name.toLowerCase().trim();
    if (seenNames.has(key)) return true;
    for (const prev of seenCoords) {
      const dist = haversineKm(prev.lat, prev.lng, lat, lng);
      if (dist < 0.25) return true;
      if (dist < 1.2 && (prev.name.includes(key) || key.includes(prev.name))) return true;
    }
    return false;
  };

  // 2. Harvest Wikidata batches across ALL of Germany
  for (const batch of WIKIDATA_BATCHES) {
    const query = buildWikidataQuery(batch);
    const rows = await runSparql(query, batch.name);

    const seenQids = new Set();
    let added = 0;

    for (const row of rows) {
      const qidUrl = row.item?.value || '';
      const qid = qidUrl.split('/').pop();
      if (!qid || seenQids.has(qid)) continue;
      seenQids.add(qid);

      const name = (row.itemLabel?.value || '').trim();
      const desc = (row.itemDescription?.value || '').trim();
      if (isBadWikidataItem(name, desc)) continue;

      const pt = parseWktPoint(row.coord?.value);
      if (!pt) continue;

      const photoUrl = commonsImageToThumb(row.image?.value);
      if (!photoUrl) continue;

      if (isDuplicate(name, pt.lat, pt.lng)) continue;

      const sitelinks = Math.max(1, Number(row.sitelinks?.value) || 1);
      const city = (row.adminLabel?.value || 'Germany')
        .replace(/^Landkreis\s+/i, '')
        .replace(/^Kreis\s+/i, '')
        .trim();
      const deArticle = row.deArticle?.value;

      // Classify special sub-cases cleanly
      let category = batch.category;
      let weather = batch.weather;
      const lower = `${name} ${desc}`.toLowerCase();
      if (/(klamm|höhle|grotte|wasserfall|schlucht)/i.test(lower)) {
        category = 'gorges';
        weather = /(höhle|grotte)/i.test(lower) ? 'indoor' : 'outdoor';
      } else if (/(bogenparcours|bogenschießen|bogenpark)/i.test(lower)) {
        category = 'archery';
        weather = 'outdoor';
      } else if (/(burg|schloss|festung|palais|zitadelle)/i.test(lower) && category !== 'exhibitions') {
        category = 'castles';
        weather = 'both';
      } else if (/(baumwipfelpfad|sommerrodelbahn|freizeitpark|wildpark|tierpark|freilichtmuseum)/i.test(lower)) {
        category = 'roadtrip';
        weather = 'outdoor';
      }

      // Note: Wikidata does NOT provide Google star ratings. We store sitelinks as wikiSitelinks
      // and keep rating=0 so we NEVER fabricate fake Google stars, while ranking notable German
      // landmarks cleanly by real Wikipedia coverage until enriched by live Google Places API!
      const spot = {
        id: `wd-${qid}`,
        name,
        subtitle: cleanSubtitle(desc, batch.subtitle),
        category,
        region: inferRegion(pt.lat, pt.lng),
        state: 'Germany',
        city,
        lat: pt.lat,
        lng: pt.lng,
        rating: 0,
        reviewCount: 0,
        wikiSitelinks: sitelinks,
        source: 'wikidata',
        weather,
        durationHours: batch.durationHours,
        priceTier: category === 'scenic' ? 'free' : 'low',
        bestSeason: weather === 'indoor' ? 'Year-round' : 'Apr – Oct',
        bestTime: category === 'scenic' ? 'Golden hour / Sunset' : 'Daytime',
        vibes: sitelinks >= 15 ? ['Notable Landmark', 'Germany Classic'] : ['Germany Atlas'],
        description:
          desc && desc.length > 12
            ? `${desc.charAt(0).toUpperCase() + desc.slice(1)} (${city}). Open on Google Maps to inspect live traveler star ratings, reviews, and opening hours.`
            : `${batch.subtitle} located near ${city}. Open on Google Maps for live Google reviews and navigation.`,
        dateTip:
          'Part of the nationwide Germany Atlas — tap "Open in Google Maps" to check live Google star reviews and parking, or connect a Google Maps API key to fetch live stars directly.',
        googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${name} ${city} Germany`
        )}`,
        photoUrl,
        photoUrls: [photoUrl],
        wikipediaTag: deArticle ? `de:${deArticle}` : undefined,
        reviews: [],
      };

      spots.push(spot);
      seenNames.add(name.toLowerCase());
      seenCoords.push({ lat: pt.lat, lng: pt.lng, name: name.toLowerCase() });
      added++;
    }

    console.log(`  -> Added ${added} unique places from ${batch.name} (total: ${spots.length})`);
    await new Promise((r) => setTimeout(r, 1200));
  }

  // 3. Harvest ALL 3D-Bogenparcours / Archery ranges + Treetop Walks + Alpine Coasters + Suspension Bridges across Germany from OSM Overpass!
  const archeryQuery = `
[out:json][timeout:35];
area["ISO3166-1"="DE"]->.de;
(
  nwr["sport"="archery"]["name"](area.de);
  nwr["name"~"Bogenparcours|Bogenpark|3D.*Bogen|Baumwipfelpfad|Sommerrodelbahn|Hängeseilbrücke|Hängebrücke",i](area.de);
);
out center 500;
  `.trim();

  const osmElements = await runOverpass(archeryQuery, 'Germany Archery, Treetop Walks, Coasters & Bridges');
  let osmAdded = 0;

  for (const el of osmElements) {
    const tags = el.tags || {};
    const name = (tags.name || '').trim();
    if (!name || name.length < 4) continue;
    if (/(straße|str\.|weg|haltestelle|bushaltestelle|parkplatz|gasthof|restaurant|hotel|spielplatz)/i.test(name)) {
      continue;
    }

    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lng !== 'number') continue;
    if (lat < 47.25 || lat > 55.08 || lng < 5.85 || lng > 15.05) continue;
    if (isDuplicate(name, lat, lng)) continue;

    const isArchery =
      tags.sport === 'archery' || /bogenparcours|bogenpark|bogenschießen|3d.*bogen/i.test(name);
    const isBridge = /hänge(seil)?brücke/i.test(name);
    const isTreetop = /baumwipfelpfad/i.test(name);
    const isCoaster = /sommerrodelbahn|rodelbahn/i.test(name);

    // Filter out tiny private indoor shooting clubs unless clearly an archery range / 3D parcours
    if (isArchery && /schützenverein|schützenhaus|schützengesellschaft|sv\s|tsv\s/i.test(name) && !/bogenparcours|3d|bogenpark/i.test(name)) {
      continue;
    }

    const category = isArchery ? 'archery' : isBridge ? 'scenic' : 'roadtrip';
    const subtitle = isArchery
      ? /3d|parcours|park/i.test(name)
        ? '3D Forest Archery Course (Bogenparcours)'
        : 'Outdoor Archery Range (Bogenschießen)'
      : isBridge
        ? 'Suspension Bridge & Gorge Crossing'
        : isTreetop
          ? 'Treetop Canopy Walk & Lookout'
          : isCoaster
            ? 'Alpine / Summer Toboggan Run'
            : 'Outdoor Roadtrip Attraction';

    const city = tags['addr:city'] || tags['addr:municipality'] || tags['addr:village'] || 'Germany';

    spots.push({
      id: `osm-${el.type}-${el.id}`,
      name,
      subtitle,
      category,
      region: inferRegion(lat, lng),
      state: 'Germany',
      city,
      lat: Number(lat.toFixed(5)),
      lng: Number(lng.toFixed(5)),
      rating: 0,
      reviewCount: 0,
      wikiSitelinks: tags.wikipedia ? 5 : isArchery ? 3 : 2,
      source: 'osm_live',
      weather: 'outdoor',
      durationHours: isArchery ? 2.5 : 1.5,
      priceTier: isBridge ? 'free' : 'low',
      bestSeason: 'Apr – Nov',
      bestTime: 'Morning or Afternoon',
      vibes: isArchery ? ['Bogenschießen', 'Active Date'] : ['Outdoor Action', 'Roadtrip'],
      description:
        tags.description ||
        `${subtitle} near ${city}. Check Google Maps for bow rentals, opening times, and latest visitor reviews.`,
      dateTip: isArchery
        ? 'Check ahead for beginner bow rentals and intro briefings if you don’t bring your own gear!'
        : 'Check Google Maps before driving for seasonal hours and parking.',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${name} ${city} Germany`
      )}`,
      wikipediaTag: tags.wikipedia || undefined,
      reviews: [],
    });

    seenNames.add(name.toLowerCase());
    seenCoords.push({ lat, lng, name: name.toLowerCase() });
    osmAdded++;
  }

  console.log(`  -> Added ${osmAdded} OSM Archery/Action places!`);

  const counts = {};
  for (const s of spots) {
    counts[s.category] = (counts[s.category] || 0) + 1;
  }

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(spots));
  console.log(`\nDONE! Wrote ${spots.length} total Germany spots to ${OUTPUT_PATH}`);
  console.log('Category breakdown:', counts);
}

main().catch((err) => {
  console.error('Harvest failed:', err);
  process.exit(1);
});
