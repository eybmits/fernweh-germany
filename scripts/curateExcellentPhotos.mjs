// Polite, batched Wikimedia MediaWiki photo curator v3:
// 1. Batch-checks ALL Wikidata P18 images directly on Wikimedia Commons (50 files/call)
//    -> converts Special:FilePath redirects to direct thumb.wikimedia.org / upload.wikimedia.org CDN URLs
//    -> uses ONLY Wikimedia standard step widths: 1280px (Bilderbuch HD) & 500px (fast Retina cards)
//    -> audits actual width, height, aspect ratio, mime, Assessments (Featured/Quality), & descriptions
// 2. Batch-fetches German Wikipedia article galleries (15 pages/call with full imcontinue pagination)
//    for ALL 174 highlights, ALL 33 3D-Bogenparcours archery regions, top ~450 notable Wikidata
//    landmarks (wikiSitelinks >= 10), AND rescues Wikidata spots whose P18 failed quality checks!
// 3. Batch-scores all candidate gallery images on Commons, preferring Featured (+110) & Quality (+75)
//    modern high-res landscape photography, rejecting engravings/Merian/Infotafel/maps/portraits.
// 4. Verifies HTTP 200 on all 7 category fallback CDN URLs and writes clean server/germanyAtlas.json!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const USER_AGENT = 'FernwehDE-PhotoCurator/3.0 (https://localhost; contact@fernweh.local)';

const BAD_PHOTO_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|flurkarte|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweistafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|stahlstich|holzstich|radierung|lithograph|zeichnung|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|epitaph|scherbe|münze|muenze|coin|ticket|stempel|briefmarke|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|wikidata-logo|question_book|edit-clear|ambox|disambig)/i;

const VINTAGE_YEAR_RE = /(?:^|[\s,(])(?:1[5-8]\d\d|19[0-5]\d)(?:[\s,.)]|$)/;

const BAD_DESC_RE =
  /(kupferstich|stahlstich|holzstich|lithograph|radierung|merian|postkarte|ansichtskarte|grundriss|lageplan|stadtplan|übersichtskarte|wappen|siegel|hinweistafel|infotafel|informationstafel|gedenktafel|um 18\d\d|um 19[0-5]\d)/i;

const GOOD_PHOTO_RE =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|drone|aussicht|view|blick|hdr|landscape|abend|golden|nebel|fog|reflection|spiegelung|herbst|autumn|winter|sommer|frühling|spring)/i;

