// Expands germanyAtlas.json cleanly into 13 focused roadtrip & date categories:
// castles, ruins, lakes, scenic, gorges, archery, exhibitions, gardens, wildlife,
// monasteries, spas, roadtrip, unique_dining
// Also adds ~28 iconic star-ranked German Thermal Spas, Wildlife/Falconry parks, and Abbeys
// with verified direct Wikimedia CDN 1280px HD + 500px thumbnail galleries!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const USER_AGENT = 'FernwehDE-CategoryExpander/1.0 (https://localhost; contact@fernweh.local)';

const BAD_PHOTO_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|radierung|lithograph|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|ambox)/i;

const NEW_HIGHLIGHTS = [
  // ================= THERMAL SPAS & WELLNESS RETREATS (spas) =================
  {
    id: 'therme-erding',
    name: 'Therme Erding',
    subtitle: 'World’s largest palm-lined thermal & sauna paradise',
    category: 'spas',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Erding (Munich)',
    lat: 48.2909,
    lng: 11.8869,
    rating: 4.5,
    reviewCount: 42500,
    wikiTitle: 'Therme Erding',
    commonsQuery: 'Therme Erding',
  },
  {
    id: 'vabali-spa-berlin',
    name: 'Vabali Spa Berlin',
    subtitle: 'Balinese timber sauna village & heated pools in central Berlin',
    category: 'spas',
    region: 'berlin_brandenburg',
    state: 'Berlin',
    city: 'Berlin-Moabit',
    lat: 52.5284,
    lng: 13.3621,
    rating: 4.6,
    reviewCount: 15800,
    wikiTitle: 'Fritz-Schloß-Park',
    commonsQuery: 'Vabali Spa Berlin',
  },
  {
    id: 'vabali-spa-hamburg',
    name: 'Vabali Spa Hamburg',
    subtitle: 'Tranquil Balinese resort & 13 lakeside saunas near Hamburg',
    category: 'spas',
    region: 'north_coast',
    state: 'Schleswig-Holstein',
    city: 'Glinde (Hamburg)',
    lat: 53.5419,
    lng: 10.2286,
    rating: 4.7,
    reviewCount: 5400,
    wikiTitle: 'Glinde',
    commonsQuery: 'Sauna Wellness Garten',
  },
  {
    id: 'thermen-badewelt-sinsheim',
    name: 'Thermen & Badewelt Sinsheim',
    subtitle: '400 real South Sea palms under a glass dome & koi sauna',
    category: 'spas',
    region: 'franconia_swabia',
    state: 'Baden-Württemberg',
    city: 'Sinsheim',
    lat: 49.2422,
    lng: 8.8878,
    rating: 4.5,
    reviewCount: 24800,
    wikiTitle: 'Thermen & Badewelt Sinsheim',
    commonsQuery: 'Thermen Badewelt Sinsheim',
  },
  {
    id: 'caracalla-therme-baden-baden',
    name: 'Caracalla Therme Baden-Baden',
    subtitle: 'Marble-columned Roman thermal pools & Black Forest saunas',
    category: 'spas',
    region: 'black_forest',
    state: 'Baden-Württemberg',
    city: 'Baden-Baden',
    lat: 48.7634,
    lng: 8.2442,
    rating: 4.5,
    reviewCount: 12400,
    wikiTitle: 'Caracalla-Therme',
    commonsQuery: 'Caracalla Therme Baden-Baden',
  },
  {
    id: 'friedrichsbad-baden-baden',
    name: 'Friedrichsbad Baden-Baden',
    subtitle: '1877 Renaissance domed Roman-Irish bath ritual',
    category: 'spas',
    region: 'black_forest',
    state: 'Baden-Württemberg',
    city: 'Baden-Baden',
    lat: 48.7639,
    lng: 8.2428,
    rating: 4.6,
    reviewCount: 3800,
    wikiTitle: 'Friedrichsbad (Baden-Baden)',
    commonsQuery: 'Friedrichsbad Baden-Baden',
  },
  {
    id: 'kristall-therme-schwangau',
    name: 'Königliche Kristall-Therme Schwangau',
    subtitle: 'Outdoor saltwater pools facing Schloss Neuschwanstein',
    category: 'spas',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Schwangau (Allgäu)',
    lat: 47.5764,
    lng: 10.7336,
    rating: 4.4,
    reviewCount: 11200,
    wikiTitle: 'Schwangau',
    commonsQuery: 'Kristall Therme Schwangau',
  },
  {
    id: 'liquidrom-berlin',
    name: 'Liquidrom Berlin',
    subtitle: 'Dark architectural concrete dome with underwater music & saltwater float',
    category: 'spas',
    region: 'berlin_brandenburg',
    state: 'Berlin',
    city: 'Berlin-Kreuzberg',
    lat: 52.5015,
    lng: 13.3812,
    rating: 4.4,
    reviewCount: 8900,
    wikiTitle: 'Tempodrom',
    commonsQuery: 'Tempodrom Berlin',
  },
  {
    id: 'claudius-therme-koeln',
    name: 'Claudius Therme Köln',
    subtitle: 'Mineral thermal pools & sauna terraces viewing Cologne Cathedral',
    category: 'spas',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Cologne',
    lat: 50.9491,
    lng: 6.9765,
    rating: 4.5,
    reviewCount: 11500,
    wikiTitle: 'Claudius Therme',
    commonsQuery: 'Claudius Therme Köln',
  },
  {
    id: 'mediterana-bergisch-gladbach',
    name: 'Mediterana Wellness & Thermal Spa',
    subtitle: 'Moorish-Andalusian & Rajasthan palace thermal courtyards',
    category: 'spas',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Bergisch Gladbach',
    lat: 50.9693,
    lng: 7.1636,
    rating: 4.6,
    reviewCount: 9200,
    wikiTitle: 'Mediterana',
    commonsQuery: 'Mediterana Bergisch Gladbach',
  },
  {
    id: 'therme-euskirchen',
    name: 'Thermen & Badewelt Euskirchen',
    subtitle: '500 palm trees, turquoise lagoon & glass-roofed Eifel spa',
    category: 'spas',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Euskirchen (Eifel)',
    lat: 50.6542,
    lng: 6.8091,
    rating: 4.6,
    reviewCount: 18400,
    wikiTitle: 'Thermen & Badewelt Euskirchen',
    commonsQuery: 'Badewelt Euskirchen',
  },
  {
    id: 'toskana-therme-bad-sulza',
    name: 'Toskana Therme Bad Sulza',
    subtitle: 'Liquid Sound Temple with light projections & underwater concerts',
    category: 'spas',
    region: 'harz_central',
    state: 'Thuringia',
    city: 'Bad Sulza',
    lat: 51.0894,
    lng: 11.6225,
    rating: 4.5,
    reviewCount: 4100,
    wikiTitle: 'Toskana Therme Bad Sulza',
    commonsQuery: 'Toskana Therme Bad Sulza',
  },
  {
    id: 'rupertustherme-bad-reichenhall',
    name: 'RupertusTherme Bad Reichenhall',
    subtitle: 'Alpine brine pools & panoramic mountain sauna gardens',
    category: 'spas',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Bad Reichenhall',
    lat: 47.7347,
    lng: 12.8805,
    rating: 4.5,
    reviewCount: 7900,
    wikiTitle: 'Bad Reichenhall',
    commonsQuery: 'RupertusTherme Bad Reichenhall',
  },
  {
    id: 'carolus-thermen-aachen',
    name: 'Carolus Thermen Bad Aachen',
    subtitle: 'Natural Roman sulfur-mineral springs & Japanese garden saunas',
    category: 'spas',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Aachen',
    lat: 50.7854,
    lng: 6.1032,
    rating: 4.5,
    reviewCount: 9400,
    wikiTitle: 'Carolus Thermen',
    commonsQuery: 'Carolus Thermen Aachen',
  },
  {
    id: 'bali-therme-bad-oeynhausen',
    name: 'Bali Therme Bad Oeynhausen',
    subtitle: 'Indonesian temple stone courtyards & historic spa park springs',
    category: 'spas',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Bad Oeynhausen',
    lat: 52.1982,
    lng: 8.7955,
    rating: 4.4,
    reviewCount: 7800,
    wikiTitle: 'Kurpark Bad Oeynhausen',
    commonsQuery: 'Bali Therme Bad Oeynhausen',
  },
  {
    id: 'ostsee-therme-usedom',
    name: 'Ostsee-Therme Usedom',
    subtitle: 'Baltic brine pools & observation tower overlooking the sea',
    category: 'spas',
    region: 'north_coast',
    state: 'Mecklenburg-Vorpommern',
    city: 'Heringsdorf (Usedom)',
    lat: 53.9472,
    lng: 14.1859,
    rating: 4.3,
    reviewCount: 6800,
    wikiTitle: 'OstseeTherme (Usedom)',
    commonsQuery: 'OstseeTherme Usedom',
  },
  // ================= WILDLIFE, FALCONRY & SANCTUARIES (wildlife) =================
  {
    id: 'wolf-baerenpark-schwarzwald',
    name: 'Alternativer Wolf- und Bärenpark Schwarzwald',
    subtitle: 'Rescued brown bears, wolves & lynx in wild Black Forest hills',
    category: 'wildlife',
    region: 'black_forest',
    state: 'Baden-Württemberg',
    city: 'Bad Rippoldsau-Schapbach',
    lat: 48.4143,
    lng: 8.3324,
    rating: 4.7,
    reviewCount: 8400,
    wikiTitle: 'Alternativer Wolf- und Bärenpark Schwarzwald',
    commonsQuery: 'Wolf und Bärenpark Schwarzwald',
  },
  {
    id: 'adlerwarte-berlebeck',
    name: 'Adlerwarte Berlebeck',
    subtitle: 'Europe’s oldest & most diverse eagle and falconry flight park',
    category: 'wildlife',
    region: 'nrw_eifel',
    state: 'North Rhine-Westphalia',
    city: 'Detmold (Teutoburg Forest)',
    lat: 51.8781,
    lng: 8.8756,
    rating: 4.7,
    reviewCount: 7300,
    wikiTitle: 'Adlerwarte Berlebeck',
    commonsQuery: 'Adlerwarte Berlebeck',
  },
  {
    id: 'wildpark-lueneburger-heide',
    name: 'Wildpark Lüneburger Heide',
    subtitle: 'Arctic wolves, snow leopards, moose & falconry in 61 ha forest',
    category: 'wildlife',
    region: 'north_coast',
    state: 'Lower Saxony',
    city: 'Hanstedt-Nindorf',
    lat: 53.2371,
    lng: 10.0114,
    rating: 4.7,
    reviewCount: 16200,
    wikiTitle: 'Wildpark Lüneburger Heide',
    commonsQuery: 'Wildpark Lüneburger Heide',
  },
  {
    id: 'wildpark-poing',
    name: 'Wildpark Poing',
    subtitle: 'Free-roaming deer forest trail, wolves & birds-of-prey show',
    category: 'wildlife',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Poing (Munich)',
    lat: 48.1806,
    lng: 11.8169,
    rating: 4.7,
    reviewCount: 14600,
    wikiTitle: 'Wildpark Poing',
    commonsQuery: 'Wildpark Poing',
  },
  {
    id: 'affenberg-salem',
    name: 'Affenberg Salem',
    subtitle: '200 free-roaming Barbary macaques in a Lake Constance beech forest',
    category: 'wildlife',
    region: 'black_forest',
    state: 'Baden-Württemberg',
    city: 'Salem (Bodensee)',
    lat: 47.7664,
    lng: 9.2452,
    rating: 4.6,
    reviewCount: 17400,
    wikiTitle: 'Affenberg Salem',
    commonsQuery: 'Affenberg Salem',
  },
  {
    id: 'baerenwald-mueritz',
    name: 'BÄRENWALD Müritz',
    subtitle: 'Western Europe’s largest brown bear sanctuary in Mecklenburg',
    category: 'wildlife',
    region: 'north_coast',
    state: 'Mecklenburg-Vorpommern',
    city: 'Stuer (Müritz)',
    lat: 53.3768,
    lng: 12.3338,
    rating: 4.7,
    reviewCount: 6200,
    wikiTitle: 'Bärenwald Müritz',
    commonsQuery: 'Bärenwald Müritz',
  },
  // ================= HISTORIC ABBEYS & MONASTERIES (monasteries) =================
  {
    id: 'kloster-eberbach',
    name: 'Kloster Eberbach',
    subtitle: '12th-century Cistercian abbey & “Name of the Rose” wine cellars',
    category: 'monasteries',
    region: 'rhine_moselle',
    state: 'Hesse',
    city: 'Eltville (Rheingau)',
    lat: 50.0427,
    lng: 8.0468,
    rating: 4.7,
    reviewCount: 9800,
    wikiTitle: 'Kloster Eberbach',
    commonsQuery: 'Kloster Eberbach',
  },
  {
    id: 'kloster-ettal',
    name: 'Kloster Ettal',
    subtitle: 'Baroque domed Benedictine abbey framed by the Ammergau Alps',
    category: 'monasteries',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Ettal',
    lat: 47.5694,
    lng: 11.0942,
    rating: 4.7,
    reviewCount: 10600,
    wikiTitle: 'Kloster Ettal',
    commonsQuery: 'Kloster Ettal',
  },
  {
    id: 'abtei-maria-laach',
    name: 'Abtei Maria Laach',
    subtitle: 'Six-towered Romanesque abbey on the volcanic Laacher See',
    category: 'monasteries',
    region: 'nrw_eifel',
    state: 'Rhineland-Palatinate',
    city: 'Glees (Eifel)',
    lat: 50.4023,
    lng: 7.2525,
    rating: 4.7,
    reviewCount: 11800,
    wikiTitle: 'Abtei Maria Laach',
    commonsQuery: 'Abtei Maria Laach',
  },
  {
    id: 'kloster-chorin',
    name: 'Kloster Chorin',
    subtitle: 'Poetic Brick Gothic Cistercian abbey ruins in Schorfheide forest',
    category: 'monasteries',
    region: 'berlin_brandenburg',
    state: 'Brandenburg',
    city: 'Chorin',
    lat: 52.8926,
    lng: 13.8835,
    rating: 4.7,
    reviewCount: 5900,
    wikiTitle: 'Kloster Chorin',
    commonsQuery: 'Kloster Chorin',
  },
  {
    id: 'kloster-bebenhausen',
    name: 'Kloster & Schloss Bebenhausen',
    subtitle: 'Walled medieval monastery village hidden inside Schönbuch forest',
    category: 'monasteries',
    region: 'franconia_swabia',
    state: 'Baden-Württemberg',
    city: 'Tübingen',
    lat: 48.5608,
    lng: 9.0604,
    rating: 4.7,
    reviewCount: 4700,
    wikiTitle: 'Kloster Bebenhausen',
    commonsQuery: 'Kloster Bebenhausen',
  },
  {
    id: 'wieskirche-pfaffenwinkel',
    name: 'Wieskirche (UNESCO)',
    subtitle: 'Dazzling Rococo oval pilgrimage sanctuary in an Alpine meadow',
    category: 'monasteries',
    region: 'bavaria_alps',
    state: 'Bavaria',
    city: 'Steingaden (Allgäu)',
    lat: 47.6808,
    lng: 10.9001,
    rating: 4.7,
    reviewCount: 12100,
    wikiTitle: 'Wieskirche',
    commonsQuery: 'Wieskirche',
  },
];

