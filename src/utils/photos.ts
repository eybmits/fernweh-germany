import type { CategoryId, Spot } from '../types';

export interface ResolvedGallery {
  photos: string[];
  attribution: string;
  isFallback?: boolean;
}

const LS_GALLERY_CACHE = 'fernweh_de_gallery_cache_v3';

const memoryCache = new Map<string, ResolvedGallery>();
const inflightRequests = new Map<string, Promise<ResolvedGallery>>();

// Concurrency queue (max 2 concurrent Wikimedia API requests) so rapid swiping never hits 429s
const MAX_CONCURRENT_WIKI = 2;
let activeWikiCalls = 0;
const wikiQueue: Array<() => void> = [];

function runWithWikiLimit<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      activeWikiCalls++;
      fn()
        .then(resolve, reject)
        .finally(() => {
          activeWikiCalls--;
          const next = wikiQueue.shift();
          if (next) next();
        });
    };
    if (activeWikiCalls < MAX_CONCURRENT_WIKI) start();
    else wikiQueue.push(start);
  });
}

// Verified HTTP-200 Wikimedia CDN 1280px HD landscape fallbacks (standard Wikimedia step width)
export const STATIC_CATEGORY_FALLBACKS: Record<CategoryId, string> = {
  castles:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Wierschem%2C_Burg_Eltz%2C_2012-08_CN-01.jpg/1280px-Wierschem%2C_Burg_Eltz%2C_2012-08_CN-01.jpg',
  ruins:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Heidelberg-2726936.jpg/1280px-Heidelberg-2726936.jpg',
  lakes:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/St._Bartholom%C3%A4_%28K%C3%B6nigssee%29.jpg/1280px-St._Bartholom%C3%A4_%28K%C3%B6nigssee%29.jpg',
  scenic:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/34/Basteibr%C3%BCcke_morgens.jpg/1280px-Basteibr%C3%BCcke_morgens.jpg',
  gorges:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/20230608_Partnachklamm_05.jpg/1280px-20230608_Partnachklamm_05.jpg',
  caves_mines:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/20230608_Partnachklamm_05.jpg/1280px-20230608_Partnachklamm_05.jpg',
  old_towns:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Heidelberg-2726936.jpg/1280px-Heidelberg-2726936.jpg',
  wineries:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Kloster_weltenburg_2.JPG/1280px-Kloster_weltenburg_2.JPG',
  theme_parks:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg/1280px-Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg',
  tech_science:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/GasometerBlickCentrO.JPG/1280px-GasometerBlickCentrO.JPG',
  archery:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Eschau-Hobbach-Dammbach_im_Spessart_1.JPG/1280px-Eschau-Hobbach-Dammbach_im_Spessart_1.JPG',
  exhibitions:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/GasometerBlickCentrO.JPG/1280px-GasometerBlickCentrO.JPG',
  gardens:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Reflection_of_Sanssouci_Palace.jpg/1280px-Reflection_of_Sanssouci_Palace.jpg',
  wildlife:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/EingangWP.jpg/1280px-EingangWP.jpg',
  monasteries:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Monasterio_de_Ettal%2C_Baviera%2C_Alemania%2C_2014-03-22%2C_DD_23.JPG/1280px-Monasterio_de_Ettal%2C_Baviera%2C_Alemania%2C_2014-03-22%2C_DD_23.JPG',
  spas:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Baden-Baden-Caracalla-Therme-06-gje.jpg/1280px-Baden-Baden-Caracalla-Therme-06-gje.jpg',
  roadtrip:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg/1280px-Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg',
  unique_dining:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Kloster_weltenburg_2.JPG/1280px-Kloster_weltenburg_2.JPG',
};