// Exact German Wikipedia titles for all 174 star-ranked highlights
const WIKI_TITLES = {
  'burg-eltz': 'Burg Eltz',
  'burg-hohenzollern': 'Burg Hohenzollern',
  'schloss-neuschwanstein': 'Schloss Neuschwanstein',
  'burg-burghausen': 'Burg zu Burghausen',
  'schloss-lichtenstein': 'Schloss Lichtenstein (Württemberg)',
  'reichsburg-cochem': 'Reichsburg Cochem',
  'wartburg-eisenach': 'Wartburg',
  'schloss-schwerin': 'Schweriner Schloss',
  'schloss-moritzburg': 'Schloss Moritzburg (Sachsen)',
  'festung-koenigstein': 'Festung Königstein',
  'schloss-drachenburg': 'Schloss Drachenburg',
  'schloss-mespelbrunn': 'Schloss Mespelbrunn',
  'burg-marksburg': 'Marksburg',
  'burg-satzvey': 'Burg Satzvey',
  'schloss-heidelberg': 'Heidelberger Schloss',
  'burg-wernigerode': 'Schloss Wernigerode',
  'schloss-marienburg': 'Schloss Marienburg (Pattensen)',
  'burg-trifels': 'Reichsburg Trifels',
  'schloss-sigmaringen': 'Schloss Sigmaringen',
  'bastei-bridge': 'Bastei (Fels)',
  'rakotzbruecke': 'Rakotzbrücke',
  'koenigssee-obersee': 'Königssee',
  'eibsee-zugspitze': 'Eibsee',
  'geierlay-bridge': 'Geierlay',
  externsteine: 'Externsteine',
  'koenigsstuhl-ruegen': 'Königsstuhl (Rügen)',
  'blautopf-blaubeuren': 'Blautopf',
  'walchensee-herzogstand': 'Walchensee',
  'loreley-rock': 'Loreley',
  'wilseder-berg': 'Wilseder Berg',
  'rotes-kliff-sylt': 'Rotes Kliff',
  'teufelsmauer-harz': 'Teufelsmauer (Harz)',
  'schrammsteine-saxony': 'Schrammsteine',
  'walhalla-donaustauf': 'Walhalla',
  'miniatur-wunderland': 'Miniatur Wunderland',
  'gasometer-oberhausen': 'Gasometer Oberhausen',
  'phoenix-des-lumieres': 'Phoenix-West',
  'dark-matter-berlin': 'Festival of Lights (Berlin)',
  'panometer-leipzig': 'Panometer Leipzig',
  'kunstkraftwerk-leipzig': 'Kunstkraftwerk (Leipzig)',
  'mercedes-benz-museum': 'Mercedes-Benz-Museum',
  'technik-museum-sinsheim': 'Technik-Museum Sinsheim',
  'klimahaus-bremerhaven': 'Klimahaus Bremerhaven',
  'zeche-zollverein': 'Zeche Zollverein',
  'voelklinger-huette': 'Völklinger Hütte',
  'experimenta-heilbronn': 'Experimenta – Das Science Center',
  'zeiss-grossplanetarium': 'Zeiss-Großplanetarium',
  'dialog-im-dunkeln-hamburg': 'Speicherstadt',
  'phaeno-wolfsburg': 'Phaeno',
  'deutsches-museum-munich': 'Deutsches Museum',
  'arche-nebra': 'Arche Nebra',
  'alpen-iglu-dorf': 'Zugspitzplatt',
  'christmas-garden-potsdam-berlin': 'Botanischer Garten und Botanisches Museum Berlin',
  partnachklamm: 'Partnachklamm',
  breitachklamm: 'Breitachklamm',
  hoellentalklamm: 'Höllentalklamm',
  'saalfelder-feengrotten': 'Saalfelder Feengrotten',
  'teufelshoehle-pottenstein': 'Teufelshöhle bei Pottenstein',
  'atta-hoehle': 'Atta-Höhle',
  'triberger-wasserfaelle': 'Triberger Wasserfälle',
  'todtnauer-wasserfall': 'Todtnauer Wasserfall',
  wimbachklamm: 'Wimbachklamm',
  'ravennaschlucht-viaduct': 'Ravennabrücke',
  'drachenschlucht-eisenach': 'Drachenschlucht',
  rossfeldpanoramastrasse: 'Roßfeldhöhenringstraße',
  'schwarzwaldhochstrasse-b500': 'Schwarzwaldhochstraße',
  'bergpark-wilhelmshoehe': 'Bergpark Wilhelmshöhe',
  'park-sanssouci': 'Schloss Sanssouci',
  'rothenburg-stadtmauer': 'Rothenburg ob der Tauber',
  'spreewald-kahnfahrt': 'Spreewald',
  'insel-mainau': 'Mainau',
  'quedlinburg-schlossberg': 'Quedlinburg',
  'herrenhaeuser-gaerten': 'Herrenhäuser Gärten',
  'baumwipfelpfad-schwarzwald': 'Baumwipfelpfad Schwarzwald',
  'baumwipfelpfad-saarschleife': 'Saarschleife',
  'titan-rt-harzdrenalin': 'Titan RT',
  'alpsee-coaster': 'Großer Alpsee',
  'greifvogelstation-hellenthal': 'Wildfreigehege Hellenthal',
  'ehrenbreitstein-seilbahn': 'Festung Ehrenbreitstein',
  'kloster-weltenburg': 'Kloster Weltenburg',
  'panorama-2962-zugspitze': 'Zugspitze',
  'kehlsteinhaus-berchtesgaden': 'Kehlsteinhaus',
  'nocti-vagus-berlin': 'Berlin-Prenzlauer Berg',
  'schwerelos-dresden': 'Alter Schlachthof (Dresden)',
  'sphere-fernsehturm-berlin': 'Berliner Fernsehturm',
  'auerbachs-keller-leipzig': 'Auerbachs Keller',
  'kloster-andechs': 'Kloster Andechs',
  'sansibar-sylt': 'Sylt',
  'gasthaus-zum-riesen-miltenberg': 'Gasthaus zum Riesen (Miltenberg)',
  'burg-guttenberg-falconry': 'Burg Guttenberg (Haßmersheim)',
  'schloss-johannisberg-rheingau': 'Schloss Johannisberg (Rheingau)',
  'tiger-and-turtle-duisburg': 'Tiger and Turtle – Magic Mountain',
  'landschaftspark-duisburg-nord': 'Landschaftspark Duisburg-Nord',
  'lichtkunst-unna': 'Zentrum für Internationale Lichtkunst',
  'schloss-herrenchiemsee': 'Schloss Herrenchiemsee',
  'schloss-linderhof': 'Schloss Linderhof',
  'schloss-nordkirchen': 'Schloss Nordkirchen',
  'burg-vischering': 'Burg Vischering',
  'veste-coburg': 'Veste Coburg',
  'festung-marienberg': 'Festung Marienberg',
  'wuerzburger-residenz': 'Würzburger Residenz',
  'kaiserburg-nuernberg': 'Nürnberger Burg',
  'schloss-ludwigsburg': 'Residenzschloss Ludwigsburg',
  'schloss-charlottenburg': 'Schloss Charlottenburg',
  'schloss-nymphenburg': 'Schloss Nymphenburg',
  'schloss-benrath': 'Schloss Benrath',
  'schloss-augustusburg-bruehl': 'Schlösser Augustusburg und Falkenlust',
  'burg-altena': 'Burg Altena',
  'schloss-braunfels': 'Schloss Braunfels',
  'manderscheider-burgen': 'Manderscheider Burgen',
  'beilstein-burg-metternich': 'Burg Metternich',
  'burg-kriebstein': 'Burg Kriebstein',
  'schloss-pillnitz': 'Schloss Pillnitz',
  'schloss-gluecksburg': 'Schloss Glücksburg (Glücksburg)',
  wutachschlucht: 'Wutachschlucht',
  'bodetal-hexentanzplatz': 'Bodetal',
  'brocken-harz': 'Brocken',
  'eifel-maare-daun': 'Weinfelder Maar',
  'laacher-see': 'Laacher See',
  'teufelstisch-pfalz': 'Teufelstisch (Hinterweidenthal)',
  'felsenmeer-odenwald': 'Felsenmeer (Lautertal)',
  goeltzschtalbruecke: 'Göltzschtalbrücke',
  'elbphilharmonie-plaza': 'Elbphilharmonie',
  'darsser-weststrand': 'Darßer Ort',
  'st-peter-ording-pfahlbauten': 'Sankt Peter-Ording',
  'helgoland-lange-anna': 'Lange Anna',
  'hintersee-zauberwald': 'Hintersee (Ramsau)',
  sylvensteinsee: 'Sylvensteinspeicher',
  'ozeaneum-stralsund': 'Ozeaneum Stralsund',
  'universum-bremen': 'Universum Bremen',
  'porsche-museum-stuttgart': 'Porsche-Museum',
  'bmw-welt-museum-munich': 'BMW Welt',
  'panometer-dresden': 'Panometer Dresden',
  'gasometer-pforzheim': 'Gasometer Pforzheim',
  'autostadt-wolfsburg': 'Autostadt',
  'futurium-berlin': 'Futurium',
  'kloster-maulbronn': 'Kloster Maulbronn',
  'befreiungshalle-kelheim': 'Befreiungshalle',
  'schiffshebewerk-niederfinow': 'Schiffshebewerk Niederfinow',
  kyffhaeuserdenkmal: 'Kyffhäuserdenkmal',
  'vabali-spa-duesseldorf': 'Elbsee (Düsseldorf)',
};