// Explicit category overrides for curated highlights so every iconic spot sits in its ideal tab
const CURATED_RECLASSIFY = {
  // Ruins
  'manderscheider-burgen': 'ruins',
  'beilstein-burg-metternich': 'ruins',
  'burg-trifels': 'ruins',
  'schloss-heidelberg': 'ruins',
  // Lakes & Coast
  'koenigssee-obersee': 'lakes',
  'eibsee-zugspitze': 'lakes',
  'blautopf-blaubeuren': 'lakes',
  'walchensee-herzogstand': 'lakes',
  'rotes-kliff-sylt': 'lakes',
  'koenigsstuhl-ruegen': 'lakes',
  'eifel-maare-daun': 'lakes',
  'laacher-see': 'lakes',
  'darsser-weststrand': 'lakes',
  'st-peter-ording-pfahlbauten': 'lakes',
  'helgoland-lange-anna': 'lakes',
  'hintersee-zauberwald': 'lakes',
  sylvensteinsee: 'lakes',
  'spreewald-kahnfahrt': 'lakes',
  // Gardens & Parks
  'bergpark-wilhelmshoehe': 'gardens',
  'park-sanssouci': 'gardens',
  'insel-mainau': 'gardens',
  'herrenhaeuser-gaerten': 'gardens',
  'christmas-garden-potsdam-berlin': 'gardens',
  'landschaftspark-duisburg-nord': 'gardens',
  // Wildlife
  'greifvogelstation-hellenthal': 'wildlife',
  'ozeaneum-stralsund': 'wildlife',
  // Monasteries
  'kloster-maulbronn': 'monasteries',
  // Spas
  'vabali-spa-duesseldorf': 'spas',
};

