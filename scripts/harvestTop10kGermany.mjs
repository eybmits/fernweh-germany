// Incremental nationwide harvester to build Germany's Top 10,000 photographed,
// non-restaurant roadtrip & date spots across all 13 categories!
// 1. Keeps all 7,372 already-curated spots (including all 197 star-rated highlights & 1,321+ multi-HD galleries).
// 2. Queries 28 high-value Germany Wikidata classes (lighthouses, dams/reservoirs, islands, alpine peaks,
//    rock formations, historic bridges, Bismarck/memorial towers, cable cars/funiculars, water castles,
//    city gates, windmills/watermills, thermal/spa houses, Kurparks, Schlossparks, wildlife parks,
//    cathedrals/pilgrimage churches, heritage railways, observatories, show mines, lakes & castles).
// 3. Batch-audits every new candidate's photo on Wikimedia Commons (50/call, standard 1280px & 500px CDN buckets,
//    rejecting engravings/Merian/Infotafel/maps/portraits/tiny images).
// 4. Ranks all candidates by notability + Wikimedia Featured/Quality photo score and keeps the Top 10,000!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const USER_AGENT = 'FernwehDE-Top10kAtlas/1.0 (https://localhost; contact@fernweh.local)';
const TARGET_COUNT = 10000;

const BAD_PHOTO_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|flurkarte|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweistafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|stahlstich|holzstich|radierung|lithograph|zeichnung|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|epitaph|scherbe|münze|muenze|coin|ticket|stempel|briefmarke|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|wikidata-logo|question_book|edit-clear|ambox|disambig)/i;

const VINTAGE_YEAR_RE = /(?:^|[\s,(])(?:1[5-8]\d\d|19[0-5]\d)(?:[\s,.)]|$)/;

const BAD_DESC_RE =
  /(kupferstich|stahlstich|holzstich|lithograph|radierung|merian|postkarte|ansichtskarte|grundriss|lageplan|stadtplan|übersichtskarte|wappen|siegel|hinweistafel|infotafel|informationstafel|gedenktafel|um 18\d\d|um 19[0-5]\d)/i;

const GOOD_PHOTO_RE =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|drone|aussicht|view|blick|hdr|landscape|abend|golden|nebel|fog|reflection|spiegelung|herbst|autumn|winter|sommer)/i;

const NOISE_RE =
  /(begriffsklärung|list of|liste der|liste von|friedhof|cemetery|bahnhof|flughafen|airport|krankenhaus|hospital|klinik|grundschule|gymnasium|realschule|universität|hochschule|autobahn|gasthaus|restaurant|pizzeria|hotel|caf[eé]|bäckerei|supermarkt|rathaus|finanzamt|polizei|justizvollzug|kraftwerk|kläranlage|mülldeponie|sendemast|funkmast|wasserwerk|umspannwerk|kaserne|fabrik|wohnhaus|einfamilienhaus|bürogebäude|parkhaus|tankstelle|sportplatz|fußballstadion|turnhalle)/i;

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

function extractCityFromDesc(desc) {
  if (!desc) return 'Germany';
  const m = /\b(?:in|bei|nahe|auf)\s+(?:der\s+|dem\s+)?([A-ZÄÖÜ][a-zäöüßA-ZÄÖÜ\s-]+?)(?:,|\.|;|\s+im\s+|\s+in\s+|\s+am\s+|$)/.exec(
    desc
  );
  if (m && m[1] && m[1].length >= 3 && m[1].length <= 36) {
    const candidate = m[1].trim();
    if (
      !/^(Deutschland|Bayern|Baden-Württemberg|Hessen|Sachsen|NRW|Nordrhein-Westfalen|Niedersachsen|Thüringen|Brandenburg|Rheinland-Pfalz|Saarland|Schleswig-Holstein|Mecklenburg-Vorpommern|Sachsen-Anhalt|Landkreis|Gemeinde|Stadt|Provinz|Kreis)$/i.test(
        candidate
      )
    ) {
      return candidate;
    }
  }
  return 'Germany';
}

function extractCommonsFileTitle(url) {
  if (!url) return null;
  const m = url.match(/Special:FilePath\/([^?]+)/i);
  if (m) {
    try {
      return `File:${decodeURIComponent(m[1]).replaceAll('_', ' ')}`;
    } catch {
      return `File:${m[1].replaceAll('_', ' ')}`;
    }
  }
  return null;
}

function stripUtm(u) {
  const i = (u || '').indexOf('?utm_source=');
  return i > 0 ? u.slice(0, i) : u || '';
}

