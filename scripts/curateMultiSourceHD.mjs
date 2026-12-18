// Multi-Source Real Full-HD Photography Curator:
// 1. Upgrades Wikimedia galleries for ALL 197 star-ranked highlights + top ~1,200 notable
//    Germany landmarks from 1280px -> 1920px Full HD (using MediaWiki iiurlwidth=1920 so
//    smaller native images never 400!), keeping 500px Retina thumbnails for fast grid cards.
// 2. Harvests REAL press og:image hero photos from official German venue websites for modern
//    spas, immersive exhibitions, wildlife sanctuaries & iconic venues (verified HTTP 200 +
//    real image dimensions >= 900x480 landscape!).
// 3. Harvests REAL DSLR travel photographs from Flickr's public photography feed
//    (live.staticflickr.com 1024px _b.jpg, verified HTTP 200 + true JPEG dimensions landscape!)
//    to enrich events, 3D archery parks, exhibitions, thermal spas, and flagship highlights!
// 4. Expands ~1,100 single-photo notable Germany landmarks (wikiSitelinks >= 6) into rich
//    3-5 angle Full-HD galleries via batched German Wikipedia + Commons 1920px queries!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const UA = 'Mozilla/5.0 (compatible; FernwehDE-PhotoCurator/4.0; +https://eybmits.github.io/fernweh-germany/)';

const BAD_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|flurkarte|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweistafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|stahlstich|holzstich|radierung|lithograph|zeichnung|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|epitaph|scherbe|münze|muenze|coin|ticket|stempel|briefmarke|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|wikidata-logo|question_book|edit-clear|ambox|disambig|360x180|360gx180g|equirectangular|stereoskopie|tombleson|wandmalerei|eingang|entrance|kasse|gemälde|gemaelde|painting|oil_on_canvas|malerei|klärteich|ave_ostalpen|lange_städte|decke_der|ceiling|plakat|poster|flyer|banner|favicon|avatar|placeholder|default-og|share-logo)/i;

const VINTAGE_YEAR_RE = /(?:^|[\s,(])(?:1[5-8]\d\d|19[0-5]\d)(?:[\s,.)]|$)/;

const GOOD_RE =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|drone|hdr|golden|abend|nacht|night|blue_hour|spiegelung|reflection|herbst|autumn|winter|sommer|sonnig|sunny)/i;

// Official press websites for modern German venues/spas/exhibitions/wildlife parks
const OFFICIAL_SITES = {
  'therme-erding': 'https://www.therme-erding.de/',
  'vabali-spa-berlin': 'https://www.vabali.de/berlin/',
  'vabali-spa-duesseldorf': 'https://www.vabali.de/duesseldorf/',
  'vabali-spa-hamburg': 'https://www.vabali.de/hamburg/',
  'therme-euskirchen': 'https://www.badewelt-euskirchen.de/',
  'thermen-badewelt-sinsheim': 'https://www.badewelt-sinsheim.de/',
  'caracalla-therme-baden-baden': 'https://www.carasana.de/de/caracalla-therme/startseite/',
  'liquidrom-berlin': 'https://www.liquidrom-berlin.de/',
  'kristall-therme-schwangau': 'https://www.kristalltherme-schwangau.de/',
  'rupertustherme-bad-reichenhall': 'https://www.rupertustherme.de/',
  'carolus-thermen-aachen': 'https://www.carolus-thermen.de/',
  'bali-therme-bad-oeynhausen': 'https://www.balitherme.de/',
  'dark-matter-berlin': 'https://www.darkmatter.berlin/',
  'phoenix-des-lumieres': 'https://www.phoenix-lumieres.com/de',
  'kunstkraftwerk-leipzig': 'https://www.kunstkraftwerk-leipzig.com/',
  'miniatur-wunderland': 'https://www.miniatur-wunderland.de/',
  'autostadt-wolfsburg': 'https://www.autostadt.de/',
  'gasometer-oberhausen': 'https://www.gasometer.de/',
  'panometer-leipzig': 'https://www.panometer.de/homepage',
  'panometer-dresden': 'https://www.panometer-dresden.de/',
  'wildpark-lueneburger-heide': 'https://www.wild-park.de/',
  'wolf-baerenpark-schwarzwald': 'https://www.baer.de/projekte/alternativer-wolf-und-baerenpark-schwarzwald',
  'affenberg-salem': 'https://www.affenberg-salem.de/',
  'baerenwald-mueritz': 'https://www.baerenwald-mueritz.de/',
  'adlerwarte-berlebeck': 'https://www.detmold-adlerwarte.de/',
  'wildpark-poing': 'https://www.wildpark-poing.de/',
  'greifvogelstation-hellenthal': 'https://www.greifvogelstation-hellenthal.de/',
  'dialog-im-dunkeln-hamburg': 'https://dialog-in-hamburg.de/',
  'christmas-garden-potsdam-berlin': 'https://www.christmas-garden.de/berlin/',
  'alpen-iglu-dorf': 'https://www.iglu-dorf.com/de/standorte/zugspitze',
  'titan-rt-harzdrenalin': 'https://titanrt.de/',
  'baumwipfelpfad-schwarzwald': 'https://treetop-walks.com/schwarzwald/',
  'baumwipfelpfad-saarschleife': 'https://treetop-walks.com/saarschleife/',
  'nocti-vagus-berlin': 'https://www.noctivagus.com/',
};