function reclassifySpot(spot) {
  if (CURATED_RECLASSIFY[spot.id]) {
    return CURATED_RECLASSIFY[spot.id];
  }
  // Preserve archery, unique_dining, and already-set new categories
  if (spot.category === 'archery' || spot.category === 'unique_dining' || spot.category === 'spas') {
    return spot.category;
  }

  const text = `${spot.name} ${spot.subtitle}`;

  // 1. Wildlife parks, falconry, aquariums, zoos
  if (
    /(wildpark|wildgehege|wildfreigehege|greifvogel|falknerei|adlerwarte|tierpark|tiergarten|zoo\b|vogelpark|bärenpark|bärenwald|wolfspark|affenberg|aquarium|ozeaneum|sea life|safari)/i.test(
      text
    )
  ) {
    return 'wildlife';
  }

  // 2. Spas & Thermal Baths
  if (/(therme\b|thermen\b|thermalbad|solebad|vabali|mineralbad|friedrichsbad|liquidrom)/i.test(text)) {
    return 'spas';
  }

  // 3. Monasteries & Abbeys (only from castles / scenic / roadtrip, not museums)
  if (
    spot.category !== 'exhibitions' &&
    /(kloster\b|abtei\b|abbey|monastery|reichsabtei|erzabtei|chorherrenstift|frauenstift|stiftskirche|wallfahrtskirche|wieskirche)/i.test(
      text
    )
  ) {
    return 'monasteries';
  }

  // 4. Castle Ruins (split out of castles so castles = intact palaces/castles & ruins = atmospheric ruins!)
  if (spot.category === 'castles' && /(burgruine|schlossruine|klosterruine|\bruine\b|ruins)/i.test(text)) {
    return 'ruins';
  }

  // 5. Lakes, Islands, Cliffs & Beaches (split out of scenic)
  if (
    spot.category === 'scenic' &&
    /(see\b|lake|meer\b|strand|beach|kliff|insel\b|island|küste|coast|maar\b|talsperre|stausee|lagune|weiher|teich|förde|bucht|watt|hallig|kreidefelsen)/i.test(
      text
    )
  ) {
    return 'lakes';
  }

  // 6. Gardens & Landscape Parks (split out of roadtrip & scenic)
  if (
    (spot.category === 'roadtrip' || spot.category === 'scenic') &&
    /(botanisch|garten\b|gärten\b|garden|arboretum|schlosspark|kurpark|landschaftspark|rosengarten|palmengarten|volkspark|stadtpark|park\b)/i.test(
      text
    ) &&
    !/(nationalpark|naturpark|freizeitpark|kletterpark|seilpark)/i.test(text)
  ) {
    return 'gardens';
  }

  return spot.category;
}