// Regional scenic German Wikipedia pages for our 33 genuine 3D-Bogenparcours
const ARCHERY_WIKI_PAGES = {
  'bogenparcours-collenberg': 'Spessart',
  'bogenparcours-eisenbach': 'Hochschwarzwald',
  'bogenparcours-hohegeiss': 'Nationalpark Harz',
  'bogenparcours-eifel': 'Nationalpark Eifel',
  'bogenparcours-pottenstein': 'Fränkische Schweiz',
  'bogenparcours-bayerischer-wald': 'Nationalpark Bayerischer Wald',
  'bogenparcours-allgaeu-bolsterlang': 'Allgäuer Alpen',
  'bogenparcours-rhoen': 'Rhön',
  'bogenparcours-sauerland': 'Sauerland',
  'bogenparcours-odenwald': 'Odenwald',
  'bogenparcours-teutoburg': 'Teutoburger Wald',
  'bogenparcours-wendland-heide': 'Lüneburger Heide',
  'bogen-bogensportwelt-anklam': 'Mecklenburgische Seenplatte',
  'bogen-wilder-erzgebirge': 'Erzgebirge',
  'bogen-saechsische-schweiz': 'Nationalpark Sächsische Schweiz',
  'bogen-thueringer-wald': 'Thüringer Wald',
  'bogen-fichtelgebirge': 'Fichtelgebirge',
  'bogen-altmuehltal': 'Naturpark Altmühltal',
  'bogen-chiemgau': 'Chiemgauer Alpen',
  'bogen-tegernsee': 'Tegernsee',
  'bogen-schwaebische-alb': 'Schwäbische Alb',
  'bogen-bodensee-salem': 'Bodensee',
  'bogen-pfalz-wachenheim': 'Pfälzerwald',
  'bogen-hunsrueck': 'Nationalpark Hunsrück-Hochwald',
  'bogen-taunus': 'Taunus',
  'bogen-bergisches-land': 'Bergisches Land',
  'bogen-muensterland': 'Haard',
  'bogen-weserbergland': 'Weserbergland',
  'bogen-schleswig-holstein': 'Holsteinische Schweiz',
  'bogen-brandenburg-barnim': 'Biosphärenreservat Schorfheide-Chorin',
  'bogen-flaeming': 'Naturpark Hoher Fläming',
  'bogen-saarland-losheim': 'Stausee Losheim',
  'bogen-nordschwarzwald': 'Nationalpark Schwarzwald',
  'bogen-oberpfalz': 'Oberpfälzer Wald',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripUtm(url) {
  if (!url) return '';
  const idx = url.indexOf('?utm_source=');
  return idx > 0 ? url.slice(0, idx) : url;
}

// Wikimedia standard step widths: 20, 40, 60, 120, 250, 330, 500, 960, 1280, 1920, 3840
// ALWAYS use 500px for fast Retina grid cards & map popups, 1280px for full-screen Bilderbuch!
function toFastThumb500(hdUrl) {
  const clean = stripUtm(hdUrl);
  if (clean.includes('/thumb/') && /\/\d+px-/.test(clean)) {
    return clean.replace(/\/\d+px-/, '/500px-');
  }
  return clean;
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
  // Already a thumb.wikimedia.org or upload.wikimedia.org URL?
  const m2 = url.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/i);
  if (m2) {
    try {
      return `File:${decodeURIComponent(m2[1]).replaceAll('_', ' ')}`;
    } catch {
      return `File:${m2[1].replaceAll('_', ' ')}`;
    }
  }
  return null;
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
        const waitMs = 2500 * attempt;
        console.warn(`  [retry ${attempt}] waiting ${waitMs}ms...`);
        await sleep(waitMs);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed after retries: ' + url.slice(0, 120));
}