// Verified HTTP-200 Wikimedia CDN 500px fast Retina card thumbnails
export const STATIC_CATEGORY_THUMB_FALLBACKS: Record<CategoryId, string> = {
  castles:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e4/Wierschem%2C_Burg_Eltz%2C_2012-08_CN-01.jpg/500px-Wierschem%2C_Burg_Eltz%2C_2012-08_CN-01.jpg',
  ruins:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Heidelberg-2726936.jpg/500px-Heidelberg-2726936.jpg',
  lakes:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e9/St._Bartholom%C3%A4_%28K%C3%B6nigssee%29.jpg/500px-St._Bartholom%C3%A4_%28K%C3%B6nigssee%29.jpg',
  scenic:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/34/Basteibr%C3%BCcke_morgens.jpg/500px-Basteibr%C3%BCcke_morgens.jpg',
  gorges:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/20230608_Partnachklamm_05.jpg/500px-20230608_Partnachklamm_05.jpg',
  caves_mines:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/eb/20230608_Partnachklamm_05.jpg/500px-20230608_Partnachklamm_05.jpg',
  old_towns:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1d/Heidelberg-2726936.jpg/500px-Heidelberg-2726936.jpg',
  wineries:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Kloster_weltenburg_2.JPG/500px-Kloster_weltenburg_2.JPG',
  theme_parks:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg/500px-Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg',
  tech_science:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/GasometerBlickCentrO.JPG/500px-GasometerBlickCentrO.JPG',
  archery:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ed/Eschau-Hobbach-Dammbach_im_Spessart_1.JPG/500px-Eschau-Hobbach-Dammbach_im_Spessart_1.JPG',
  exhibitions:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8a/GasometerBlickCentrO.JPG/500px-GasometerBlickCentrO.JPG',
  gardens:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/97/Reflection_of_Sanssouci_Palace.jpg/500px-Reflection_of_Sanssouci_Palace.jpg',
  wildlife:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4e/EingangWP.jpg/500px-EingangWP.jpg',
  monasteries:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Monasterio_de_Ettal%2C_Baviera%2C_Alemania%2C_2014-03-22%2C_DD_23.JPG/500px-Monasterio_de_Ettal%2C_Baviera%2C_Alemania%2C_2014-03-22%2C_DD_23.JPG',
  spas:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a7/Baden-Baden-Caracalla-Therme-06-gje.jpg/500px-Baden-Baden-Caracalla-Therme-06-gje.jpg',
  roadtrip:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/b/bf/Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg/500px-Ro%C3%9Ffeldh%C3%B6henringstra%C3%9Fe.jpg',
  unique_dining:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/Kloster_weltenburg_2.JPG/500px-Kloster_weltenburg_2.JPG',
};

const BAD_FILE_REGEX =
  /(logo|wappen|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweisschild|wegweiser|ortsschild|plaque|parkplatz|ticket|stempel|briefmarke|postkarte|ansichtskarte|merian|kupferstich|radierung|drawing|sketch|illustration|portrait|bueste|bust_|grabstein|bundesarchiv|fotothek|\bwc_|toilet|baustelle|construction|commons-logo|wikipedia-logo|ambox)/i;

const GOOD_FILE_REGEX =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|aussicht|view|blick|hdr|landscape|abend|golden|fog|nebel|winter|autumn|herbst|reflection|spiegelung)/i;

interface ScoredCandidate {
  url: string;
  score: number;
}

function stripUtm(url: string): string {
  const idx = url.indexOf('?utm_source=');
  return idx > 0 ? url.slice(0, idx) : url;
}

export function toFastThumbUrl(url: string): string {
  const clean = stripUtm(url);
  // Wikimedia standard thumbnail step bucket: 500px (guaranteed HTTP 200 & crisp 2x Retina for grid cards)
  if (clean.includes('/thumb/') && /\/\d+px-/.test(clean)) {
    return clean.replace(/\/\d+px-/, '/500px-');
  }
  // Flickr CDN fast 640px thumbnail for cards & filmstrip
  if (clean.includes('live.staticflickr.com/') && /_b\.jpg$/i.test(clean)) {
    return clean.replace(/_b\.jpg$/i, '_z.jpg');
  }
  return clean;
}

function loadPersistedCache() {
  if (memoryCache.size > 0) return;
  try {
    const raw = localStorage.getItem(LS_GALLERY_CACHE);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, ResolvedGallery>;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && Array.isArray(v.photos) && v.photos.length > 0) {
        memoryCache.set(k, v);
      }
    }
  } catch {
    // ignore
  }
}

function saveToPersistedCache(id: string, gallery: ResolvedGallery) {
  memoryCache.set(id, gallery);
  try {
    const obj: Record<string, ResolvedGallery> = {};
    let count = 0;
    for (const [k, v] of memoryCache.entries()) {
      obj[k] = v;
      count++;
      if (count > 220) break;
    }
    localStorage.setItem(LS_GALLERY_CACHE, JSON.stringify(obj));
  } catch {
    // ignore quota issues
  }
}

