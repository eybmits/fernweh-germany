import type {
  AreaSelection,
  HomeCity,
  RankedSpot,
  SeasonFilter,
  SortMode,
  Spot,
  SurpriseVibe,
} from '../types';

const EARTH_RADIUS_KM = 6371;
const ROAD_WINDING_FACTOR = 1.3;
const AVG_ROADTRIP_SPEED_KMH = 74;

/**
 * Bayesian Consensus Score (Stars × Review Agreement):
 *   B = (v * R + m * C) / (v + m)   [Bayesian-smoothed star mean, m = 450, C = 4.55]
 *   Consensus = (B - 3.5)^2 * ln(v + 1)
 * Rewards places that combine BOTH high star ratings AND massive public agreement,
 * preventing 10-review 5.0★ noise from beating 50,000-review 4.8★ icons AND preventing
 * high-volume mediocre 4.3★ traps from beating universally loved 4.8★ landmarks.
 */
export function computeConsensusScore(rating: number, reviewCount: number): number {
  if (!rating || rating <= 0) return 0;
  const v = Math.max(0, reviewCount || 0);
  const R = Math.max(0, Math.min(5, rating));
  const m = 450;
  const C = 4.55;
  const bayesian = (v * R + m * C) / (v + m);
  return Math.pow(Math.max(0, bayesian - 3.5), 2) * Math.log(v + 1);
}

export function rankSpots(
  spots: Spot[],
  sortMode: SortMode,
  homeCity?: HomeCity | null
): RankedSpot[] {
  if (spots.length === 0) return [];

  const validRatings = spots.filter((s) => s.rating > 0);
  const meanRating =
    validRatings.length > 0
      ? validRatings.reduce((acc, s) => acc + s.rating, 0) / validRatings.length
      : 4.65;

  const priorWeight = 220;

  const scored: RankedSpot[] = spots.map((spot) => {
    const v = Math.max(0, spot.reviewCount || 0);
    const R = Math.max(0, Math.min(5, spot.rating || 0));

    // Unrated Wikidata / curated spots rank cleanly by real Wikipedia readership + notoriety (never inventing fake Google stars)
    if (R <= 0) {
      const links = Math.max(0, spot.wikiSitelinks || 0);
      const views = Math.max(0, spot.wikiViews || 0);
      const curatedBoost = spot.isCuratedHighlight ? 14 : 0;
      const wikiScore =
        views > 0
          ? Math.min(76, Math.round(22 + Math.log10(views + 1) * 10 + curatedBoost * 0.5))
          : links > 0
            ? Math.min(72, Math.round(28 + Math.log10(links + 1) * 24 + curatedBoost * 0.4))
            : 24 + curatedBoost;
      // Hidden-gem score for unrated spots favors charming mid-tier places (800..18,000 annual readers) over mega-crowds
      const isSweetSpot = views >= 800 && views <= 18000;
      const wikiGemScore = isSweetSpot
        ? Math.min(70, Math.round(54 + Math.log10(views / 400) * 9))
        : links > 0 && links <= 6
          ? Math.round(50 + Math.min(16, links * 2))
          : Math.min(48, wikiScore);
      return {
        ...spot,
        rank: 0,
        bayesianRating: 0,
        smartScore: wikiScore,
        hiddenGemScore: wikiGemScore,
      };
    }

    const bayesian = (v * R + priorWeight * meanRating) / (v + priorWeight);

    // Log credibility factor: rewards real review proof without letting 100k-review icons crush 4.9★ archery gems
    const logVolume = Math.min(1, Math.log10(v + 1) / 5.1);

    // Smart score out of 100: 76% Bayesian star rating quality + 24% review confidence
    const ratingNormalized = Math.max(0, Math.min(1, (bayesian - 3.8) / 1.2));
    const smartScore = Math.round((ratingNormalized * 0.76 + logVolume * 0.24) * 100);

    // Hidden Gem score: rewards very high ratings (>= 4.6) with modest review volume (< 8,000)
    const rawRatingNorm = Math.max(0, Math.min(1, (R - 4.0) / 1.0));
    const obscurityBonus =
      v <= 1500
        ? 1.0
        : v <= 5000
          ? 0.85
          : v <= 12000
            ? 0.6
            : v <= 25000
              ? 0.3
              : 0.1;
    const minProof = Math.min(1, Math.log10(v + 1) / 2.2); // avoid 1-review noise
    const hiddenGemScore = Math.round(
      (rawRatingNorm * 0.62 + obscurityBonus * 0.28 + minProof * 0.1) * 100
    );

    return {
      ...spot,
      rank: 0,
      bayesianRating: Number(bayesian.toFixed(2)),
      smartScore: Math.max(1, Math.min(99, smartScore)),
      hiddenGemScore: Math.max(1, Math.min(99, hiddenGemScore)),
    };
  });

  scored.sort((a, b) => {
    const aRated = a.rating > 0 ? 1 : 0;
    const bRated = b.rating > 0 ? 1 : 0;
    if (bRated !== aRated) return bRated - aRated;

    if (aRated === 1) {
      if (sortMode === 'stars') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.reviewCount - a.reviewCount;
      }
      if (sortMode === 'stars_x_reviews') {
        const scoreA = computeConsensusScore(a.rating, a.reviewCount);
        const scoreB = computeConsensusScore(b.rating, b.reviewCount);
        if (scoreB !== scoreA) return scoreB - scoreA;
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.reviewCount - a.reviewCount;
      }
      if (sortMode === 'most_reviewed') {
        if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
        return b.rating - a.rating;
      }
      if (sortMode === 'hidden_gems') {
        if (b.hiddenGemScore !== a.hiddenGemScore) return b.hiddenGemScore - a.hiddenGemScore;
        return b.rating - a.rating;
      }
      if (sortMode === 'nearest' && homeCity) {
        const da = haversineKm(homeCity.lat, homeCity.lng, a.lat, a.lng);
        const db = haversineKm(homeCity.lat, homeCity.lng, b.lat, b.lng);
        if (da !== db) return da - db;
      }
      if (b.smartScore !== a.smartScore) return b.smartScore - a.smartScore;
      if (b.bayesianRating !== a.bayesianRating) return b.bayesianRating - a.bayesianRating;
      return b.reviewCount - a.reviewCount;
    }

    // Fallback ordering for unrated spots: iconic curated highlights lead, then internationally notable landmarks
    const curA = a.isCuratedHighlight ? 1 : 0;
    const curB = b.isCuratedHighlight ? 1 : 0;
    if (curB !== curA) return curB - curA;

    const linksA = a.wikiSitelinks || 0;
    const linksB = b.wikiSitelinks || 0;
    const viewsA = a.wikiViews || 0;
    const viewsB = b.wikiViews || 0;
    const fameA = Math.log10(viewsA + 10) * 18 + Math.log10(linksA + 1) * 32;
    const fameB = Math.log10(viewsB + 10) * 18 + Math.log10(linksB + 1) * 32;
    if (fameB !== fameA) return fameB - fameA;
    return viewsB - viewsA;
  });

  return scored.map((spot, idx) => ({
    ...spot,
    rank: idx + 1,
  }));
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface DriveLeg {
  distanceKm: number;
  durationMinutes: number;
}

