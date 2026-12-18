import type { CommunitySpotSummary } from '../types';
import { getRatingsProxyUrl } from './liveRatingsProxy';

/**
 * Fetches Fernweh's own persistent community ★ ratings & 1-line roadtrip tips
 * from Firestore (via our Cloud Run API). Non-blocking & returns {} silently if offline.
 */
export async function fetchCommunityRatings(): Promise<Record<string, CommunitySpotSummary>> {
  const baseUrl = getRatingsProxyUrl();
  if (!baseUrl) return {};
  try {
    const resp = await fetch(`${baseUrl}/community`, { method: 'GET' });
    if (!resp.ok) return {};
    const json = (await resp.json()) as {
      ok?: boolean;
      spots?: Record<string, CommunitySpotSummary>;
    };
    return json.ok && json.spots && typeof json.spots === 'object' ? json.spots : {};
  } catch {
    return {};
  }
}

export async function submitCommunityRating(params: {
  spotId: string;
  rating: number;
  tip?: string;
}): Promise<{ ok: boolean; summary?: CommunitySpotSummary; error?: string }> {
  const baseUrl = getRatingsProxyUrl();
  if (!baseUrl) return { ok: false, error: 'Community API unavailable' };

  try {
    const resp = await fetch(`${baseUrl}/community/rate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        spotId: params.spotId,
        rating: params.rating,
        tip: params.tip || '',
      }),
    });
    const json = (await resp.json()) as {
      ok?: boolean;
      summary?: CommunitySpotSummary;
      error?: string;
    };
    if (!resp.ok || !json.ok || !json.summary) {
      return { ok: false, error: json.error || `HTTP ${resp.status}` };
    }
    return { ok: true, summary: json.summary };
  } catch {
    return { ok: false, error: 'Network error' };
  }
}