function toThumb500(u) {
  const c = stripUtm(u);
  return c.includes('/thumb/') && /\/\d+px-/.test(c) ? c.replace(/\/\d+px-/, '/500px-') : c;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 28 high-value Germany roadtrip & date Wikidata classes (zero restaurants/offices/noise!)
const EXTRA_BATCHES = [
  // Lakes, islands, lighthouses, reservoirs, beaches
  { name: 'lakes_all', q: 'Q23397', category: 'lakes', subtitle: 'Scenic Lake', weather: 'outdoor', minLinks: 1, limit: 1600 },
  { name: 'reservoirs', q: 'Q131681', category: 'lakes', subtitle: 'Reservoir & Dam Lake', weather: 'outdoor', minLinks: 1, limit: 500 },
  { name: 'dams', q: 'Q12323', category: 'lakes', subtitle: 'Historic Dam & Lake', weather: 'outdoor', minLinks: 1, limit: 350 },
  { name: 'lighthouses', q: 'Q39715', category: 'lakes', subtitle: 'Historic Lighthouse', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'islands', q: 'Q23442', category: 'lakes', subtitle: 'Island', weather: 'outdoor', minLinks: 2, limit: 350 },
  { name: 'beaches', q: 'Q40080', category: 'lakes', subtitle: 'Beach & Coastline', weather: 'outdoor', minLinks: 1, limit: 200 },

  // Mountains, peaks, rock formations, monuments, Bismarck towers, historic bridges
  { name: 'mountains', q: 'Q8502', category: 'scenic', subtitle: 'Mountain Peak & View', weather: 'outdoor', minLinks: 4, limit: 900 },
  { name: 'rock_formations', q: 'Q631305', category: 'scenic', subtitle: 'Rock Formation', weather: 'outdoor', minLinks: 1, limit: 350 },
  { name: 'bismarck_towers', q: 'Q866468', category: 'scenic', subtitle: 'Bismarck Observation Tower', weather: 'outdoor', minLinks: 1, limit: 250 },
  { name: 'monuments', q: 'Q4989906', category: 'scenic', subtitle: 'Landmark Monument', weather: 'outdoor', minLinks: 4, limit: 500 },
  { name: 'historic_bridges', q: 'Q12280', category: 'scenic', subtitle: 'Scenic Bridge', weather: 'outdoor', minLinks: 5, limit: 450 },
  { name: 'viaducts', q: 'Q181348', category: 'scenic', subtitle: 'Historic Viaduct', weather: 'outdoor', minLinks: 1, limit: 250 },

  // Castles, water castles, manor houses, ruins, city gates, towers
  { name: 'water_castles', q: 'Q1802963', category: 'castles', subtitle: 'Water Castle (Wasserschloss)', weather: 'both', minLinks: 1, limit: 600 },
  { name: 'manor_houses', q: 'Q879050', category: 'castles', subtitle: 'Historic Manor House', weather: 'both', minLinks: 1, limit: 700 },
  { name: 'castle_ruins_deep', q: 'Q17715832', category: 'ruins', subtitle: 'Medieval Castle Ruin', weather: 'outdoor', minLinks: 1, limit: 1500 },
  { name: 'city_gates', q: 'Q82117', category: 'castles', subtitle: 'Medieval City Gate', weather: 'outdoor', minLinks: 1, limit: 450 },
  { name: 'hillforts', q: 'Q744099', category: 'ruins', subtitle: 'Ancient Hillfort & Ruin', weather: 'outdoor', minLinks: 1, limit: 350 },

  // Spas, Kurhäuser, Kurparks, Schlossparks, Gardens
  { name: 'spa_houses', q: 'Q1793079', category: 'gardens', subtitle: 'Historic Spa Park (Kurpark)', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'kurhaus', q: 'Q1201881', category: 'spas', subtitle: 'Historic Spa House (Kurhaus)', weather: 'indoor', minLinks: 1, limit: 200 },
  { name: 'baths_spas', q: 'Q659103', category: 'spas', subtitle: 'Thermal & Mineral Bath', weather: 'indoor', minLinks: 1, limit: 200 },
  { name: 'palace_gardens', q: 'Q3769186', category: 'gardens', subtitle: 'Palace Park & Gardens', weather: 'outdoor', minLinks: 1, limit: 300 },
  { name: 'gardens_all', q: 'Q1107656', category: 'gardens', subtitle: 'Scenic Garden', weather: 'outdoor', minLinks: 2, limit: 350 },
  { name: 'parks_deep', q: 'Q22698', category: 'gardens', subtitle: 'Landscape Park', weather: 'outdoor', minLinks: 2, limit: 600 },

  // Monasteries, cathedrals, pilgrimage churches
  { name: 'cathedrals', q: 'Q2977', category: 'monasteries', subtitle: 'Historic Cathedral (Dom)', weather: 'indoor', minLinks: 3, limit: 250 },
  { name: 'pilgrimage_churches', q: 'Q1509716', category: 'monasteries', subtitle: 'Pilgrimage Sanctuary', weather: 'both', minLinks: 1, limit: 400 },

  // Roadtrips, cable cars, funiculars, windmills, watermills, heritage railways, observatories, museums
  { name: 'cable_cars', q: 'Q13409250', category: 'roadtrip', subtitle: 'Mountain Cable Car', weather: 'outdoor', minLinks: 1, limit: 250 },
  { name: 'funiculars', q: 'Q142031', category: 'roadtrip', subtitle: 'Historic Funicular Railway', weather: 'outdoor', minLinks: 1, limit: 150 },
  { name: 'heritage_railways', q: 'Q420962', category: 'roadtrip', subtitle: 'Historic Steam & Heritage Railway', weather: 'both', minLinks: 1, limit: 200 },
  { name: 'windmills', q: 'Q38720', category: 'roadtrip', subtitle: 'Historic Windmill', weather: 'outdoor', minLinks: 1, limit: 500 },
  { name: 'watermills', q: 'Q185187', category: 'roadtrip', subtitle: 'Historic Watermill', weather: 'outdoor', minLinks: 1, limit: 450 },
  { name: 'observatories', q: 'Q1254933', category: 'exhibitions', subtitle: 'Astronomical Observatory', weather: 'indoor', minLinks: 1, limit: 250 },
  { name: 'mines_historic', q: 'Q820477', category: 'gorges', subtitle: 'Historic Mine & Underground', weather: 'indoor', minLinks: 1, limit: 350 },
  { name: 'museums_deep', q: 'Q33506', category: 'exhibitions', subtitle: 'Museum & Exhibition', weather: 'indoor', minLinks: 1, limit: 2200 },
  { name: 'public_aquariums', q: 'Q2281788', category: 'wildlife', subtitle: 'Wildlife Park', weather: 'outdoor', minLinks: 1, limit: 350 },
];

function querySingleClass(batch) {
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
      '45',
      '-A',
      USER_AGENT,
      '-H',
      'Accept: application/sparql-results+json',
      '--data-urlencode',
      `query=${sparql}`,
      'https://query.wikidata.org/sparql',
    ],
    { encoding: 'utf8', maxBuffer: 45 * 1024 * 1024 }
  );
  return JSON.parse(out).results?.bindings || [];
}