export function estimateDriveLeg(a: Pick<Spot, 'lat' | 'lng'>, b: Pick<Spot, 'lat' | 'lng'>): DriveLeg {
  const straight = haversineKm(a.lat, a.lng, b.lat, b.lng);
  const roadKm = Math.max(1, Math.round(straight * ROAD_WINDING_FACTOR));
  const durationMinutes = Math.max(4, Math.round((roadKm / AVG_ROADTRIP_SPEED_KMH) * 60));
  return { distanceKm: roadKm, durationMinutes };
}

export function computeRouteTotals(stops: Spot[]): {
  legs: DriveLeg[];
  totalDistanceKm: number;
  totalDriveMinutes: number;
  totalVisitHours: number;
} {
  const legs: DriveLeg[] = [];
  let totalDistanceKm = 0;
  let totalDriveMinutes = 0;

  for (let i = 0; i < stops.length - 1; i++) {
    const leg = estimateDriveLeg(stops[i], stops[i + 1]);
    legs.push(leg);
    totalDistanceKm += leg.distanceKm;
    totalDriveMinutes += leg.durationMinutes;
  }

  const totalVisitHours = stops.reduce((sum, s) => sum + (s.durationHours || 2), 0);

  return {
    legs,
    totalDistanceKm,
    totalDriveMinutes,
    totalVisitHours: Number(totalVisitHours.toFixed(1)),
  };
}

/**
 * Optimizes stop order using Nearest Neighbor + 2-opt refinement.
 * If startOrigin is provided, begins with whichever stop is closest to startOrigin.
 */