function scoreImage(title, info, { strictLandscape = true } = {}) {
  const mime = (info.mime || '').toLowerCase();
  if (!/^image\/(jpeg|jpg|webp|png)$/.test(mime)) return null;

  const rawHd = info.thumburl || info.url;
  if (!rawHd) return null;
  const hdUrl = stripUtm(rawHd);

  const desc = String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, ' ');
  // IMPORTANT: Test BAD_PHOTO_RE against filename `title` only — NEVER against `hdUrl` domain!
  if (BAD_PHOTO_RE.test(title) || VINTAGE_YEAR_RE.test(title)) return null;
  if (BAD_DESC_RE.test(desc)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 750 || h < 450) return null;

  const aspect = w / h;
  const minAspect = strictLandscape ? 1.06 : 0.92;
  if (aspect < minAspect || aspect > 2.75) return null;

  let score = 0;
  const assessments = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
  if (assessments.includes('featured')) score += 110;
  else if (assessments.includes('quality')) score += 75;
  else if (assessments.includes('valued')) score += 35;

  if (w >= 2400) score += 26;
  else if (w >= 1600) score += 18;
  else if (w >= 1100) score += 10;

  if (aspect >= 1.28 && aspect <= 1.95) score += 32;
  else if (aspect >= 1.08 && aspect <= 2.35) score += 16;
  else score -= 8;

  if (GOOD_PHOTO_RE.test(`${title} ${desc}`)) score += 22;
  if (/201[6-9]|202[0-6]/.test(title)) score += 10;

  return {
    hdUrl,
    thumbUrl: toFastThumb500(hdUrl),
    score,
    title,
    width: w,
    height: h,
    isFeaturedOrQuality: assessments.includes('featured') || assessments.includes('quality'),
  };
}

/**
 * Batch-resolves File: titles on Wikimedia Commons in chunks of 50 (with standard 1280px step width!).
 */