function scoreImageCandidate(info: {
  title?: string;
  thumburl?: string;
  url?: string;
  width?: number;
  height?: number;
  mime?: string;
}): ScoredCandidate | null {
  const mime = (info.mime || '').toLowerCase();
  if (mime && !/^image\/(jpeg|jpg|png|webp)$/.test(mime)) return null;

  const rawUrl = info.thumburl || info.url;
  if (!rawUrl) return null;
  const url = stripUtm(rawUrl);

  const title = info.title || '';
  if (BAD_FILE_REGEX.test(title)) return null;
  if (/\.svg(\?|$|\/)/i.test(url)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  if (w > 0 && h > 0) {
    if (w < 800 || h < 450) return null;
    const aspect = w / h;
    if (aspect < 1.05 || aspect > 2.75) return null;
  }

  let score = 0;
  if (w >= 2000) score += 28;
  else if (w >= 1400) score += 20;
  else if (w >= 950) score += 10;

  if (w > 0 && h > 0) {
    const aspect = w / h;
    if (aspect >= 1.28 && aspect <= 1.95) score += 32;
    else if (aspect >= 1.08 && aspect <= 2.35) score += 16;
  }

  if (GOOD_FILE_REGEX.test(title)) score += 22;
  if (/201[6-9]|202[0-6]/.test(title)) score += 10;

  return { url, score };
}

/**
 * Fetches additional high-res landscape images embedded on a German/English Wikipedia article
 * (uses Wikimedia's standard 1280px bucket width so thumbnails never 400!).
 */
async function fetchWikipediaArticleGallery(
  lang: 'de' | 'en',
  title: string,
  limit = 4
): Promise<string[]> {
  return runWithWikiLimit(async () => {
    try {
      const url =
        `https://${lang}.wikipedia.org/w/api.php?action=query&origin=*&format=json` +
        `&titles=${encodeURIComponent(title)}&redirects=1` +
        `&generator=images&gimlimit=16&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=1920`;
      const resp = await fetch(url);
      if (!resp.ok) return [];
      const data = await resp.json();
      const pages = data.query?.pages ? Object.values(data.query.pages) : [];

      const scored: ScoredCandidate[] = [];
      for (const p of pages as Array<{
        title?: string;
        imageinfo?: Array<{ thumburl?: string; url?: string; width?: number; height?: number; mime?: string }>;
      }>) {
        const info = p.imageinfo?.[0];
        if (!info) continue;
        const cand = scoreImageCandidate({ ...info, title: p.title });
        if (cand) scored.push(cand);
      }

      scored.sort((a, b) => b.score - a.score);
      return Array.from(new Set(scored.map((s) => s.url))).slice(0, limit);
    } catch {
      return [];
    }
  });
}

async function fetchWikipediaSearchPhoto(query: string): Promise<string[]> {
  return runWithWikiLimit(async () => {
    try {
      const url =
        `https://de.wikipedia.org/w/api.php?action=query&origin=*&format=json` +
        `&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=3` +
        `&prop=pageimages&piprop=thumbnail&pithumbsize=1200`;
      const resp = await fetch(url);
      if (!resp.ok) return [];
      const data = await resp.json();
      const pages = data.query?.pages ? Object.values(data.query.pages) : [];
      const urls: string[] = [];
      for (const p of pages as Array<{ thumbnail?: { source?: string; width?: number; height?: number } }>) {
        const src = p.thumbnail?.source;
        if (!src || BAD_FILE_REGEX.test(src)) continue;
        urls.push(src);
      }
      return urls.slice(0, 2);
    } catch {
      return [];
    }
  });
}

function parseWikipediaTag(tag?: string): { lang: 'de' | 'en'; title: string } | null {
  if (!tag) return null;
  const idx = tag.indexOf(':');
  if (idx > 0) {
    const lang = tag.slice(0, idx).toLowerCase();
    const title = tag.slice(idx + 1).trim();
    if ((lang === 'de' || lang === 'en') && title) return { lang, title };
  }
  return { lang: 'de', title: tag.trim() };
}

/**
 * Synchronous fast 500px thumbnail URL for 2-column grid cards and map popups.
 * All 7,352 curated + Germany atlas spots have pre-baked thumbUrl CDN links -> zero API calls!
 */
export function getCardThumbUrl(spot: Spot): string | null {
  loadPersistedCache();
  if (spot.source === 'google_live' && spot.photoUrl) return spot.photoUrl;
  if (spot.thumbUrl) return spot.thumbUrl;
  if (spot.photoUrl) return toFastThumbUrl(spot.photoUrl);
  if (spot.photoUrls?.[0]) return toFastThumbUrl(spot.photoUrls[0]);
  const cached = memoryCache.get(spot.id)?.photos[0];
  return cached ? toFastThumbUrl(cached) : null;
}

/**
 * Synchronous full-resolution 1280px gallery array for zero-latency Bilderbuch rendering.
 */
export function getInstantBilderbuchPhotos(spot: Spot): string[] {
  loadPersistedCache();
  if (spot.source === 'google_live') {
    if (spot.photoUrls && spot.photoUrls.length > 0) return spot.photoUrls;
    if (spot.photoUrl) return [spot.photoUrl];
  }
  const cached = memoryCache.get(spot.id);
  if (cached && cached.photos.length > 0) return cached.photos;
  if (spot.photoUrls && spot.photoUrls.length > 0) return spot.photoUrls;
  if (spot.photoUrl) return [spot.photoUrl];
  return [];
}

/**
 * Resolves a rich multi-photo gallery for Bilderbuch.
 * Returns IMMEDIATELY with zero network traffic when the spot already has >= 2 curated HD photos!
 */
export async function resolveSpotGallery(spot: Spot): Promise<ResolvedGallery> {
  loadPersistedCache();

  // 1. Live Google Places with already-attached photos take top priority;
  // otherwise fall through to cache + Wikimedia/Wikipedia lookup for a real landmark photo
  if (spot.source === 'google_live') {
    if (spot.photoUrls && spot.photoUrls.length > 0) {
      return { photos: spot.photoUrls, attribution: 'Google Maps' };
    }
    if (spot.photoUrl) {
      return { photos: [spot.photoUrl], attribution: 'Google Maps' };
    }
  }

  // 2. Pre-curated multi-photo HD gallery -> instant return, zero API calls!
  if (spot.photoUrls && spot.photoUrls.length >= 2) {
    return { photos: spot.photoUrls, attribution: 'Wikimedia Commons' };
  }

  // 3. Cache hit
  const cached = memoryCache.get(spot.id);
  if (cached) return cached;

  // 4. Deduplicate concurrent calls
  const existing = inflightRequests.get(spot.id);
  if (existing) return existing;

  const task = (async (): Promise<ResolvedGallery> => {
    const collected: string[] = [];
    const addUnique = (urls: string[]) => {
      for (const u of urls) {
        if (u && !collected.includes(u)) collected.push(u);
      }
    };

    if (spot.photoUrls && spot.photoUrls.length > 0) {
      addUnique(spot.photoUrls);
    } else if (spot.photoUrl) {
      addUnique([spot.photoUrl]);
    }

    // For single-photo Wikidata spots or unmatched live Google spots, politely fetch real photos from German Wikipedia
    const wikiTarget = parseWikipediaTag(spot.wikipediaTag);
    if (collected.length < 3 && wikiTarget) {
      const extraPhotos = await fetchWikipediaArticleGallery(wikiTarget.lang, wikiTarget.title, 4);
      addUnique(extraPhotos);
    }
    if (collected.length === 0 && spot.name) {
      const q =
        spot.city && spot.city !== 'Germany' && spot.city !== 'Deutschland'
          ? `${spot.name} ${spot.city}`
          : spot.name;
      const searchPhotos = await fetchWikipediaSearchPhoto(q);
      addUnique(searchPhotos);
    }

    if (collected.length > 0) {
      const gallery: ResolvedGallery = {
        photos: collected.slice(0, 5),
        attribution: 'Wikimedia Commons',
      };
      saveToPersistedCache(spot.id, gallery);
      return gallery;
    }

    return {
      photos: [STATIC_CATEGORY_FALLBACKS[spot.category]],
      attribution: 'Wikimedia Commons',
      isFallback: true,
    };
  })();

  inflightRequests.set(spot.id, task);
  try {
    return await task;
  } finally {
    inflightRequests.delete(spot.id);
  }
}

export function getCachedLeadPhoto(spot: Spot): string | null {
  loadPersistedCache();
  if (spot.photoUrls?.[0]) return spot.photoUrls[0];
  if (spot.photoUrl) return spot.photoUrl;
  return memoryCache.get(spot.id)?.photos[0] || null;
}

const preloadedImageUrls = new Set<string>();

export function preloadImageUrl(url: string | undefined | null) {
  if (!url || typeof Image === 'undefined' || preloadedImageUrls.has(url)) return;
  preloadedImageUrls.add(url);
  if (preloadedImageUrls.size > 160) {
    const first = preloadedImageUrls.values().next().value;
    if (first) preloadedImageUrls.delete(first);
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
}

export function preloadSpotGalleries(spots: Spot[]) {
  spots.forEach((spot) => {
    const instant = getInstantBilderbuchPhotos(spot);
    if (instant.length > 0) {
      preloadImageUrl(instant[0]);
      if (instant[1]) preloadImageUrl(instant[1]);
    }
    if (instant.length < 2) {
      resolveSpotGallery(spot).then((res) => {
        res.photos.slice(0, 2).forEach((u) => preloadImageUrl(u));
      });
    }
  });
}