export function optimizeRoadtripOrder(
  stops: Spot[],
  startOrigin?: Pick<Spot, 'lat' | 'lng'> | null
): Spot[] {
  if (stops.length <= 1) return stops;
  let orderedInput = stops;
  if (startOrigin && stops.length >= 2) {
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < stops.length; i++) {
      const d = haversineKm(startOrigin.lat, startOrigin.lng, stops[i].lat, stops[i].lng);
      if (d < closestDist) {
        closestDist = d;
        closestIdx = i;
      }
    }
    orderedInput = [stops[closestIdx], ...stops.filter((_, i) => i !== closestIdx)];
  }
  if (orderedInput.length <= 2) return orderedInput;

  const remaining = orderedInput.slice(1);
  const route: Spot[] = [orderedInput[0]];

  while (remaining.length > 0) {
    const last = route[route.length - 1];
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const d = haversineKm(last.lat, last.lng, remaining[i].lat, remaining[i].lng);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    route.push(remaining.splice(bestIdx, 1)[0]);
  }

  // Open-path 2-opt pass (preserving start stop[0])
  let improved = true;
  let iterations = 0;
  while (improved && iterations < 40) {
    improved = false;
    iterations++;
    for (let i = 1; i < route.length - 1; i++) {
      for (let k = i + 1; k < route.length; k++) {
        const before =
          haversineKm(route[i - 1].lat, route[i - 1].lng, route[i].lat, route[i].lng) +
          (k + 1 < route.length
            ? haversineKm(route[k].lat, route[k].lng, route[k + 1].lat, route[k + 1].lng)
            : 0);
        const after =
          haversineKm(route[i - 1].lat, route[i - 1].lng, route[k].lat, route[k].lng) +
          (k + 1 < route.length
            ? haversineKm(route[i].lat, route[i].lng, route[k + 1].lat, route[k + 1].lng)
            : 0);
        if (after + 0.01 < before) {
          const reversed = route.slice(i, k + 1).reverse();
          route.splice(i, k - i + 1, ...reversed);
          improved = true;
        }
      }
    }
  }

  return route;
}

export function findNearbySpots(target: Spot, allSpots: Spot[], limit = 4): Array<{ spot: Spot; leg: DriveLeg }> {
  return allSpots
    .filter((s) => s.id !== target.id)
    .map((spot) => ({
      spot,
      leg: estimateDriveLeg(target, spot),
    }))
    .sort((a, b) => a.leg.distanceKm - b.leg.distanceKm)
    .slice(0, limit);
}

export function formatDurationMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs}h` : `${hrs}h ${mins}m`;
}

export function formatReviewCount(count: number): string {
  if (count >= 1000000) return `${(count / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 100000) return `${(count / 1000).toFixed(0)}k`;
  if (count >= 1000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(count);
}

export function formatAnnualReaders(views: number, lang: 'de' | 'en' = 'de'): string {
  const unit = lang === 'de' ? '/J.' : '/yr';
  if (views >= 1000000) return `${(views / 1000000).toFixed(1).replace(/\.0$/, '')}M${unit}`;
  if (views >= 100000) return `${Math.round(views / 1000)}k${unit}`;
  if (views >= 1000) return `${(views / 1000).toFixed(1).replace(/\.0$/, '')}k${unit}`;
  return `${views}${unit}`;
}

export function buildGoogleMapsRouteUrl(
  stops: Spot[],
  startOrigin?: Pick<Spot, 'lat' | 'lng'> | null
): string {
  if (stops.length === 0) return 'https://www.google.com/maps/@51.1657,10.4515,6z';
  const formatCoord = (s: Pick<Spot, 'lat' | 'lng'>) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`;

  if (startOrigin) {
    const origin = encodeURIComponent(formatCoord(startOrigin));
    const destination = encodeURIComponent(formatCoord(stops[stops.length - 1]));
    const middle = stops.slice(0, -1);
    let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin}&destination=${destination}`;
    if (middle.length > 0) {
      url += `&waypoints=${encodeURIComponent(middle.map(formatCoord).join('|'))}`;
    }
    return url;
  }

  if (stops.length === 1) return stops[0].googleMapsUrl;

  const origin = encodeURIComponent(formatCoord(stops[0]));
  const destination = encodeURIComponent(formatCoord(stops[stops.length - 1]));
  const middle = stops.slice(1, -1);

  let url = `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${origin}&destination=${destination}`;
  if (middle.length > 0) {
    url += `&waypoints=${encodeURIComponent(middle.map(formatCoord).join('|'))}`;
  }
  return url;
}

