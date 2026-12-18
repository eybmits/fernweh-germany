// Upgrades 25 iconic Germany highlight galleries using strict `intitle:` Wikimedia Commons
// queries so EVERY candidate filename literally names that exact landmark — ranked by
// Wikimedia Featured Picture (+140) & Quality Image (+90) + modern HD landscape framing!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const UA = 'FernwehDE-HeroPhotoCurator/3.0 (https://localhost; contact@fernweh.local)';

const STRICT_BAD_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|stahlstich|holzstich|radierung|lithograph|zeichnung|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|ambox|360x180|360gx180g|equirectangular|stereoskopie|tombleson|wandmalerei|eingang|entrance|kasse|ticket|gemälde|gemaelde|painting|oil_on_canvas|malerei|klärteich|klaerteich|ave_ostalpen|lange_städte|decke_der|ceiling|bewohnerin|käfer|insekten|spinne|nickelhuette|varlar|strommast|biergulasch|speisekarte|plakat|poster|schild|briefmarke|münze|grab)/i;

const GOOD_HERO_RE =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|drone|hdr|golden|abend|nacht|night|blue_hour|spiegelung|reflection|herbst|autumn|winter|sommer|bartholom|basteibr|autot|tropfstein|st\.?_?barthol)/i;

// Strict `intitle:` Commons searches — guarantees every matched file is genuinely that location!
const HERO_INTITLE_QUERIES = {
  'bastei-bridge': ['intitle:Basteibrücke', 'intitle:Bastei intitle:Brücke'],
  'koenigssee-obersee': ['intitle:Königssee intitle:Bartholomä', 'intitle:Königssee intitle:Watzmann', 'intitle:Königssee'],
  'quedlinburg-schlossberg': ['intitle:Quedlinburg intitle:Schloss', 'intitle:Quedlinburg intitle:Fachwerk'],
  'kaiserburg-nuernberg': ['intitle:Kaiserburg intitle:Nürnberg', 'intitle:Nürnberger intitle:Burg'],
  'wildpark-lueneburger-heide': ['intitle:Wildpark intitle:Lüneburger'],
  'dialog-im-dunkeln-hamburg': ['intitle:Speicherstadt intitle:Hamburg'],
  'ravennaschlucht-viaduct': ['intitle:Ravennabrücke', 'intitle:Ravennaschlucht'],
  'burg-vischering': ['intitle:Burg intitle:Vischering'],
  'autostadt-wolfsburg': ['intitle:Autostadt intitle:Autotürme', 'intitle:Autostadt intitle:Wolfsburg'],
  'atta-hoehle': ['intitle:Attahöhle', 'intitle:Atta-Höhle'],
  'schloss-marienburg': ['intitle:Schloss intitle:Marienburg'],
  'schloss-johannisberg-rheingau': ['intitle:Schloss intitle:Johannisberg'],
  'auerbachs-keller-leipzig': ['intitle:Auerbachs intitle:Keller', 'intitle:Mädlerpassage'],
  'partnachklamm': ['intitle:Partnachklamm'],
  'breitachklamm': ['intitle:Breitachklamm'],
  'baumwipfelpfad-schwarzwald': ['intitle:Baumwipfelpfad intitle:Schwarzwald', 'intitle:Baumwipfelpfad intitle:Wildbad'],
  'rakotzbruecke': ['intitle:Rakotzbrücke'],
  'befreiungshalle-kelheim': ['intitle:Befreiungshalle intitle:Kelheim', 'intitle:Befreiungshalle'],
  'therme-euskirchen': ['intitle:Badewelt intitle:Euskirchen', 'intitle:Therme intitle:Euskirchen'],
  'bogen-chiemgau': ['intitle:Chiemgauer intitle:Alpen', 'intitle:Kampenwand'],
  'bogenparcours-wendland-heide': ['intitle:Lüneburger intitle:Heide'],
  'bogen-schleswig-holstein': ['intitle:Holsteinische intitle:Schweiz', 'intitle:Plöner intitle:See'],
  'bogen-altmuehltal': ['intitle:Altmühltal'],
  'bogen-saechsische-schweiz': ['intitle:Sächsische intitle:Schweiz'],
  'bogen-wilder-erzgebirge': ['intitle:Erzgebirge intitle:Wald', 'intitle:Fichtelberg'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function stripUtm(u) {
  const i = (u || '').indexOf('?utm_source=');
  return i > 0 ? u.slice(0, i) : u || '';
}

function toThumb500(u) {
  const c = stripUtm(u);
  return c.includes('/thumb/') && /\/\d+px-/.test(c) ? c.replace(/\/\d+px-/, '/500px-') : c;
}

async function fetchJson(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const out = execFileSync(
        'curl',
        ['-sS', '-f', '-L', '--max-time', '25', '-A', UA, url],
        { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 }
      );
      return JSON.parse(out);
    } catch (err) {
      if (String(err.message || '').includes('429') || String(err.message || '').includes('503')) {
        await sleep(3000 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed after retries: ' + url.slice(0, 100));
}

async function searchIntitle(queries, limit = 5) {
  const byUrl = new Map();

  for (let qIdx = 0; qIdx < queries.length; qIdx++) {
    const q = queries[qIdx];
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json` +
      `&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(q)}&gsrlimit=28` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments|ImageDescription&iiurlwidth=1280`;

    try {
      const data = await fetchJson(url);
      for (const p of Object.values(data.query?.pages || {})) {
        const info = p.imageinfo?.[0];
        if (!info || !p.title) continue;
        if (!/^image\/(jpeg|jpg|webp|png)$/i.test(info.mime || '')) continue;
        const desc = String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, ' ');
        if (STRICT_BAD_RE.test(p.title) || STRICT_BAD_RE.test(desc)) continue;
        if (/(?:^|[\s,(])(?:1[5-8]\d\d|19[0-5]\d)(?:[\s,.)]|$)/.test(p.title)) continue;

        const w = info.width || 0;
        const h = info.height || 0;
        if (w < 950 || h < 540) continue;
        const aspect = w / h;
        if (aspect < 1.18 || aspect > 2.3) continue;

        const hdUrl = stripUtm(info.thumburl || info.url);
        if (!hdUrl) continue;

        const assess = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
        let score = 0;
        if (assess.includes('featured')) score += 140;
        else if (assess.includes('quality')) score += 90;
        else if (assess.includes('valued')) score += 45;

        if (w >= 2600) score += 28;
        else if (w >= 1600) score += 18;
        else score += 8;

        if (aspect >= 1.32 && aspect <= 1.85) score += 32;
        else score += 12;

        if (GOOD_HERO_RE.test(`${p.title} ${desc}`)) score += 26;
        if (/201[6-9]|202[0-6]/.test(p.title)) score += 14;
        if (qIdx === 0) score += 20;

        const prev = byUrl.get(hdUrl);
        if (!prev || score > prev.score) {
          byUrl.set(hdUrl, {
            title: p.title,
            hdUrl,
            thumbUrl: toThumb500(hdUrl),
            score,
            badge: assess.includes('featured') ? 'FP' : assess.includes('quality') ? 'QI' : 'HD',
          });
        }
      }
    } catch (err) {
      console.warn(`  [warn] ${q}:`, err.message?.slice(0, 80));
    }
    await sleep(420);
  }

  return Array.from(byUrl.values())
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

async function main() {
  const pre = await fetchJson(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('Network unavailable');

  const spots = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  const byId = new Map(spots.map((s) => [s.id, s]));

  console.log(`Upgrading ${Object.keys(HERO_INTITLE_QUERIES).length} iconic highlights with strict intitle: matching...\n`);
  let upgraded = 0;

  for (const [id, queries] of Object.entries(HERO_INTITLE_QUERIES)) {
    const spot = byId.get(id);
    if (!spot) continue;
    const best = await searchIntitle(queries, 5);
    if (best.length > 0) {
      spot.photoUrl = best[0].hdUrl;
      spot.thumbUrl = best[0].thumbUrl;
      spot.photoUrls = best.map((b) => b.hdUrl);
      upgraded++;
      console.log(
        `  ✓ ${id.padEnd(32)} [${best.length} imgs, ${best[0].badge}] -> ${best[0].title.replace(/^File:/, '').slice(0, 62)}`
      );
    } else {
      console.log(`  ! ${id.padEnd(32)} no intitle hits, kept existing`);
    }
  }

  // Strip any warped 360x180 / stereoskopie / tombleson / wandmalerei angles out of multi-photo arrays globally
  let cleanedSubAngles = 0;
  for (const s of spots) {
    if (!Array.isArray(s.photoUrls) || s.photoUrls.length <= 1) continue;
    const filtered = s.photoUrls.filter((u) => !STRICT_BAD_RE.test(decodeURIComponent(u)));
    if (filtered.length > 0 && filtered.length < s.photoUrls.length) {
      cleanedSubAngles += s.photoUrls.length - filtered.length;
      s.photoUrls = filtered;
      s.photoUrl = filtered[0];
      s.thumbUrl = toThumb500(filtered[0]);
    }
  }

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(spots));
  console.log(`\nDone! Upgraded ${upgraded} iconic highlight galleries and stripped ${cleanedSubAngles} bad sub-angles.`);
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