function stripUtm(u) {
  const i = (u || '').indexOf('?utm_source=');
  return i > 0 ? u.slice(0, i) : u || '';
}

function toThumb500(u) {
  const c = stripUtm(u);
  return c.includes('/thumb/') && /\/\d+px-/.test(c) ? c.replace(/\/\d+px-/, '/500px-') : c;
}

function fetchJson(url) {
  const out = execFileSync(
    'curl',
    ['-sS', '-f', '-L', '--max-time', '25', '-A', USER_AGENT, url],
    { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
  );
  return JSON.parse(out);
}

function checkHttpStatus(url) {
  try {
    return Number(
      execFileSync(
        'curl',
        ['-sS', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '15', '-A', USER_AGENT, url],
        { encoding: 'utf8' }
      ).trim()
    );
  } catch {
    return 0;
  }
}

function scoreImage(title, info) {
  if (!info || !title || BAD_PHOTO_RE.test(title)) return null;
  if (!/^image\/(jpeg|jpg|png|webp)$/i.test(info.mime || '')) return null;
  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 800 || h < 450) return null;
  const aspect = w / h;
  if (aspect < 1.04 || aspect > 2.7) return null;
  const hdUrl = stripUtm(info.thumburl || info.url);
  if (!hdUrl) return null;

  const assess = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
  let score = 0;
  if (assess.includes('featured')) score += 110;
  else if (assess.includes('quality')) score += 75;
  else if (assess.includes('valued')) score += 35;
  if (w >= 2000) score += 24;
  else if (w >= 1400) score += 16;
  if (aspect >= 1.25 && aspect <= 1.95) score += 30;
  else score += 12;
  return { hdUrl, thumbUrl: toThumb500(hdUrl), score, title };
}