export function formatRoadtripShareText(title: string, stops: Spot[]): string {
  const { legs, totalDistanceKm, totalDriveMinutes, totalVisitHours } = computeRouteTotals(stops);
  const lines = [
    `🗺️ ${title} — Germany Date Roadtrip`,
    `${stops.length} stops · ~${totalDistanceKm} km driving (${formatDurationMinutes(totalDriveMinutes)}) · ~${totalVisitHours}h exploring`,
    '',
  ];

  stops.forEach((spot, idx) => {
    lines.push(
      `${idx + 1}. ${spot.name} (${spot.rating.toFixed(1)}★ · ${formatReviewCount(spot.reviewCount)} reviews) — ${spot.city}`
    );
    lines.push(`   ${spot.subtitle} (~${spot.durationHours}h)`);
    if (legs[idx]) {
      lines.push(
        `   ↓ Drive ~${legs[idx].distanceKm} km (${formatDurationMinutes(legs[idx].durationMinutes)})`
      );
    }
  });

  lines.push('', `Google Maps Route: ${buildGoogleMapsRouteUrl(stops)}`);
  return lines.join('\n');
}

export function matchesSeason(spot: Spot, season: SeasonFilter): boolean {
  if (season === 'all') return true;
  const text = `${spot.bestSeason} ${spot.bestTime} ${spot.vibes.join(' ')} ${spot.description}`.toLowerCase();

  if (season === 'winter') {
    if (/(winter|dec|jan|iglu|christmas|advent|torchlight|icicle|ice rink|snow|year-round)/i.test(text)) {
      return true;
    }
    return spot.weather === 'indoor';
  }
  if (season === 'spring') {
    return !/(late dec|nov – early jan)/i.test(spot.bestSeason) || /year-round/i.test(spot.bestSeason);
  }
  if (season === 'summer') {
    return !/(late dec – apr|nov – early jan)/i.test(spot.bestSeason);
  }
  if (season === 'autumn') {
    if (/(autumn|oct|foliage|sept|sep|fog|mist|vineyard|year-round|apr – nov|mar – nov|may – oct|apr – oct)/i.test(text)) {
      return true;
    }
    return spot.weather === 'indoor';
  }
  return true;
}

export function isWinterHighlight(spot: Spot): boolean {
  const text = `${spot.bestSeason} ${spot.vibes.join(' ')} ${spot.description}`.toLowerCase();
  return /(winter magic|christmas|advent|torchlight|icicle|iglu|ice rink|winterlights|snow walls|illuminated in winter)/i.test(
    text
  );
}

export interface SurpriseDateRequest {
  allSpots: Spot[];
  origin: HomeCity | null;
  maxDriveHours: number; // 0 = anywhere in Germany
  vibe: SurpriseVibe;
  stopCount: number;
  allowUniqueDining: boolean;
  excludeVisitedIds?: Set<string>;
}

export interface SurpriseDateResult {
  title: string;
  stops: Spot[];
  summaryNote: string;
}

const VIBE_TITLES: Record<SurpriseVibe, string[]> = {
  mixed: ['Spontaneous Germany Highlights', 'Secret Castles, Views & Adventure', 'Ultimate Weekend Date Loop'],
  fairytale: ['Fairytale Castles & Romantic Vistas', 'Storybook Germany Date Run', 'Royal Spires & Sunset Roadtrip'],
  archery_action: ['3D Bogenschießen & Adventure Date', 'Robin Hood & Scenic Roadtrip', 'Archery, Bridges & Forest Action'],
  rain_safe: ['Rain-Safe Wonders & Immersive Art', 'Cozy Exhibitions & Secret Caves', 'All-Weather Date Escape'],
  wild_nature: ['Wild Gorges, Lakes & Panoramic Drives', 'Epic Germany Nature Roadtrip', 'Canyons, Cliffs & Sunset Loop'],
  winter_magic: ['Winter Magic, Lights & Cozy Gems', 'Frozen Gorges & Illuminated Trails', 'December Date Roadtrip'],
};