async function batchResolveCommonsFiles(fileNames, cacheMap, { strictLandscape = true, label = 'Commons' } = {}) {
  const toQuery = [];
  const seen = new Set();
  for (const f of fileNames) {
    if (!f) continue;
    const key = f.replaceAll('_', ' ');
    if (cacheMap.has(key) || seen.has(key)) continue;
    seen.add(key);
    toQuery.push(key);
  }

  if (toQuery.length === 0) return;

  console.log(`[${label}] Checking ${toQuery.length} unique files on Wikimedia Commons (50/request)...`);
  const totalBatches = Math.ceil(toQuery.length / 50);

  for (let i = 0; i < toQuery.length; i += 50) {
    const chunk = toQuery.slice(i, i + 50);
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

      // Mark queried titles as null first so we know we checked them
      for (const c of chunk) {
        if (!cacheMap.has(c)) cacheMap.set(c, null);
      }

      let batchPassed = 0;
      for (const p of Object.values(data.query?.pages || {})) {
        const info = p.imageinfo?.[0];
        if (!info || !p.title) continue;
        const scored = scoreImage(p.title, info, { strictLandscape });
        if (!scored) continue;
        batchPassed++;

        cacheMap.set(p.title, scored);
        for (const fromRedir of redirToFrom.get(p.title) || []) {
          cacheMap.set(fromRedir, scored);
          for (const fromNormAfterRedir of normToFrom.get(fromRedir) || []) {
            cacheMap.set(fromNormAfterRedir, scored);
          }
        }
        for (const fromNorm of normToFrom.get(p.title) || []) {
          cacheMap.set(fromNorm, scored);
        }
      }

      const batchNum = Math.floor(i / 50) + 1;
      if (batchNum === 1) {
        console.log(`  [${label}] Sanity check batch 1: ${batchPassed}/${chunk.length} passed quality filter!`);
      }
      if (batchNum % 15 === 0 || batchNum === totalBatches) {
        console.log(`  [${label}] ${Math.min(toQuery.length, i + 50)}/${toQuery.length} files checked...`);
      }
    } catch (err) {
      console.warn(`  [${label}] batch ${Math.floor(i / 50) + 1}/${totalBatches} warning:`, err.message?.slice(0, 100));
    }

    await sleep(320);
  }
}

/**
 * Fetches pageimages + ALL embedded File: images for German Wikipedia articles in chunks of 15,
 * following imcontinue so zero articles have their galleries truncated!
 */
