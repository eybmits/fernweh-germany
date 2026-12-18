import type { CategoryId, RegionId, Spot } from '../types';
import { toFastThumbUrl } from './photos';

interface CompactAtlasPayload {
  v: number;
  cats: CategoryId[];
  regs: Exclude<RegionId, 'all'>[];
  p: string[];
  rows: Array<unknown[]>;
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
  const isV2 = (data.v || 1) >= 2;
  const { cats, regs, rows } = data;

  return rows.map((r) => {
    const id = String(r[0]);
    const name = String(r[1]);
    const category = cats[Number(r[2])] || 'scenic';
    const region = regs[Number(r[3])] || 'harz_central';
    const city = String(r[4] || '') || 'Germany';
    const lat = Number(r[5]);
    const lng = Number(r[6]);
    const rating = Number(r[7]) || 0;
    const reviewCount = Number(r[8]) || 0;
    const wikiSitelinks = Number(r[9]) || 0;
    const wikiViews = isV2 ? Number(r[10]) || 0 : 0;

    const photoSlot = isV2 ? r[11] : r[10];
    const rawPhotos = Array.isArray(photoSlot)
      ? (photoSlot as string[])
      : photoSlot
        ? [String(photoSlot)]
        : [];
    const photoUrls = rawPhotos.map((u) => unpackUrl(u, thumbPrefix, uploadPrefix, flickrPrefix));
    const photoUrl = photoUrls[0] || '';
    const thumbUrl = photoUrl ? toFastThumbUrl(photoUrl) : '';

    const wikiTitle = String((isV2 ? r[12] : r[11]) || '');
    const subtitle = String((isV2 ? r[13] : r[12]) || '');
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
      wikiViews,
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

  const fallback = await fetch('/api/spots');
  const json = await fallback.json();
  return Array.isArray(json.spots) ? (json.spots as Spot[]) : [];
}