// Flickr public tag searches for rich real DSLR photography of flagship venues & experiences
const FLICKR_TAG_QUERIES = {
  'autostadt-wolfsburg': 'autostadt,wolfsburg',
  'miniatur-wunderland': 'miniaturwunderland,hamburg',
  'gasometer-oberhausen': 'gasometer,oberhausen',
  'elbphilharmonie-plaza': 'elbphilharmonie,hamburg',
  'schloss-neuschwanstein': 'neuschwanstein,castle',
  'burg-eltz': 'burgeltz',
  'burg-hohenzollern': 'hohenzollern,castle',
  'bastei-bridge': 'bastei,saxony',
  'rakotzbruecke': 'rakotzbruecke',
  'koenigssee-obersee': 'koenigssee,bartholomae',
  'eibsee-zugspitze': 'eibsee,zugspitze',
  'partnachklamm': 'partnachklamm',
  'breitachklamm': 'breitachklamm',
  'geierlay-bridge': 'geierlay',
  'blautopf-blaubeuren': 'blautopf',
  'park-sanssouci': 'sanssouci,potsdam',
  'schloss-schwerin': 'schwerin,castle',
  'schloss-heidelberg': 'heidelberg,castle',
  'rothenburg-stadtmauer': 'rothenburg,tauber',
  'zeche-zollverein': 'zollverein,essen',
  'landschaftspark-duisburg-nord': 'landschaftspark,duisburg',
  'tiger-and-turtle-duisburg': 'tigerandturtle,duisburg',
  'mercedes-benz-museum': 'mercedesbenzmuseum,stuttgart',
  'porsche-museum-stuttgart': 'porschemuseum,stuttgart',
  'bmw-welt-museum-munich': 'bmwwelt,munich',
  'saarschleife': 'saarschleife',
  'baumwipfelpfad-saarschleife': 'saarschleife',
  'therme-erding': 'thermeerding',
  'wildpark-lueneburger-heide': 'lueneburgerheide,wildpark',
  'darsser-weststrand': 'darss,weststrand',
  'koenigsstuhl-ruegen': 'ruegen,kreidefelsen',
  'helgoland-lange-anna': 'helgoland,langeanna',
  'externsteine': 'externsteine',
  'walchensee-herzogstand': 'walchensee',
  'schloss-linderhof': 'linderhof',
  'schloss-moritzburg': 'moritzburg',
  'festung-koenigstein': 'festungkoenigstein',
  'wartburg-eisenach': 'wartburg,eisenach',
  'reichsburg-cochem': 'cochem,reichsburg',
  'schloss-drachenburg': 'drachenburg',
  'schloss-lichtenstein': 'schlosslichtenstein',
  'spreewald-kahnfahrt': 'spreewald',
  'insel-mainau': 'mainau,bodensee',
  'bergpark-wilhelmshoehe': 'wilhelmshoehe,kassel',
  'herrenhaeuser-gaerten': 'herrenhausen,hannover',
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripUtm(u) {
  const i = (u || '').indexOf('?utm_source=');
  return i > 0 ? u.slice(0, i) : u || '';
}

function toThumb500(u) {
  const c = stripUtm(u);
  if (c.includes('/thumb/') && /\/\d+px-/.test(c)) {
    return c.replace(/\/\d+px-/, '/500px-');
  }
  if (c.includes('live.staticflickr.com/') && /_b\.jpg$/i.test(c)) {
    return c.replace(/_b\.jpg$/i, '_z.jpg');
  }
  return c;
}

function extractCommonsFileFromUrl(url) {
  if (!url) return null;
  const m = url.match(/\/commons\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/?]+)/i);
  if (m) {
    try {
      return `File:${decodeURIComponent(m[1]).replaceAll('_', ' ')}`;
    } catch {
      return `File:${m[1].replaceAll('_', ' ')}`;
    }
  }
  return null;
}