async function fetchJsonPolite(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const out = execFileSync(
        'curl',
        ['-sS', '-f', '-L', '--max-time', '30', '-A', USER_AGENT, url],
        { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 }
      );
      return JSON.parse(out);
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('429') || msg.includes('503') || msg.includes('502') || msg.includes('timed out')) {
        await sleep(2500 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed after retries: ' + url.slice(0, 120));
}

function scoreImage(title, info) {
  const mime = (info.mime || '').toLowerCase();
  if (!/^image\/(jpeg|jpg|webp|png)$/.test(mime)) return null;
  const rawHd = info.thumburl || info.url;
  if (!rawHd) return null;
  const hdUrl = stripUtm(rawHd);

  const desc = String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, ' ');
  if (BAD_PHOTO_RE.test(title) || VINTAGE_YEAR_RE.test(title)) return null;
  if (BAD_DESC_RE.test(desc)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 750 || h < 450) return null;
  const aspect = w / h;
  if (aspect < 1.02 || aspect > 2.75) return null;

  let score = 0;
  const assess = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
  if (assess.includes('featured')) score += 110;
  else if (assess.includes('quality')) score += 75;
  else if (assess.includes('valued')) score += 35;
  if (w >= 2400) score += 26;
  else if (w >= 1600) score += 18;
  else if (w >= 1100) score += 10;
  if (aspect >= 1.28 && aspect <= 1.95) score += 32;
  else if (aspect >= 1.08 && aspect <= 2.35) score += 16;
  if (GOOD_PHOTO_RE.test(`${title} ${desc}`)) score += 22;
  if (/201[6-9]|202[0-6]/.test(title)) score += 10;

  return { hdUrl, thumbUrl: toThumb500(hdUrl), score };
}

