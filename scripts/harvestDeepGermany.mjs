// Deep nationwide Germany harvester — runs fast single-class Wikidata SPARQL queries
// (avoiding slow multi-class VALUES unions) to harvest 6,000–9,000+ real, verified,
// photographed Germany roadtrip & date destinations across every Landkreis and town.
// Strictly excludes ordinary restaurants, hotels, shops, schools, offices, and cemeteries.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CURATED_SPOTS } from '../server/curatedSpots.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const USER_AGENT = 'FernwehDE-GermanyRoadtripAtlas/2.0 (local dev deep harvest)';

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

function parseWktPoint(wkt) {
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
  if (/\.(svg|tif|tiff|pdf|ogg|ogv|webm|djvu)$/i.test(lower)) return undefined;
  if (/(logo|wappen|coat_of_arms|map_|_map\.|karte|plan_|grundriss|flag_of)/i.test(lower)) {
    return undefined;
  }
  const httpsUrl = url.replace(/^http:\/\//i, 'https://');
  if (httpsUrl.includes('Special:FilePath/')) {
    return `${httpsUrl}${httpsUrl.includes('?') ? '&' : '?'}width=1200`;
  }
  return httpsUrl;
}

function isNoiseItem(name, desc) {
  if (!name || name.length < 3 || /^Q\d+$/.test(name)) return true;
  const text = `${name} ${desc}`.toLowerCase();
  if (
    /(begriffsklärung|list of|liste der|liste von|friedhof|cemetery|bahnhof|flughafen|airport|krankenhaus|hospital|klinik|grundschule|gymnasium|realschule|universität|hochschule|autobahn|gasthaus|restaurant|pizzeria|hotel|caf[eé]|bäckerei|supermarkt|rathaus|finanzamt|polizei|justizvollzug|kraftwerk|kläranlage|mülldeponie|sendemast|funkmast|wasserwerk|umspannwerk)/i.test(
      text
    )
  ) {
    return true;
  }
  return false;
}

const SINGLE_CLASS_BATCHES = [
  // Castles, palaces, ruins, fortresses, historic abbeys
  { name: 'castles', q: 'Q23413', category: 'castles', subtitle: 'Castle', weather: 'both', minLinks: 1, limit: 2200 },
  { name: 'palaces', q: 'Q16560', category: 'castles', subtitle: 'Palace', weather: 'both', minLinks: 1, limit: 1600 },
  { name: 'castle_ruins', q: 'Q17715832', category: 'castles', subtitle: 'Castle Ruin', weather: 'outdoor', minLinks: 1, limit: 900 },
  { name: 'fortresses', q: 'Q57821', category: 'castles', subtitle: 'Fortress', weather: 'both', minLinks: 1, limit: 400 },
  { name: 'chateaux', q: 'Q751876', category: 'castles', subtitle: 'Château / Manor', weather: 'both', minLinks: 1, limit: 900 },
  { name: 'monasteries', q: 'Q44613', category: 'castles', subtitle: 'Historic Monastery & Abbey', weather: 'both', minLinks: 2, limit: 700 },
  { name: 'abbeys', q: 'Q160742', category: 'castles', subtitle: 'Historic Abbey', weather: 'both', minLinks: 1, limit: 350 },

  // Scenic viewpoints, observation towers, bridges, natural monuments, lakes
  { name: 'observation_towers', q: 'Q1440300', category: 'scenic', subtitle: 'Observation Tower', weather: 'outdoor', minLinks: 1, limit: 1100 },
  { name: 'viewpoints', q: 'Q6017969', category: 'scenic', subtitle: 'Scenic Viewpoint', weather: 'outdoor', minLinks: 1, limit: 400 },
  { name: 'natural_monuments', q: 'Q23790', category: 'scenic', subtitle: 'Natural Monument', weather: 'outdoor', minLinks: 1, limit: 600 },
  { name: 'suspension_bridges', q: 'Q12570', category: 'scenic', subtitle: 'Suspension Bridge', weather: 'outdoor', minLinks: 1, limit: 150 },
  { name: 'botanical_gardens', q: 'Q167346', category: 'scenic', subtitle: 'Botanical Garden', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'lakes_notable', q: 'Q23397', category: 'scenic', subtitle: 'Scenic Lake', weather: 'outdoor', minLinks: 3, limit: 600 },

  // Gorges, caves, waterfalls, show mines
  { name: 'caves', q: 'Q35509', category: 'gorges', subtitle: 'Cave & Grotto', weather: 'indoor', minLinks: 1, limit: 450 },
  { name: 'waterfalls', q: 'Q34038', category: 'gorges', subtitle: 'Waterfall', weather: 'outdoor', minLinks: 1, limit: 350 },
  { name: 'gorges', q: 'Q150784', category: 'gorges', subtitle: 'Gorge & Canyon', weather: 'outdoor', minLinks: 1, limit: 250 },
  { name: 'show_mines', q: 'Q654772', category: 'gorges', subtitle: 'Historic Show Mine', weather: 'indoor', minLinks: 1, limit: 250 },

  // Museums, art galleries, planetariums, open-air museums
  { name: 'museums', q: 'Q33506', category: 'exhibitions', subtitle: 'Museum', weather: 'indoor', minLinks: 2, limit: 1400 },
  { name: 'art_museums', q: 'Q207694', category: 'exhibitions', subtitle: 'Art Museum', weather: 'indoor', minLinks: 1, limit: 450 },
  { name: 'planetariums', q: 'Q148319', category: 'exhibitions', subtitle: 'Planetarium', weather: 'indoor', minLinks: 1, limit: 150 },
  { name: 'open_air_museums', q: 'Q756102', category: 'exhibitions', subtitle: 'Open-Air Museum', weather: 'outdoor', minLinks: 1, limit: 250 },

  // Roadtrip parks, wildlife parks, zoos, theme parks, thermal spas, scenic parks
  { name: 'zoos', q: 'Q43501', category: 'roadtrip', subtitle: 'Zoo & Wildlife Park', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'wildlife_parks', q: 'Q2281788', category: 'roadtrip', subtitle: 'Wildlife Park', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'theme_parks', q: 'Q194195', category: 'roadtrip', subtitle: 'Adventure & Theme Park', weather: 'outdoor', minLinks: 1, limit: 250 },
  { name: 'parks', q: 'Q22698', category: 'roadtrip', subtitle: 'Scenic Park & Gardens', weather: 'outdoor', minLinks: 3, limit: 450 },
  { name: 'thermal_baths', q: 'Q1701634', category: 'roadtrip', subtitle: 'Thermal Spa', weather: 'indoor', minLinks: 1, limit: 200 },
];

function querySingleClass(batch) {
  // Fast query without slow OPTIONAL admin label join — extracts clean city from German description when present!
  const sparql = `
SELECT ?item ?itemLabel ?itemDescription ?coord ?image ?sitelinks ?deArticle WHERE {
  ?item wdt:P31 wd:${batch.q} ;
        wdt:P17 wd:Q183 ;
        wdt:P625 ?coord ;
        wdt:P18 ?image ;
        wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= ${batch.minLinks})
  OPTIONAL {
    ?deUrl schema:about ?item ;
           schema:isPartOf <https://de.wikipedia.org/> ;
           schema:name ?deArticle .
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${batch.limit}
  `.trim();

  const out = execFileSync(
    'curl',
    [
      '-sS',
      '-f',
      '-L',
      '--max-time',
      '40',
      '-A',
      USER_AGENT,
      '-H',
      'Accept: application/sparql-results+json',
      '--data-urlencode',
      `query=${sparql}`,
      'https://query.wikidata.org/sparql',
    ],
    { encoding: 'utf8', maxBuffer: 40 * 1024 * 1024 }
  );
  return JSON.parse(out).results?.bindings || [];
}

function extractCityFromDesc(desc) {
  if (!desc) return 'Germany';
  // Match German descriptions like "Burg in Pfaffenhofen an der Ilm, Bayern" or "Museum in Freising"
  const m = /\b(?:in|bei|nahe|auf)\s+(?:der\s+|dem\s+)?([A-ZÄÖÜ][a-zäöüßA-ZÄÖÜ\s-]+?)(?:,|\.|;|\s+im\s+|\s+in\s+|\s+am\s+|$)/.exec(
    desc
  );
  if (m && m[1] && m[1].length >= 3 && m[1].length <= 36) {
    const candidate = m[1].trim();
    if (!/^(Deutschland|Bayern|Baden-Württemberg|Hessen|Sachsen|NRW|Nordrhein-Westfalen|Niedersachsen|Thüringen|Brandenburg|Rheinland-Pfalz|Saarland|Schleswig-Holstein|Mecklenburg-Vorpommern|Sachsen-Anhalt|Landkreis|Gemeinde|Stadt)$/i.test(candidate)) {
      return candidate;
    }
  }
  return 'Germany';
}

function main() {
  // Fast spatial grid hash for O(1) duplicate suppression (~250m grid cells)
  const existingAtlas = fs.existsSync(ATLAS_PATH)
    ? JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'))
    : [];

  const spots = [];
  const seenNames = new Set();
  const gridCells = new Set();
  const seenQids = new Set();

  const cellKeys = (lat, lng) => {
    const r = Math.round(lat * 300); // ~370m grid
    const c = Math.round(lng * 200);
    return `${r}:${c}`;
  };

  const register = (spot) => {
    spots.push(spot);
    seenNames.add(spot.name.toLowerCase().trim());
    gridCells.add(cellKeys(spot.lat, spot.lng));
    if (spot.id.startsWith('wd-')) seenQids.add(spot.id.slice(3));
  };

  // 1. Seed all 153+ curated spotlight spots (inheriting any verified photoUrl already on disk)
  const existingByName = new Map(existingAtlas.map((s) => [s.name.toLowerCase(), s]));
  for (const s of CURATED_SPOTS) {
    const prev = existingByName.get(s.name.toLowerCase());
    register({
      ...s,
      photoUrl: s.photoUrl || prev?.photoUrl,
      photoUrls: s.photoUrls || prev?.photoUrls,
      wikipediaTag: s.wikipediaTag || prev?.wikipediaTag,
      wikiSitelinks: s.wikiSitelinks || prev?.wikiSitelinks,
    });
  }

  // 2. Keep all 21 extra curated 3D-Bogenparcours from existing atlas
  for (const s of existingAtlas) {
    if (s.id.startsWith('bogen-') && !seenNames.has(s.name.toLowerCase().trim())) {
      register(s);
    }
  }

  console.log(`Seeded ${spots.length} star-ranked spotlights & 3D archery parks.`);

  // 3. Run all 26 fast single-class Wikidata batches!
  for (const batch of SINGLE_CLASS_BATCHES) {
    try {
      const rows = querySingleClass(batch);
      let added = 0;

      for (const row of rows) {
        const qid = (row.item?.value || '').split('/').pop();
        if (!qid || seenQids.has(qid)) continue;

        const name = (row.itemLabel?.value || '').trim();
        const desc = (row.itemDescription?.value || '').trim();
        if (isNoiseItem(name, desc)) continue;

        const pt = parseWktPoint(row.coord?.value);
        if (!pt) continue;

        const photoUrl = commonsImageToThumb(row.image?.value);
        if (!photoUrl) continue;

        const nameKey = name.toLowerCase();
        if (seenNames.has(nameKey)) continue;
        if (gridCells.has(cellKeys(pt.lat, pt.lng))) continue;

        const sitelinks = Math.max(1, Number(row.sitelinks?.value) || 1);
        const city = extractCityFromDesc(desc);
        const deArticle = row.deArticle?.value;

        let category = batch.category;
        const lower = `${name} ${desc}`.toLowerCase();
        if (/(klamm|höhle|grotte|wasserfall|schlucht|bergwerk)/i.test(lower)) {
          category = 'gorges';
        } else if (/(bogenparcours|bogenschießen|bogenpark)/i.test(lower)) {
          category = 'archery';
        } else if (/(therme|wildpark|tierpark|zoo|freizeitpark|baumwipfel|rodelbahn)/i.test(lower)) {
          category = 'roadtrip';
        }

        register({
          id: `wd-${qid}`,
          name,
          subtitle:
            desc && desc.length > 4
              ? desc.charAt(0).toUpperCase() + desc.slice(1).slice(0, 76)
              : batch.subtitle,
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
          weather: batch.weather,
          durationHours: 2,
          priceTier: category === 'scenic' ? 'free' : 'low',
          bestSeason: 'Year-round',
          bestTime: 'Daytime',
          vibes: ['Germany Atlas'],
          description: desc || `${batch.subtitle} in ${city}.`,
          dateTip: 'Open in Google Maps for live ratings, reviews, and directions.',
          googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
            `${name} ${city !== 'Germany' ? city : ''} Germany`.trim()
          )}`,
          photoUrl,
          photoUrls: [photoUrl],
          wikipediaTag: deArticle ? `de:${deArticle}` : undefined,
          reviews: [],
        });
        seenQids.add(qid);
        added++;
      }

      console.log(`[Wikidata] ${batch.name}: ${rows.length} rows -> +${added} unique (total: ${spots.length})`);
    } catch (err) {
      console.warn(`[Wikidata] ${batch.name} failed:`, err.message?.slice(0, 120));
    }
  }

  // Also preserve any previous Wikidata entries from existingAtlas that weren't in the new run
  let preserved = 0;
  for (const s of existingAtlas) {
    if (seenNames.has(s.name.toLowerCase().trim())) continue;
    if (gridCells.has(cellKeys(s.lat, s.lng))) continue;
    if (s.id.startsWith('wd-') && seenQids.has(s.id.slice(3))) continue;
    register(s);
    preserved++;
  }
  if (preserved > 0) console.log(`Preserved ${preserved} additional existing atlas spots.`);

  const counts = {};
  for (const s of spots) counts[s.category] = (counts[s.category] || 0) + 1;

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(spots));
  console.log(`\nDEEP NATIONWIDE ATLAS COMPLETE: ${spots.length} spots!`);
  console.log('Categories:', counts);
}

main();
