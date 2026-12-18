import type { CategoryId, RegionId, Spot } from '../types';
import { toFastThumbUrl } from './photos';

interface CompactAtlasPayload {
  v: number;
  cats: CategoryId[];
  regs: Exclude<RegionId, 'all'>[];
  p: string[];
  rows: Array<
    [
      string, // 0: id
      string, // 1: name
      number, // 2: category index
      number, // 3: region index
      string, // 4: city ('' -> 'Germany')
      number, // 5: lat
      number, // 6: lng
      number, // 7: rating
      number, // 8: reviewCount
      number, // 9: wikiSitelinks
      string | string[], // 10: packed photo(s)
      string?, // 11: optional de.wikipedia title
      string?, // 12: optional subtitle
    ]
  >;
}

function unpackUrl(
  packed: string,
  thumbPrefix: string,
  uploadPrefix: string,
  flickrPrefix: string
): string {
  if (!packed) return '';
  if (packed.startsWith('T:')) return thumbPrefix + packed.slice(2);
  if (packed.startsWith('U:')) return uploadPrefix + packed.slice(2);
  if (packed.startsWith('F:')) return flickrPrefix + packed.slice(2);
  return packed;
}

export function decodeCompactAtlas(data: CompactAtlasPayload): Spot[] {
  const thumbPrefix = data.p[0] || 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
  const uploadPrefix = data.p[1] || 'https://upload.wikimedia.org/wikipedia/commons/';
  const flickrPrefix = data.p[2] || 'https://live.staticflickr.com/';
  const { cats, regs, rows } = data;

  return rows.map((r) => {
    const id = r[0];
    const name = r[1];
    const category = cats[r[2]] || 'scenic';
    const region = regs[r[3]] || 'harz_central';
    const city = r[4] || 'Germany';
    const lat = r[5];
    const lng = r[6];
    const rating = r[7] || 0;
    const reviewCount = r[8] || 0;
    const wikiSitelinks = r[9] || 0;

    const rawPhotos = Array.isArray(r[10]) ? r[10] : r[10] ? [r[10]] : [];
    const photoUrls = rawPhotos.map((u) => unpackUrl(u, thumbPrefix, uploadPrefix, flickrPrefix));
    const photoUrl = photoUrls[0] || '';
    const thumbUrl = photoUrl ? toFastThumbUrl(photoUrl) : '';

    const wikiTitle = r[11];
    const subtitle = r[12] || '';
    const q = city !== 'Germany' ? `${name} ${city} Germany` : `${name} Germany`;

    return {
      id,
      name,
      subtitle,
      category,
      region,
      state: 'Germany',
      city,
      lat,
      lng,
      rating,
      reviewCount,
      wikiSitelinks,
      source: rating > 0 ? 'curated' : 'wikidata',
      weather: 'both',
      durationHours: 2,
      priceTier: 'low',
      bestSeason: 'Year-round',
      bestTime: 'Daytime',
      vibes: [],
      description: subtitle,
      dateTip: '',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`,
      photoUrl,
      thumbUrl,
      photoUrls,
      wikipediaTag: wikiTitle ? `de:${wikiTitle}` : undefined,
      reviews: [],
    };
  });
}

export async function loadGermanyAtlas(): Promise<Spot[]> {
  // Primary: static CDN-cached compact atlas.json (works on GitHub Pages, Vercel, Cloudflare & local!)
  try {
    const resp = await fetch('./atlas.json');
    if (resp.ok) {
      const data = await resp.json();
      if (data && Array.isArray(data.rows)) {
        return decodeCompactAtlas(data as CompactAtlasPayload);
      }
    }
  } catch {
    // fall through to API
  }

  // Fallback: local Express API if running API-only dev server
  const fallback = await fetch('/api/spots');
  const json = await fallback.json();
  return Array.isArray(json.spots) ? (json.spots as Spot[]) : [];
}