function refineCategory(defaultCat, name, desc) {
  const text = `${name} ${desc}`;
  if (/(therme\b|thermen\b|thermalbad|solebad|mineralbad|kurhaus)/i.test(text)) return 'spas';
  if (/(wildpark|wildgehege|greifvogel|falknerei|adlerwarte|tierpark|zoo\b|vogelpark|aquarium|bärenpark|wolfspark)/i.test(text)) return 'wildlife';
  if (/(burgruine|schlossruine|\bruine\b|ruins)/i.test(text)) return 'ruins';
  if (/(kloster\b|abtei\b|abbey|monastery|stiftskirche|wallfahrtskirche|\bdom\b|münster\b)/i.test(text) && defaultCat !== 'exhibitions') return 'monasteries';
  if (/(kurpark|schlosspark|botanisch|rosengarten|palmengarten|garten\b|gärten\b)/i.test(text) && defaultCat !== 'castles') return 'gardens';
  return defaultCat;
}

async function main() {
  // Fast preflight check
  const pre = await fetchJsonPolite(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('Network unavailable');

  const existing = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  console.log(`Loaded ${existing.length} already-curated spots from germanyAtlas.json`);

  const seenIds = new Set(existing.map((s) => s.id));
  const seenCoordKeys = new Set(
    existing.map((s) => `${s.name.toLowerCase().slice(0, 12)}@${s.lat.toFixed(2)},${s.lng.toFixed(2)}`)
  );

  // =========================================================================
  // PHASE 1: Harvest candidate spots from 34 single-class Wikidata SPARQL calls
  // =========================================================================
  const newCandidates = [];
  for (let bIdx = 0; bIdx < EXTRA_BATCHES.length; bIdx++) {
    const batch = EXTRA_BATCHES[bIdx];
    try {
      const rows = querySingleClass(batch);
      let addedHere = 0;
      for (const r of rows) {
        const uri = r.item?.value || '';
        const qid = uri.split('/').pop();
        if (!qid) continue;
        const id = `wd-${qid}`;
        if (seenIds.has(id)) continue;

        const name = (r.itemLabel?.value || '').trim();
        const desc = (r.itemDescription?.value || '').trim();
        if (!name || name.length < 3 || /^Q\d+$/.test(name) || NOISE_RE.test(`${name} ${desc}`)) continue;

        const pt = parseWktPoint(r.coord?.value);
        if (!pt) continue;

        const coordKey = `${name.toLowerCase().slice(0, 12)}@${pt.lat.toFixed(2)},${pt.lng.toFixed(2)}`;
        if (seenCoordKeys.has(coordKey)) continue;

        const fileTitle = extractCommonsFileTitle(r.image?.value);
        if (!fileTitle || BAD_PHOTO_RE.test(fileTitle) || VINTAGE_YEAR_RE.test(fileTitle)) continue;

        const sitelinks = Number(r.sitelinks?.value || 0);
        const city = extractCityFromDesc(desc);
        const category = refineCategory(batch.category, name, desc);

        seenIds.add(id);
        seenCoordKeys.add(coordKey);
        newCandidates.push({
          fileTitle,
          spot: {
            id,
            name,
            subtitle: desc && desc.length <= 72 ? desc : batch.subtitle,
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
            priceTier: 'low',
            bestSeason: 'Year-round',
            bestTime: 'Daytime',
            vibes: ['Germany Atlas'],
            description: desc || `${batch.subtitle} in ${city}, Germany.`,
            dateTip: 'Open in Google Maps for live ratings, reviews, and directions.',
            googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${name} ${city !== 'Germany' ? city : ''} Germany`.trim()
            )}`,
            wikipediaTag: r.deArticle?.value ? `de:${r.deArticle.value}` : undefined,
            reviews: [],
          },
        });
        addedHere++;
      }
      console.log(
        `  [${String(bIdx + 1).padStart(2)}/${EXTRA_BATCHES.length}] ${batch.name.padEnd(20)} rows=${String(rows.length).padStart(4)} -> +${addedHere} new candidates`
      );
    } catch (err) {
      console.warn(`  [WARN] ${batch.name} failed:`, err.message?.slice(0, 90));
    }
    await sleep(600);
  }

  console.log(`\nPhase 1 complete: ${newCandidates.length} brand-new unique Germany candidates found!`);

  // Sort candidates by sitelinks descending and check up to 6,000 top candidates on Commons
  newCandidates.sort((a, b) => (b.spot.wikiSitelinks || 0) - (a.spot.wikiSitelinks || 0));
  const toAudit = newCandidates.slice(0, 6200);

  // =========================================================================
  // PHASE 2: Batch-audit candidate photos on Wikimedia Commons (50/request)
  // =========================================================================
  const uniqueFiles = Array.from(new Set(toAudit.map((c) => c.fileTitle)));
  console.log(`\nPhase 2: Auditing ${uniqueFiles.length} candidate photos on Wikimedia Commons (50/request)...`);

  const scoredByFile = new Map();
  const totalBatches = Math.ceil(uniqueFiles.length / 50);

  for (let i = 0; i < uniqueFiles.length; i += 50) {
    const chunk = uniqueFiles.slice(i, i + 50);
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments|ImageDescription&iiurlwidth=1280`;

    try {
      const data = await fetchJsonPolite(url);
      const normToFrom = new Map();
      for (const n of data.query?.normalized || []) {
        const list = normToFrom.get(n.to) || [];
        list.push(n.from);
        normToFrom.set(n.to, list);
      }
      const redirToFrom = new Map();
      for (const r of data.query?.redirects || []) {
        const list = redirToFrom.get(r.to) || [];
        list.push(r.from);
        redirToFrom.set(r.to, list);
      }

      for (const p of Object.values(data.query?.pages || {})) {
        const info = p.imageinfo?.[0];
        if (!info || !p.title) continue;
        const scored = scoreImage(p.title, info);
        if (!scored) continue;
        scoredByFile.set(p.title, scored);
        for (const fr of redirToFrom.get(p.title) || []) {
          scoredByFile.set(fr, scored);
          for (const fn of normToFrom.get(fr) || []) scoredByFile.set(fn, scored);
        }
        for (const fn of normToFrom.get(p.title) || []) scoredByFile.set(fn, scored);
      }
    } catch (err) {
      console.warn(`  [Commons batch ${Math.floor(i / 50) + 1}/${totalBatches}]`, err.message?.slice(0, 90));
    }

    const bNum = Math.floor(i / 50) + 1;
    if (bNum % 15 === 0 || bNum === totalBatches) {
      console.log(`  Checked ${Math.min(uniqueFiles.length, i + 50)}/${uniqueFiles.length} photos (${scoredByFile.size} passed)...`);
    }
    await sleep(320);
  }

  // Attach verified direct CDN photos to passing new candidates
  const verifiedNew = [];
  for (const cand of toAudit) {
    const sc = scoredByFile.get(cand.fileTitle);
    if (!sc) continue;
    cand.spot.photoUrl = sc.hdUrl;
    cand.spot.thumbUrl = sc.thumbUrl;
    cand.spot.photoUrls = [sc.hdUrl];
    verifiedNew.push({ spot: cand.spot, rankScore: (cand.spot.wikiSitelinks || 0) * 14 + sc.score });
  }

  console.log(`\nPhase 2 complete: ${verifiedNew.length} brand-new spots passed strict HD landscape filter!`);

  // Pick the highest-ranked new spots to bring our atlas cleanly to the Top 10,000 in Germany!
  verifiedNew.sort((a, b) => b.rankScore - a.rankScore);
  const slotsNeeded = Math.max(0, TARGET_COUNT - existing.length);
  const selectedNew = verifiedNew.slice(0, slotsNeeded).map((x) => x.spot);

  const finalAtlas = [...existing, ...selectedNew];
  fs.writeFileSync(ATLAS_PATH, JSON.stringify(finalAtlas));

  const byCat = {};
  for (const s of finalAtlas) byCat[s.category] = (byCat[s.category] || 0) + 1;

  console.log('\n================ TOP 10,000 GERMANY ATLAS COMPLETE ================');
  console.log(`Total photogenic Germany spots : ${finalAtlas.length} (+${selectedNew.length} added)`);
  console.log(`Available verified overflow    : ${Math.max(0, verifiedNew.length - selectedNew.length)}`);
  console.log(`Missing photoUrl               : ${finalAtlas.filter((s) => !s.photoUrl).length}`);
  console.log(`Missing thumbUrl               : ${finalAtlas.filter((s) => !s.thumbUrl).length}`);
  console.log(`Special:FilePath redirects left: ${finalAtlas.filter((s) => (s.photoUrl || '').includes('Special:FilePath')).length}`);
  console.log('Counts by category:', JSON.stringify(byCat, null, 2));
}

main().catch((err) => {
  console.error('Harvest error:', err);
  process.exit(1);
});