async function fetchJsonPolite(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const out = execFileSync(
        'curl',
        ['-sS', '-f', '-L', '--max-time', '25', '-A', UA, url],
        { encoding: 'utf8', maxBuffer: 30 * 1024 * 1024 }
      );
      return JSON.parse(out);
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('429') || msg.includes('503') || msg.includes('502')) {
        await sleep(2800 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed after retries: ' + url.slice(0, 120));
}

// Parse true pixel width & height from first 64KB of a JPEG/PNG/WebP image buffer!
function probeImageUrl(url) {
  if (!url || !/^https:\/\//i.test(url)) return null;
  if (BAD_RE.test(url)) return null;
  try {
    const buf = execFileSync(
      'curl',
      ['-sS', '-f', '-L', '--max-time', '10', '--range', '0-65535', '-A', UA, url],
      { maxBuffer: 1024 * 1024 }
    );
    if (!buf || buf.length < 32) return null;

    // PNG: 89 50 4E 47 ... IHDR width@16, height@20
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      return { w, h, type: 'png' };
    }

    // WebP: RIFF....WEBP
    if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
      const chunk = buf.toString('ascii', 12, 16);
      if (chunk === 'VP8X' && buf.length >= 30) {
        const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
        const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
        return { w, h, type: 'webp' };
      }
      if (chunk === 'VP8 ' && buf.length >= 30) {
        const w = buf.readUInt16LE(26) & 0x3fff;
        const h = buf.readUInt16LE(28) & 0x3fff;
        return { w, h, type: 'webp' };
      }
      if (chunk === 'VP8L' && buf.length >= 25) {
        const bits = buf.readUInt32LE(21);
        const w = (bits & 0x3fff) + 1;
        const h = ((bits >> 14) & 0x3fff) + 1;
        return { w, h, type: 'webp' };
      }
    }

    // JPEG: FF D8 ... scan for SOF0/SOF1/SOF2 (C0/C1/C2)
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) {
          i++;
          continue;
        }
        while (i < buf.length && buf[i] === 0xff) i++;
        if (i >= buf.length) break;
        const marker = buf[i++];
        if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
        if (i + 2 > buf.length) break;
        const segLen = buf.readUInt16BE(i);
        if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
          if (i + 7 <= buf.length) {
            const h = buf.readUInt16BE(i + 3);
            const w = buf.readUInt16BE(i + 5);
            return { w, h, type: 'jpeg' };
          }
        }
        if (segLen < 2) break;
        i += segLen;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function fetchOfficialOgImage(siteUrl) {
  try {
    const html = execFileSync(
      'curl',
      ['-sS', '-f', '-L', '--max-time', '12', '--max-filesize', '1500000', '-A', UA, siteUrl],
      { encoding: 'utf8', maxBuffer: 3 * 1024 * 1024 }
    );
    const candidates = [];
    const patterns = [
      /<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/gi,
      /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image(?::secure_url)?["']/gi,
      /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/gi,
    ];
    for (const re of patterns) {
      let m;
      while ((m = re.exec(html)) !== null) {
        let raw = m[1].replaceAll('&amp;', '&').trim();
        if (!raw) continue;
        try {
          raw = new URL(raw, siteUrl).href;
        } catch {
          continue;
        }
        if (!candidates.includes(raw)) candidates.push(raw);
      }
    }
    for (const cand of candidates.slice(0, 3)) {
      if (BAD_RE.test(cand) || /\.svg(\?|$)/i.test(cand)) continue;
      const dims = probeImageUrl(cand);
      if (!dims) continue;
      const aspect = dims.w / dims.h;
      if (dims.w >= 960 && dims.h >= 500 && aspect >= 1.2 && aspect <= 2.4) {
        return { url: cand, w: dims.w, h: dims.h };
      }
    }
  } catch {
    // ignore unreachable or protected sites
  }
  return null;
}

function fetchFlickrRealPhotos(tags, maxCount = 3) {
  try {
    const url = `https://api.flickr.com/services/feeds/photos_public.gne?format=json&nojsoncallback=1&tags=${encodeURIComponent(tags)}&tagmode=all`;
    const raw = execFileSync(
      'curl',
      ['-sS', '-f', '-L', '--max-time', '15', '-A', UA, url],
      { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }
    );
    const data = JSON.parse(raw);
    const good = [];
    for (const item of (data.items || []).slice(0, 10)) {
      const title = String(item.title || '');
      if (BAD_RE.test(title) || /(selfie|portrait|me\b|dog|cat|food|lunch|beer|menu|car\b|auto\b|ticket|bus\b)/i.test(title)) {
        continue;
      }
      const mUrl = item.media?.m;
      if (!mUrl || !mUrl.includes('live.staticflickr.com/')) continue;
      const bUrl = mUrl.replace(/_m\.jpg$/i, '_b.jpg');
      const dims = probeImageUrl(bUrl);
      if (!dims) continue;
      const aspect = dims.w / dims.h;
      if (dims.w >= 900 && dims.h >= 520 && aspect >= 1.25 && aspect <= 2.2) {
        good.push({ url: bUrl, w: dims.w, h: dims.h, title });
        if (good.length >= maxCount) break;
      }
    }
    return good;
  } catch {
    return [];
  }
}

function scoreCommonsInfo(title, info) {
  const mime = (info.mime || '').toLowerCase();
  if (!/^image\/(jpeg|jpg|webp|png)$/.test(mime)) return null;
  const rawHd = info.thumburl || info.url;
  if (!rawHd) return null;
  const hdUrl = stripUtm(rawHd);
  const desc = String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, ' ');
  if (BAD_RE.test(title) || VINTAGE_YEAR_RE.test(title) || BAD_RE.test(desc)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 850 || h < 500) return null;
  const aspect = w / h;
  if (aspect < 1.12 || aspect > 2.45) return null;

  const assess = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
  let score = 0;
  if (assess.includes('featured')) score += 140;
  else if (assess.includes('quality')) score += 90;
  else if (assess.includes('valued')) score += 45;
  if (w >= 2600) score += 28;
  else if (w >= 1920) score += 22;
  else if (w >= 1400) score += 14;
  if (aspect >= 1.3 && aspect <= 1.88) score += 32;
  else score += 12;
  if (GOOD_RE.test(`${title} ${desc}`)) score += 24;
  if (/201[6-9]|202[0-6]/.test(title)) score += 12;

  return { hdUrl, thumbUrl: toThumb500(hdUrl), score, w, h, title };
}