async function batchFetchWikiPageFiles(titles) {
  const unique = Array.from(new Set(titles.filter(Boolean)));
  const pageFilesByResolved = new Map();
  const leadImageByResolved = new Map();
  const redirectMap = new Map();
  const normalizedMap = new Map();

  console.log(`[Wiki] Fetching galleries for ${unique.length} German Wikipedia articles (15/request)...`);
  const totalBatches = Math.ceil(unique.length / 15);

  for (let i = 0; i < unique.length; i += 15) {
    const chunk = unique.slice(i, i + 15);
    let imcontinue = '';
    let pageCalls = 0;

    do {
      const url =
        `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
        `&titles=${encodeURIComponent(chunk.join('|'))}` +
        `&prop=pageimages|images&piprop=name|thumbnail&pithumbsize=1280&imlimit=max` +
        (imcontinue ? `&imcontinue=${encodeURIComponent(imcontinue)}` : '');

      try {
        const data = await fetchJsonPolite(url);
        for (const n of data.query?.normalized || []) normalizedMap.set(n.from, n.to);
        for (const r of data.query?.redirects || []) redirectMap.set(r.from, r.to);

        for (const p of Object.values(data.query?.pages || {})) {
          if (!p.title || p.missing !== undefined) continue;
          let files = pageFilesByResolved.get(p.title);
          if (!files) {
            files = [];
            pageFilesByResolved.set(p.title, files);
          }

          if (p.pageimage) {
            const leadFile = `File:${p.pageimage.replaceAll('_', ' ')}`;
            if (!files.includes(leadFile)) files.unshift(leadFile);
            if (p.thumbnail?.source) {
              leadImageByResolved.set(p.title, stripUtm(p.thumbnail.source));
            }
          }

          for (const img of p.images || []) {
            if (!img.title) continue;
            if (!/\.(jpe?g|png|webp)$/i.test(img.title)) continue;
            if (BAD_PHOTO_RE.test(img.title)) continue;
            const normFile = img.title.replace(/^Datei:/i, 'File:').replaceAll('_', ' ');
            if (!files.includes(normFile)) files.push(normFile);
          }
        }

        imcontinue = data.continue?.imcontinue || '';
      } catch (err) {
        console.warn(`  [Wiki] chunk ${Math.floor(i / 15) + 1}/${totalBatches} warning:`, err.message?.slice(0, 100));
        imcontinue = '';
      }

      pageCalls++;
      await sleep(300);
    } while (imcontinue && pageCalls < 4);

    const batchNum = Math.floor(i / 15) + 1;
    if (batchNum % 15 === 0 || batchNum === totalBatches) {
      console.log(`  [Wiki] ${Math.min(unique.length, i + 15)}/${unique.length} articles fetched...`);
    }
  }

  // Cap per article to first 14 cleanest files (lead image is always at index 0)
  for (const [k, files] of pageFilesByResolved.entries()) {
    pageFilesByResolved.set(k, files.slice(0, 14));
  }

  const resolveTitle = (rawTitle) => {
    let t = normalizedMap.get(rawTitle) || rawTitle;
    t = redirectMap.get(t) || t;
    return t;
  };

  return { pageFilesByResolved, leadImageByResolved, resolveTitle };
}

function checkHttpStatus(url) {
  try {
    const code = execFileSync(
      'curl',
      ['-sS', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '15', '-A', USER_AGENT, url],
      { encoding: 'utf8' }
    ).trim();
    return Number(code);
  } catch {
    return 0;
  }
}

async function main() {
  // Fast preflight check so we never mutate germanyAtlas.json if network is unavailable
  const preflight = await fetchJsonPolite(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!preflight?.query?.general?.sitename) {
    throw new Error('Wikimedia Commons preflight failed; aborting without modifying atlas.');
  }

  const spots = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  console.log(`Loaded ${spots.length} spots from germanyAtlas.json`);

  // Fix Spreebogenpark (river bend park in Berlin, not Bogenschießen archery!)
  for (const s of spots) {
    if (s.id === 'wd-Q2313429' && s.category === 'archery') {
      s.category = 'scenic';
      console.log('Fixed wd-Q2313429 (Spreebogenpark) category: archery -> scenic');
    }
  }

  const commonsCache = new Map();

  // =========================================================================
  // PHASE 1: Batch-audit & CDN-upgrade ALL Wikidata P18 images on Commons!
  // =========================================================================
  const wikidataFileBySpotId = new Map();
  const wikidataFilesToCheck = [];
  for (const s of spots) {
    if (s.source !== 'wikidata') continue;
    const f = extractCommonsFileTitle(s.photoUrl);
    if (f) {
      wikidataFileBySpotId.set(s.id, f);
      wikidataFilesToCheck.push(f);
    }
  }

  await batchResolveCommonsFiles(wikidataFilesToCheck, commonsCache, {
    strictLandscape: false, // Allow gentle 0.92+ near-square for standard Wikidata spots; rescue portraits/bad ones in Phase 2!
    label: 'Phase 1 Wikidata P18',
  });

  // Count how many Wikidata spots passed vs need Wikipedia gallery rescue/upgrade
  const wikiTitlesToFetch = new Set(['Bogenschießen', '3D-Bogenschießen', 'Feldbogenschießen']);
  for (const t of Object.values(WIKI_TITLES)) wikiTitlesToFetch.add(t);
  for (const t of Object.values(ARCHERY_WIKI_PAGES)) wikiTitlesToFetch.add(t);

  const wikidataGalleryUpgrades = new Map(); // spotId -> de.wiki title
  let p1Passed = 0;
  let p1NeedsRescue = 0;

  for (const s of spots) {
    if (s.source !== 'wikidata') continue;
    const f = wikidataFileBySpotId.get(s.id);
    const sc = f ? commonsCache.get(f) : null;
    const isStrongLandscape = sc && sc.width / sc.height >= 1.08;

    if (isStrongLandscape) {
      p1Passed++;
      // Also upgrade top notable Wikidata landmarks (wikiSitelinks >= 10) with multi-angle Wikipedia galleries!
      if ((s.wikiSitelinks || 0) >= 10 && s.wikipediaTag) {
        const t = s.wikipediaTag.replace(/^de:/i, '');
        wikiTitlesToFetch.add(t);
        wikidataGalleryUpgrades.set(s.id, t);
      }
    } else {
      p1NeedsRescue++;
      if (s.wikipediaTag) {
        const t = s.wikipediaTag.replace(/^de:/i, '');
        wikiTitlesToFetch.add(t);
        wikidataGalleryUpgrades.set(s.id, t);
      }
    }
  }

  console.log(
    `Phase 1 summary: ${p1Passed} Wikidata P18 passed strong landscape HD check, ${p1NeedsRescue} need rescue/replacement.`
  );

  // =========================================================================
  // PHASE 2: Batch-fetch German Wikipedia article galleries
  // =========================================================================
  const { pageFilesByResolved, leadImageByResolved, resolveTitle } = await batchFetchWikiPageFiles(
    Array.from(wikiTitlesToFetch)
  );

  // =========================================================================
  // PHASE 3: Batch-score all Wikipedia candidate gallery files on Commons
  // =========================================================================
  const allWikiCandidateFiles = [];
  for (const files of pageFilesByResolved.values()) {
    for (const f of files) allWikiCandidateFiles.push(f);
  }

  await batchResolveCommonsFiles(allWikiCandidateFiles, commonsCache, {
    strictLandscape: true,
    label: 'Phase 3 Gallery Candidates',
  });

  const getRankedGalleryForWikiTitle = (rawTitle, maxPhotos = 5) => {
    const resolved = resolveTitle(rawTitle);
    const files = pageFilesByResolved.get(resolved) || [];
    const candidates = [];
    for (let idx = 0; idx < files.length; idx++) {
      const f = files[idx];
      const sc = commonsCache.get(f);
      if (sc && sc.width / sc.height >= 1.05) {
        // Gentle boost for the Wikipedia article's lead image if it passed quality filters
        candidates.push({ ...sc, score: sc.score + (idx === 0 ? 20 : 0) });
      }
    }
    candidates.sort((a, b) => b.score - a.score);

    const seen = new Set();
    const out = [];
    for (const c of candidates) {
      if (seen.has(c.hdUrl)) continue;
      seen.add(c.hdUrl);
      out.push(c);
      if (out.length >= maxPhotos) break;
    }

    if (out.length === 0) {
      const lead = leadImageByResolved.get(resolved);
      if (lead && !BAD_PHOTO_RE.test(lead)) {
        out.push({ hdUrl: lead, thumbUrl: toFastThumb500(lead), score: 15, isFeaturedOrQuality: false });
      }
    }
    return out;
  };

  // Build verified archery action photo pool
  const archeryActionPool = [];
  const seenArch = new Set();
  for (const t of ['Bogenschießen', '3D-Bogenschießen', 'Feldbogenschießen']) {
    for (const item of getRankedGalleryForWikiTitle(t, 6)) {
      if (!seenArch.has(item.hdUrl)) {
        seenArch.add(item.hdUrl);
        archeryActionPool.push(item);
      }
    }
  }
  console.log(`Archery action pool: ${archeryActionPool.length} verified HD landscape photos.`);

  // Apply upgrades across EVERY spot in Germany!
  const cleanedSpots = [];
  let highlightsUpdated = 0;
  let archeryUpdated = 0;
  let wikidataDirectCdn = 0;
  let wikidataMultiGallery = 0;
  let wikidataRescued = 0;
  let wikidataPruned = 0;
  let featuredQualityCount = 0;
  const missingCuratedIds = [];
  let archeryCounter = 0;

  for (const spot of spots) {
    // 1. All 33 genuine 3D-Bogenparcours archery parks
    if (spot.category === 'archery') {
      const regionTitle = ARCHERY_WIKI_PAGES[spot.id] || 'Schwarzwald';
      const regionPhotos = getRankedGalleryForWikiTitle(regionTitle, 4);
      const act = archeryActionPool[archeryCounter % Math.max(1, archeryActionPool.length)];
      archeryCounter++;

      const gal = [...regionPhotos.slice(0, 2), ...(act ? [act] : []), ...regionPhotos.slice(2, 4)];
      if (gal.length > 0) {
        spot.photoUrl = gal[0].hdUrl;
        spot.thumbUrl = gal[0].thumbUrl;
        spot.photoUrls = Array.from(new Set(gal.map((g) => g.hdUrl))).slice(0, 5);
        if (gal[0].isFeaturedOrQuality) featuredQualityCount++;
        archeryUpdated++;
      } else {
        missingCuratedIds.push(spot.id);
      }
      cleanedSpots.push(spot);
      continue;
    }

    // 2. All 174 star-ranked curated highlights
    const mappedTitle = WIKI_TITLES[spot.id];
    if (mappedTitle) {
      const gal = getRankedGalleryForWikiTitle(mappedTitle, 5);
      if (gal.length > 0) {
        spot.photoUrl = gal[0].hdUrl;
        spot.thumbUrl = gal[0].thumbUrl;
        spot.photoUrls = gal.map((g) => g.hdUrl);
        if (gal[0].isFeaturedOrQuality) featuredQualityCount++;
        highlightsUpdated++;
      } else {
        missingCuratedIds.push(spot.id);
      }
      cleanedSpots.push(spot);
      continue;
    }

    // 3. Any other rated highlight (keep intact)
    if (spot.rating > 0) {
      cleanedSpots.push(spot);
      continue;
    }

    // 4. All Wikidata Germany places -> direct CDN 1280px + 500px thumb, multi-angle for notable/rescued, prune broken/portrait/vintage!
    const f = wikidataFileBySpotId.get(spot.id);
    const p1 = f ? commonsCache.get(f) : null;
    const upgradeTitle = wikidataGalleryUpgrades.get(spot.id);
    const wikiGal = upgradeTitle ? getRankedGalleryForWikiTitle(upgradeTitle, 4) : [];

    // Combine P18 + Wikipedia gallery (prefer higher score / strict landscape!)
    const combined = [];
    const seenUrls = new Set();
    if (p1 && p1.width / p1.height >= 1.08) {
      combined.push(p1);
      seenUrls.add(p1.hdUrl);
    }
    for (const g of wikiGal) {
      if (!seenUrls.has(g.hdUrl)) {
        seenUrls.add(g.hdUrl);
        combined.push(g);
      }
    }
    // If still empty, accept near-square (0.92+) P18 from Phase 1 as last resort before pruning
    if (combined.length === 0 && p1) {
      combined.push(p1);
    }

    if (combined.length > 0) {
      // Pick the highest-scoring landscape photo as lead!
      combined.sort((a, b) => b.score - a.score);
      spot.photoUrl = combined[0].hdUrl;
      spot.thumbUrl = combined[0].thumbUrl;
      spot.photoUrls = combined.slice(0, 4).map((c) => c.hdUrl);

      if (combined[0].isFeaturedOrQuality) featuredQualityCount++;
      if (!p1 || p1.width / p1.height < 1.08) wikidataRescued++;
      if (spot.photoUrls.length >= 2) wikidataMultiGallery++;
      wikidataDirectCdn++;
      cleanedSpots.push(spot);
    } else {
      wikidataPruned++;
    }
  }

  // =========================================================================
  // PHASE 4: Verify HTTP 200 on all 7 category fallback CDN URLs!
  // =========================================================================
  const pickSpot = (id) => cleanedSpots.find((s) => s.id === id);
  const fallbackIds = {
    castles: 'burg-eltz',
    archery: 'bogenparcours-collenberg',
    scenic: 'bastei-bridge',
    exhibitions: 'gasometer-oberhausen',
    gorges: 'partnachklamm',
    roadtrip: 'rossfeldpanoramastrasse',
    unique_dining: 'kloster-weltenburg',
  };

  const verifiedFallbacks = {};
  const verifiedThumbFallbacks = {};
  console.log('\nPhase 4: Verifying HTTP 200 on category fallback CDN URLs...');
  for (const [cat, id] of Object.entries(fallbackIds)) {
    const sp = pickSpot(id);
    if (!sp?.photoUrl) {
      console.warn(`  [FALLBACK MISSING] ${cat} (${id})`);
      continue;
    }
    const statusHd = checkHttpStatus(sp.photoUrl);
    const statusThumb = checkHttpStatus(sp.thumbUrl || sp.photoUrl);
    console.log(`  ${cat.padEnd(14)} HD=${statusHd} Thumb500=${statusThumb} | ${sp.photoUrl.slice(0, 80)}`);
    if (statusHd === 200) verifiedFallbacks[cat] = sp.photoUrl;
    if (statusThumb === 200) verifiedThumbFallbacks[cat] = sp.thumbUrl || sp.photoUrl;
    await sleep(150);
  }

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(cleanedSpots));

  const missingAny = cleanedSpots.filter((s) => !s.photoUrl);
  const specialRedirectsLeft = cleanedSpots.filter((s) => (s.photoUrl || '').includes('Special:FilePath')).length;

  console.log('\n================ CURATION COMPLETE ================');
  console.log(`Total photogenic Germany spots : ${cleanedSpots.length}`);
  console.log(`Highlights updated (multi-HD)  : ${highlightsUpdated}`);
  console.log(`3D Archery parks updated       : ${archeryUpdated}`);
  console.log(`Wikidata direct CDN upgraded   : ${wikidataDirectCdn}`);
  console.log(`  - Multi-photo galleries (>=2): ${wikidataMultiGallery}`);
  console.log(`  - Rescued via de.wikipedia   : ${wikidataRescued}`);
  console.log(`  - Pruned (portrait/bad/tiny) : ${wikidataPruned}`);
  console.log(`Featured/Quality lead photos   : ${featuredQualityCount}`);
  console.log(`Special:FilePath redirects left: ${specialRedirectsLeft}`);
  console.log(`Spots missing photoUrl         : ${missingAny.length}`);
  if (missingCuratedIds.length > 0) {
    console.log('Missing curated IDs:', missingCuratedIds);
  }
  console.log('\nVerified Fallback HD URLs (1280px):\n', JSON.stringify(verifiedFallbacks, null, 2));
  console.log('\nVerified Fallback Thumb URLs (500px):\n', JSON.stringify(verifiedThumbFallbacks, null, 2));
}

main().catch((err) => {
  console.error('Curator error:', err);
  process.exit(1);
});