export function generateSurpriseDateRoadtrip({
  allSpots,
  origin,
  maxDriveHours,
  vibe,
  stopCount,
  allowUniqueDining,
  excludeVisitedIds,
}: SurpriseDateRequest): SurpriseDateResult | null {
  const ranked = rankSpots(allSpots, 'smart');

  const pool = ranked.filter((spot) => {
    if (!allowUniqueDining && spot.category === 'unique_dining') return false;
    if (excludeVisitedIds && excludeVisitedIds.has(spot.id)) return false;
    if (origin && maxDriveHours > 0) {
      const leg = estimateDriveLeg(origin, spot);
      if (leg.durationMinutes > maxDriveHours * 60) return false;
    }
    if (vibe === 'rain_safe' && spot.weather === 'outdoor') return false;
    if (vibe === 'winter_magic' && !matchesSeason(spot, 'winter')) return false;
    return true;
  });

  if (pool.length < 2) return null;

  const vibeWeight = (spot: RankedSpot): number => {
    let w = spot.smartScore / 100;
    if (vibe === 'fairytale') {
      if (spot.category === 'castles') w += 0.7;
      if (spot.category === 'unique_dining' || spot.vibes.some((v) => /fairytale|romantic|sunset/i.test(v))) {
        w += 0.35;
      }
    } else if (vibe === 'archery_action') {
      if (spot.category === 'archery') w += 1.2;
      if (spot.category === 'gorges' || spot.category === 'roadtrip') w += 0.35;
    } else if (vibe === 'rain_safe') {
      if (spot.category === 'exhibitions') w += 0.75;
      if (spot.category === 'unique_dining' || spot.category === 'gorges') w += 0.4;
    } else if (vibe === 'wild_nature') {
      if (spot.category === 'scenic' || spot.category === 'gorges') w += 0.75;
      if (spot.category === 'roadtrip') w += 0.45;
    } else if (vibe === 'winter_magic') {
      if (isWinterHighlight(spot)) w += 1.0;
      if (spot.weather === 'indoor') w += 0.4;
    }
    return w;
  };

  // Pick a strong anchor spot matching the vibe (randomized across top candidates for fun re-rolls)
  const sortedAnchors = [...pool].sort((a, b) => vibeWeight(b) - vibeWeight(a));
  const topSlice = sortedAnchors.slice(0, Math.min(10, sortedAnchors.length));
  const anchor = topSlice[Math.floor(Math.random() * topSlice.length)];

  const chosen: RankedSpot[] = [anchor];
  const usedIds = new Set<string>([anchor.id]);
  const usedCats = new Map<string, number>([[anchor.category, 1]]);

  const desiredCount = Math.min(stopCount, pool.length);

  while (chosen.length < desiredCount) {
    const candidates = pool.filter((s) => !usedIds.has(s.id));
    if (candidates.length === 0) break;

    let bestSpot = candidates[0];
    let bestScore = -Infinity;

    for (const cand of candidates) {
      // Distance to closest already-chosen stop (favor tight, drivable clusters!)
      const minDistKm = Math.min(
        ...chosen.map((c) => haversineKm(c.lat, c.lng, cand.lat, cand.lng))
      );
      const proximityScore =
        minDistKm <= 40
          ? 1.4
          : minDistKm <= 85
            ? 1.05
            : minDistKm <= 150
              ? 0.55
              : Math.max(-1.2, 0.2 - (minDistKm - 150) / 140);

      const catCount = usedCats.get(cand.category) || 0;
      const diversityBonus = catCount === 0 ? 0.55 : catCount === 1 ? 0.05 : -0.45;
      const jitter = Math.random() * 0.28;
      const score = vibeWeight(cand) + proximityScore + diversityBonus + jitter;

      if (score > bestScore) {
        bestScore = score;
        bestSpot = cand;
      }
    }

    chosen.push(bestSpot);
    usedIds.add(bestSpot.id);
    usedCats.set(bestSpot.category, (usedCats.get(bestSpot.category) || 0) + 1);
  }

  // If user selected a home city, start the optimized sequence from whichever chosen stop is closest to home!
  let orderedInput: Spot[] = chosen;
  if (origin) {
    orderedInput = [...chosen].sort(
      (a, b) =>
        haversineKm(origin.lat, origin.lng, a.lat, a.lng) -
        haversineKm(origin.lat, origin.lng, b.lat, b.lng)
    );
  }
  const optimized = optimizeRoadtripOrder(orderedInput);

  const titles = VIBE_TITLES[vibe];
  const baseTitle = titles[Math.floor(Math.random() * titles.length)];
  const title = origin ? `${baseTitle} (from ${origin.name})` : baseTitle;

  const uniqueCatCount = new Set(optimized.map((s) => s.category)).size;
  const summaryNote = `Generated ${optimized.length} stops across ${uniqueCatCount} categories${
    origin ? ` within ~${maxDriveHours > 0 ? `${maxDriveHours}h` : 'Germany'} of ${origin.name}` : ''
  }.`;

  return { title, stops: optimized, summaryNote };
}

/**
 * Ray-casting point-in-polygon check for freehand drawn map zones.
 */
export function isPointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isSpotInArea(spot: Pick<Spot, 'lat' | 'lng'>, area: AreaSelection | null): boolean {
  if (!area) return true;
  if (area.type === 'radius') {
    const dist = haversineKm(area.center[0], area.center[1], spot.lat, spot.lng);
    return dist <= area.radiusKm;
  }
  return isPointInPolygon(spot.lat, spot.lng, area.points);
}