async function batchUpgradeCommons1920(fileNames, cacheMap, label) {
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

  console.log(`[${label}] Fetching 1920px Full-HD metadata for ${toQuery.length} Commons files (50/req)...`);
  const totalBatches = Math.ceil(toQuery.length / 50);

  for (let i = 0; i < toQuery.length; i += 50) {
    const chunk = toQuery.slice(i, i + 50);
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments|ImageDescription&iiurlwidth=1920`;

    try {
      const data = await fetchJsonPolite(url);
      const norm = new Map();
      for (const n of data.query?.normalized || []) {
        const list = norm.get(n.to) || [];
        list.push(n.from);
        norm.set(n.to, list);
      }
      const redir = new Map();
      for (const r of data.query?.redirects || []) {
        const list = redir.get(r.to) || [];
        list.push(r.from);
        redir.set(r.to, list);
      }
      for (const c of chunk) if (!cacheMap.has(c)) cacheMap.set(c, null);

      for (const p of Object.values(data.query?.pages || {})) {
        const info = p.imageinfo?.[0];
        if (!info || !p.title) continue;
        const sc = scoreCommonsInfo(p.title, info);
        if (!sc) continue;
        cacheMap.set(p.title, sc);
        for (const fr of redir.get(p.title) || []) {
          cacheMap.set(fr, sc);
          for (const fn of norm.get(fr) || []) cacheMap.set(fn, sc);
        }
        for (const fn of norm.get(p.title) || []) cacheMap.set(fn, sc);
      }
    } catch (err) {
      console.warn(`  [${label}] batch ${Math.floor(i / 50) + 1}/${totalBatches}:`, err.message?.slice(0, 80));
    }
    const b = Math.floor(i / 50) + 1;
    if (b % 12 === 0 || b === totalBatches) {
      console.log(`  [${label}] ${Math.min(toQuery.length, i + 50)}/${toQuery.length} files processed...`);
    }
    await sleep(300);
  }
}

async function main() {
  // Fast preflight
  const pre = await fetchJsonPolite(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('Network unavailable');

  const spots = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  const byId = new Map(spots.map((s) => [s.id, s]));
  const commons1920Cache = new Map();

  // =========================================================================
  // STAGE 1: Upgrade ALL 197 star-ranked highlights' existing Commons URLs -> 1920px Full HD!
  // =========================================================================
  const ratedSpots = spots.filter((s) => s.rating > 0);
  const ratedFiles = [];
  for (const s of ratedSpots) {
    for (const u of s.photoUrls || [s.photoUrl]) {
      const f = extractCommonsFileFromUrl(u);
      if (f) ratedFiles.push(f);
    }
  }
  await batchUpgradeCommons1920(ratedFiles, commons1920Cache, 'Stage 1 Highlights -> 1920px Full HD');

  let hdUpgradedCount = 0;
  for (const s of ratedSpots) {
    const nextUrls = [];
    for (const u of s.photoUrls || [s.photoUrl]) {
      const f = extractCommonsFileFromUrl(u);
      const sc = f ? commons1920Cache.get(f) : null;
      const finalUrl = sc ? sc.hdUrl : u;
      if (finalUrl && !nextUrls.includes(finalUrl)) nextUrls.push(finalUrl);
    }
    if (nextUrls.length > 0) {
      s.photoUrls = nextUrls.slice(0, 5);
      s.photoUrl = nextUrls[0];
      s.thumbUrl = toThumb500(nextUrls[0]);
      if (s.photoUrl.includes('1920px-')) hdUpgradedCount++;
    }
  }
  console.log(`  -> ${hdUpgradedCount}/${ratedSpots.length} star highlights upgraded to crisp 1920px Full HD!\n`);

  // =========================================================================
  // STAGE 2: Fetch verified high-res official press og:image hero photos for modern venues/spas/events!
  // =========================================================================
  console.log(`Stage 2: Checking official press hero photos for ${Object.keys(OFFICIAL_SITES).length} modern German venues/spas/events...`);
  let officialAdded = 0;
  for (const [id, siteUrl] of Object.entries(OFFICIAL_SITES)) {
    const spot = byId.get(id);
    if (!spot) continue;
    const hit = fetchOfficialOgImage(siteUrl);
    if (hit) {
      const cur = (spot.photoUrls || [spot.photoUrl]).filter(Boolean);
      // Put official venue hero photo as #1 for spas/immersive venues/wildlife parks where Wikimedia only has park exteriors,
      // and as #2 for landmarks that already have Featured Wikimedia photos!
      const leadOfficial =
        spot.category === 'spas' ||
        spot.category === 'wildlife' ||
        ['dark-matter-berlin', 'phoenix-des-lumieres', 'kunstkraftwerk-leipzig', 'dialog-im-dunkeln-hamburg', 'christmas-garden-potsdam-berlin', 'alpen-iglu-dorf', 'nocti-vagus-berlin', 'autostadt-wolfsburg'].includes(id);

      const merged = leadOfficial
        ? [hit.url, ...cur.filter((u) => u !== hit.url)].slice(0, 5)
        : [cur[0], hit.url, ...cur.slice(1).filter((u) => u !== hit.url)].filter(Boolean).slice(0, 5);

      spot.photoUrls = merged;
      spot.photoUrl = merged[0];
      spot.thumbUrl = toThumb500(merged[0]);
      officialAdded++;
      console.log(`  ✓ [Official ${hit.w}x${hit.h}] ${id.padEnd(32)} -> ${hit.url.slice(0, 68)}`);
    }
    await sleep(180);
  }
  console.log(`  -> Added ${officialAdded} verified press hero photographs!\n`);

  // =========================================================================
  // STAGE 3: Enrich flagship highlights & events with REAL DSLR Flickr photography!
  // =========================================================================
  console.log(`Stage 3: Fetching real Flickr DSLR photography for ${Object.keys(FLICKR_TAG_QUERIES).length} iconic locations...`);
  let flickrAddedSpots = 0;
  let flickrTotalPhotos = 0;
  for (const [id, tags] of Object.entries(FLICKR_TAG_QUERIES)) {
    const spot = byId.get(id);
    if (!spot) continue;
    const flPhotos = fetchFlickrRealPhotos(tags, 2);
    if (flPhotos.length > 0) {
      const cur = (spot.photoUrls || [spot.photoUrl]).filter(Boolean);
      // Keep top 3 Wikimedia/Official heroes + append up to 2 vibrant real Flickr DSLR angles (total 5!)
      const merged = [...cur.slice(0, 3), ...flPhotos.map((p) => p.url), ...cur.slice(3)];
      const uniq = Array.from(new Set(merged)).slice(0, 5);
      spot.photoUrls = uniq;
      spot.photoUrl = uniq[0];
      spot.thumbUrl = toThumb500(uniq[0]);
      flickrAddedSpots++;
      flickrTotalPhotos += flPhotos.length;
      console.log(`  ✓ [Flickr +${flPhotos.length}] ${id.padEnd(30)} (${flPhotos.map((p) => `${p.w}x${p.h}`).join(', ')})`);
    }
    await sleep(220);
  }
  console.log(`  -> Enriched ${flickrAddedSpots} locations with ${flickrTotalPhotos} verified real Flickr photographs!\n`);

  // Also enrich our 3D Archery action pool with real vivid Flickr archery photos!
  const flickrArchery = fetchFlickrRealPhotos('archery,3d', 4);
  if (flickrArchery.length > 0) {
    console.log(`  ✓ Found ${flickrArchery.length} vivid Flickr 3D archery action photographs!`);
    const archerySpots = spots.filter((s) => s.category === 'archery');
    archerySpots.forEach((s, idx) => {
      const pick = flickrArchery[idx % flickrArchery.length];
      const cur = (s.photoUrls || [s.photoUrl]).filter(Boolean);
      const merged = Array.from(new Set([cur[0], pick.url, ...cur.slice(1)])).slice(0, 5);
      s.photoUrls = merged;
    });
  }

  // =========================================================================
  // STAGE 4: Expand ~900 single-photo notable Germany landmarks (wikiSitelinks >= 6)
  //          into 3-5 angle Full-HD 1920px galleries via German Wikipedia + Commons!
  // =========================================================================
  const notableSinglePhoto = spots.filter(
    (s) =>
      s.source === 'wikidata' &&
      (s.wikiSitelinks || 0) >= 6 &&
      s.wikipediaTag &&
      (!s.photoUrls || s.photoUrls.length < 2)
  );
  console.log(`\nStage 4: Expanding ${notableSinglePhoto.length} single-photo notable Germany landmarks (sitelinks >= 6) into multi-angle 1920px galleries...`);

  const wikiTitles = Array.from(
    new Set(notableSinglePhoto.map((s) => s.wikipediaTag.replace(/^de:/i, '')))
  );
  const pageFiles = new Map();
  const normWiki = new Map();
  const redirWiki = new Map();
  const candidateFiles = [];

  for (let i = 0; i < wikiTitles.length; i += 15) {
    const chunk = wikiTitles.slice(i, i + 15);
    const url =
      `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=pageimages|images&piprop=name&imlimit=max`;
    try {
      const data = await fetchJsonPolite(url);
      for (const n of data.query?.normalized || []) normWiki.set(n.from, n.to);
      for (const r of data.query?.redirects || []) redirWiki.set(r.from, r.to);
      for (const p of Object.values(data.query?.pages || {})) {
        if (!p.title || p.missing !== undefined) continue;
        const files = [];
        if (p.pageimage) files.push(`File:${p.pageimage.replaceAll('_', ' ')}`);
        for (const img of p.images || []) {
          if (!img.title || !/\.(jpe?g|png|webp)$/i.test(img.title)) continue;
          if (BAD_RE.test(img.title) || VINTAGE_YEAR_RE.test(img.title)) continue;
          const nf = img.title.replace(/^Datei:/i, 'File:').replaceAll('_', ' ');
          if (!files.includes(nf)) files.push(nf);
        }
        const trimmed = files.slice(0, 10);
        pageFiles.set(p.title, trimmed);
        trimmed.forEach((f) => candidateFiles.push(f));
      }
    } catch (err) {
      console.warn('  [Stage 4 Wiki warn]', err.message?.slice(0, 80));
    }
    const b = Math.floor(i / 15) + 1;
    if (b % 20 === 0 || i + 15 >= wikiTitles.length) {
      console.log(`  [Stage 4 Wiki] ${Math.min(wikiTitles.length, i + 15)}/${wikiTitles.length} articles fetched...`);
    }
    await sleep(280);
  }

  const resolveWiki = (raw) => {
    let t = normWiki.get(raw) || raw;
    return redirWiki.get(t) || t;
  };

  await batchUpgradeCommons1920(candidateFiles, commons1920Cache, 'Stage 4 Notable 1920px Galleries');

  let notableExpanded = 0;
  for (const s of notableSinglePhoto) {
    const title = resolveWiki(s.wikipediaTag.replace(/^de:/i, ''));
    const files = pageFiles.get(title) || [];
    const scored = [];
    files.forEach((f, idx) => {
      const sc = commons1920Cache.get(f);
      if (sc) scored.push({ ...sc, score: sc.score + (idx === 0 ? 18 : 0) });
    });
    scored.sort((a, b) => b.score - a.score);
    const uniq = [];
    const seen = new Set();
    for (const c of scored) {
      if (seen.has(c.hdUrl)) continue;
      seen.add(c.hdUrl);
      uniq.push(c);
      if (uniq.length >= 4) break;
    }
    if (uniq.length >= 2) {
      s.photoUrl = uniq[0].hdUrl;
      s.thumbUrl = uniq[0].thumbUrl;
      s.photoUrls = uniq.map((u) => u.hdUrl);
      notableExpanded++;
    } else if (uniq.length === 1 && uniq[0].hdUrl.includes('1920px-')) {
      s.photoUrl = uniq[0].hdUrl;
      s.thumbUrl = uniq[0].thumbUrl;
      s.photoUrls = [uniq[0].hdUrl];
    }
  }

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(spots));

  const multiTotal = spots.filter((s) => (s.photoUrls || []).length >= 2).length;
  const fullHdTotal = spots.filter((s) => (s.photoUrl || '').includes('1920px-')).length;
  const flickrTotal = spots.filter((s) => (s.photoUrls || []).some((u) => u.includes('staticflickr.com'))).length;

  console.log('\n================ MULTI-SOURCE FULL-HD CURATION COMPLETE ================');
  console.log(`Total spots                    : ${spots.length}`);
  console.log(`Spots with 1920px Full-HD lead : ${fullHdTotal}`);
  console.log(`Spots with multi-angle (2-5)   : ${multiTotal} (+${notableExpanded} newly expanded!)`);
  console.log(`Spots with official press hero : ${officialAdded}`);
  console.log(`Spots with Flickr DSLR photos  : ${flickrTotal}`);
  console.log(`Missing photoUrl               : ${spots.filter((s) => !s.photoUrl).length}`);
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