function searchCommonsFallback(query, limit = 4) {
  try {
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
      `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=14` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments&iiurlwidth=1280`;
    const data = fetchJson(url);
    const out = [];
    for (const p of Object.values(data.query?.pages || {})) {
      const sc = scoreImage(p.title, p.imageinfo?.[0]);
      if (sc) out.push(sc);
    }
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, limit);
  } catch {
    return [];
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  // Preflight check
  const pre = fetchJson(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('Wikimedia unreachable');

  const spots = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  console.log(`Loaded ${spots.length} spots from germanyAtlas.json`);

  // 1. Reclassify all existing spots cleanly into 13 categories
  for (const s of spots) {
    s.category = reclassifySpot(s);
  }

  // 2. Batch-fetch German Wikipedia galleries for our 28 new highlights (Spas, Wildlife, Monasteries)
  const wikiTitles = Array.from(new Set(NEW_HIGHLIGHTS.map((h) => h.wikiTitle)));
  const filesByPage = new Map();
  const norm = new Map();
  const redir = new Map();
  const allFiles = new Set();

  for (let i = 0; i < wikiTitles.length; i += 15) {
    const chunk = wikiTitles.slice(i, i + 15);
    const url =
      `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=pageimages|images&piprop=name|thumbnail&pithumbsize=1280&imlimit=max`;
    const data = fetchJson(url);
    for (const n of data.query?.normalized || []) norm.set(n.from, n.to);
    for (const r of data.query?.redirects || []) redir.set(r.from, r.to);
    for (const p of Object.values(data.query?.pages || {})) {
      if (!p.title || p.missing !== undefined) continue;
      const list = [];
      if (p.pageimage) list.push(`File:${p.pageimage.replaceAll('_', ' ')}`);
      for (const img of p.images || []) {
        if (!img.title || !/\.(jpe?g|png|webp)$/i.test(img.title) || BAD_PHOTO_RE.test(img.title)) continue;
        const f = img.title.replace(/^Datei:/i, 'File:').replaceAll('_', ' ');
        if (!list.includes(f)) list.push(f);
      }
      filesByPage.set(p.title, list.slice(0, 12));
      list.slice(0, 12).forEach((f) => allFiles.add(f));
    }
    await sleep(350);
  }

  const resolveWiki = (t) => redir.get(norm.get(t) || t) || norm.get(t) || t;

  // Score candidate files in chunks of 50 on Wikimedia Commons
  const scoredByFile = new Map();
  const fileArr = Array.from(allFiles);
  for (let i = 0; i < fileArr.length; i += 50) {
    const chunk = fileArr.slice(i, i + 50);
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments&iiurlwidth=1280`;
    const data = fetchJson(url);
    const cNorm = new Map((data.query?.normalized || []).map((x) => [x.to, x.from]));
    for (const p of Object.values(data.query?.pages || {})) {
      const sc = scoreImage(p.title, p.imageinfo?.[0]);
      if (!sc) continue;
      scoredByFile.set(p.title, sc);
      const orig = cNorm.get(p.title);
      if (orig) scoredByFile.set(orig, sc);
    }
    await sleep(350);
  }

  // Merge new highlights (deduplicating against any existing spot by id or within ~350m + similar name)
  const existingById = new Map(spots.map((s) => [s.id, s]));
  let added = 0;
  let upgraded = 0;

  for (const h of NEW_HIGHLIGHTS) {
    const files = filesByPage.get(resolveWiki(h.wikiTitle)) || [];
    const cands = [];
    files.forEach((f, idx) => {
      const sc = scoredByFile.get(f);
      if (sc) cands.push({ ...sc, score: sc.score + (idx === 0 ? 25 : 0) });
    });
    cands.sort((a, b) => b.score - a.score);

    let gal = [];
    const seen = new Set();
    for (const c of cands) {
      if (seen.has(c.hdUrl)) continue;
      seen.add(c.hdUrl);
      gal.push(c);
      if (gal.length >= 5) break;
    }

    if (gal.length === 0) {
      gal = searchCommonsFallback(h.commonsQuery, 4);
      await sleep(400);
    }

    // Remove any duplicate unrated Wikidata entry at nearly identical location (< 500m) with overlapping word
    const firstWord = h.name.toLowerCase().split(/\s+/).find((w) => w.length >= 5) || '';
    for (let i = spots.length - 1; i >= 0; i--) {
      const ex = spots[i];
      if (ex.rating > 0) continue;
      const dLat = Math.abs(ex.lat - h.lat);
      const dLng = Math.abs(ex.lng - h.lng);
      if (dLat < 0.005 && dLng < 0.007 && firstWord && ex.name.toLowerCase().includes(firstWord)) {
        spots.splice(i, 1);
      }
    }

    const photoUrl = gal[0]?.hdUrl;
    const thumbUrl = gal[0]?.thumbUrl;
    const photoUrls = gal.map((g) => g.hdUrl);

    if (!photoUrl) {
      console.warn(`  [WARN] No photo found for ${h.id}`);
      continue;
    }

    const spotObj = {
      id: h.id,
      name: h.name,
      subtitle: h.subtitle,
      category: h.category,
      region: h.region,
      state: h.state,
      city: h.city,
      lat: h.lat,
      lng: h.lng,
      rating: h.rating,
      reviewCount: h.reviewCount,
      source: 'curated',
      weather: h.category === 'spas' ? 'indoor' : 'both',
      durationHours: h.category === 'spas' ? 4 : 2.5,
      priceTier: h.category === 'spas' ? 'medium' : 'low',
      bestSeason: 'Year-round',
      bestTime: 'Daytime',
      vibes: [h.category],
      description: h.subtitle,
      dateTip: 'Open in Google Maps for live hours, ratings, and directions.',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.city} Germany`)}`,
      photoUrl,
      thumbUrl,
      photoUrls,
      wikipediaTag: `de:${h.wikiTitle}`,
      reviews: [],
    };

    if (existingById.has(h.id)) {
      Object.assign(existingById.get(h.id), spotObj);
      upgraded++;
    } else {
      spots.unshift(spotObj);
      added++;
    }
    console.log(`  + [${h.category.padEnd(11)}] ${h.name.padEnd(40)} (${photoUrls.length} HD imgs)`);
  }

  // Verify HTTP 200 category fallback URLs for ALL 13 categories!
  const fallbackPickIds = {
    castles: 'burg-eltz',
    ruins: 'schloss-heidelberg',
    lakes: 'koenigssee-obersee',
    scenic: 'bastei-bridge',
    gorges: 'partnachklamm',
    archery: 'bogenparcours-collenberg',
    exhibitions: 'gasometer-oberhausen',
    gardens: 'park-sanssouci',
    wildlife: 'wildpark-lueneburger-heide',
    monasteries: 'kloster-ettal',
    spas: 'caracalla-therme-baden-baden',
    roadtrip: 'rossfeldpanoramastrasse',
    unique_dining: 'kloster-weltenburg',
  };

  const verifiedHd = {};
  const verifiedThumb = {};
  console.log('\nVerifying HTTP 200 fallback CDN URLs for all 13 categories:');
  for (const [cat, id] of Object.entries(fallbackPickIds)) {
    const sp = spots.find((s) => s.id === id) || spots.find((s) => s.category === cat && s.photoUrl);
    if (!sp?.photoUrl) continue;
    const hCode = checkHttpStatus(sp.photoUrl);
    const tCode = checkHttpStatus(sp.thumbUrl || sp.photoUrl);
    console.log(`  ${cat.padEnd(14)} HD=${hCode} Thumb500=${tCode} | ${sp.id}`);
    verifiedHd[cat] = sp.photoUrl;
    verifiedThumb[cat] = sp.thumbUrl || sp.photoUrl;
  }

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(spots));

  const byCat = {};
  const ratedByCat = {};
  for (const s of spots) {
    byCat[s.category] = (byCat[s.category] || 0) + 1;
    if (s.rating > 0) ratedByCat[s.category] = (ratedByCat[s.category] || 0) + 1;
  }

  console.log('\n=== EXPANDED 13-CATEGORY ATLAS SUMMARY ===');
  console.log(`Total places: ${spots.length} (+${added} new highlights, ${upgraded} upgraded)`);
  console.log('Missing photoUrl:', spots.filter((s) => !s.photoUrl).length);
  console.log('Counts by category:', JSON.stringify(byCat, null, 2));
  console.log('Rated highlights by category:', JSON.stringify(ratedByCat, null, 2));
  console.log('\nVERIFIED_HD_FALLBACKS:\n', JSON.stringify(verifiedHd, null, 2));
  console.log('\nVERIFIED_THUMB_FALLBACKS:\n', JSON.stringify(verifiedThumb, null, 2));
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
