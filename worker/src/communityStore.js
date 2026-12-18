/**
 * Fernweh Community ★ Ratings & 1-Line Tips Store
 * Zero-dependency Google Cloud Firestore REST client (Always Free Tier in europe-west1).
 * Stores ONLY Fernweh user-submitted ratings & tips — NEVER Google Maps data.
 */

const METADATA_TOKEN_URL =
  'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';

let cachedToken = { token: '', expiresAt: 0 };
let summaryCache = { data: null, fetchedAt: 0 };
const SUMMARY_TTL_MS = 30_000;

// Lightweight in-memory anti-spam guard (per IP + per spot)
const ipDailyCounts = new Map(); // "YYYY-MM-DD|ip" -> count
const ipSpotLast = new Map(); // "ip|spotId" -> timestamp

function sanitizeDocId(spotId) {
  return String(spotId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 90);
}

export function sanitizeTip(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

async function getAccessToken() {
  const now = Date.now();
  if (cachedToken.token && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.token;
  }
  const resp = await fetch(METADATA_TOKEN_URL, {
    headers: { 'Metadata-Flavor': 'Google' },
  });
  if (!resp.ok) {
    throw new Error(`Metadata token HTTP ${resp.status}`);
  }
  const json = await resp.json();
  cachedToken = {
    token: json.access_token || '',
    expiresAt: now + Math.max(60, Number(json.expires_in || 3000)) * 1000,
  };
  return cachedToken.token;
}

function parseDoc(doc) {
  const f = doc?.fields || {};
  const spotId = f.spotId?.stringValue || '';
  const ratingSum = Number(f.ratingSum?.integerValue || 0);
  const ratingCount = Number(f.ratingCount?.integerValue || 0);
  let tips = [];
  try {
    const parsed = JSON.parse(f.tipsJson?.stringValue || '[]');
    if (Array.isArray(parsed)) tips = parsed.slice(0, 5);
  } catch {
    tips = [];
  }
  if (!spotId || ratingCount <= 0) return null;
  return {
    spotId,
    avg: Number((ratingSum / ratingCount).toFixed(1)),
    count: ratingCount,
    tips,
  };
}

export function createFirestoreCommunityStore(projectId) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    projectId
  )}/databases/(default)/documents/community_spots`;

  async function getSummary() {
    const now = Date.now();
    if (summaryCache.data && now - summaryCache.fetchedAt < SUMMARY_TTL_MS) {
      return summaryCache.data;
    }

    const token = await getAccessToken();
    const spots = {};
    let pageToken = '';

    for (let page = 0; page < 4; page++) {
      const url = pageToken
        ? `${baseUrl}?pageSize=300&pageToken=${encodeURIComponent(pageToken)}`
        : `${baseUrl}?pageSize=300`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.status === 404) break;
      if (!resp.ok) throw new Error(`Firestore list HTTP ${resp.status}`);
      const json = await resp.json();
      if (Array.isArray(json.documents)) {
        for (const doc of json.documents) {
          const parsed = parseDoc(doc);
          if (parsed) {
            spots[parsed.spotId] = {
              avg: parsed.avg,
              count: parsed.count,
              tips: parsed.tips,
            };
          }
        }
      }
      if (!json.nextPageToken) break;
      pageToken = json.nextPageToken;
    }

    summaryCache = { data: spots, fetchedAt: now };
    return spots;
  }

  async function submitRating({ spotId, rating, tip, clientIp }) {
    const cleanId = sanitizeDocId(spotId);
    if (!cleanId || cleanId.length < 2) {
      return { status: 400, error: 'Invalid spotId' };
    }
    const r = Math.round(Number(rating));
    if (!Number.isFinite(r) || r < 1 || r > 5) {
      return { status: 400, error: 'Rating must be between 1 and 5' };
    }
    const cleanTip = sanitizeTip(tip || '');

    // Anti-spam throttle
    const today = new Date().toISOString().slice(0, 10);
    const ipKey = `${today}|${clientIp || 'anon'}`;
    const usedToday = ipDailyCounts.get(ipKey) || 0;
    if (usedToday >= 25) {
      return { status: 429, error: 'Daily rating limit reached' };
    }
    const pairKey = `${clientIp || 'anon'}|${cleanId}`;
    const lastTs = ipSpotLast.get(pairKey) || 0;
    if (Date.now() - lastTs < 15 * 60_000) {
      return { status: 429, error: 'Already rated recently' };
    }

    const token = await getAccessToken();
    const docUrl = `${baseUrl}/${encodeURIComponent(cleanId)}`;

    let existingSum = 0;
    let existingCount = 0;
    let existingTips = [];

    const getResp = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (getResp.ok) {
      const existing = await getResp.json();
      const f = existing?.fields || {};
      existingSum = Number(f.ratingSum?.integerValue || 0);
      existingCount = Number(f.ratingCount?.integerValue || 0);
      try {
        const arr = JSON.parse(f.tipsJson?.stringValue || '[]');
        if (Array.isArray(arr)) existingTips = arr;
      } catch {
        existingTips = [];
      }
    } else if (getResp.status !== 404) {
      throw new Error(`Firestore read HTTP ${getResp.status}`);
    }

    const nextSum = existingSum + r;
    const nextCount = existingCount + 1;
    const nextTips = cleanTip
      ? [{ text: cleanTip, rating: r, at: today }, ...existingTips].slice(0, 5)
      : existingTips.slice(0, 5);

    const patchResp = await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          spotId: { stringValue: spotId.trim().slice(0, 90) },
          ratingSum: { integerValue: String(nextSum) },
          ratingCount: { integerValue: String(nextCount) },
          tipsJson: { stringValue: JSON.stringify(nextTips) },
          updatedAt: { stringValue: new Date().toISOString() },
        },
      }),
    });

    if (!patchResp.ok) {
      throw new Error(`Firestore write HTTP ${patchResp.status}`);
    }

    ipDailyCounts.set(ipKey, usedToday + 1);
    ipSpotLast.set(pairKey, Date.now());

    const summary = {
      avg: Number((nextSum / nextCount).toFixed(1)),
      count: nextCount,
      tips: nextTips,
    };

    if (summaryCache.data) {
      summaryCache.data[spotId.trim().slice(0, 90)] = summary;
    }

    return { status: 200, summary };
  }

  return { getSummary, submitRating };
}
