export type CategoryId =
  | 'castles'
  | 'ruins'
  | 'lakes'
  | 'old_towns'
  | 'scenic'
  | 'gorges'
  | 'caves_mines'
  | 'wineries'
  | 'unique_dining'
  | 'theme_parks'
  | 'tech_science'
  | 'exhibitions'
  | 'spas'
  | 'roadtrip'
  | 'archery'
  | 'wildlife'
  | 'gardens'
  | 'monasteries';

export type RegionId =
  | 'all'
  | 'bavaria_alps'
  | 'black_forest'
  | 'rhine_moselle'
  | 'saxon_east'
  | 'harz_central'
  | 'nrw_eifel'
  | 'north_coast'
  | 'berlin_brandenburg'
  | 'franconia_swabia';

export type WeatherMode = 'outdoor' | 'indoor' | 'both';
export type WeatherFilter = 'all' | 'outdoor' | 'rain_safe';
export type SeasonFilter = 'all' | 'winter' | 'spring' | 'summer' | 'autumn';
export type SortMode =
  | 'stars'
  | 'stars_x_reviews'
  | 'smart'
  | 'hidden_gems'
  | 'most_reviewed'
  | 'nearest';
export type MapStyle = 'atlas' | 'topo' | 'satellite';
export type SurpriseVibe =
  | 'mixed'
  | 'fairytale'
  | 'archery_action'
  | 'rain_safe'
  | 'wild_nature'
  | 'winter_magic';

export interface HomeCity {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface RoadRouteData {
  provider: 'osrm' | 'estimated';
  geometry: [number, number][];
  legs: Array<{ distanceKm: number; durationMinutes: number }>;
  totalDistanceKm: number;
  totalDriveMinutes: number;
}

export type MapDrawTool = 'none' | 'radius' | 'draw';

export type AreaSelection =
  | {
      type: 'radius';
      center: [number, number];
      radiusKm: number;
      label?: string;
    }
  | {
      type: 'polygon';
      points: [number, number][];
    };

export interface ReviewSnippet {
  author: string;
  rating: number;
  text: string;
  relativeTime?: string;
}

export interface PhotoAttribution {
  displayName: string;
  uri: string | null;
}

export interface CommunityTip {
  text: string;
  rating: number;
  at: string;
}

export interface CommunitySpotSummary {
  avg: number;
  count: number;
  tips: CommunityTip[];
}

export interface Spot {
  id: string;
  googlePlaceId?: string;
  name: string;
  subtitle: string;
  category: CategoryId;
  region: Exclude<RegionId, 'all'>;
  state: string;
  city: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  ratingSource?: 'google' | 'community';
  communityRating?: number;
  communityCount?: number;
  communityTips?: CommunityTip[];
  isCuratedHighlight?: boolean;
  wikiSitelinks?: number;
  wikiViews?: number;
  source: 'curated' | 'google_live' | 'osm_live' | 'wikidata';
  weather: WeatherMode;
  durationHours: number;
  priceTier: 'free' | 'low' | 'medium';
  bestSeason: string;
  bestTime: string;
  vibes: string[];
  description: string;
  dateTip: string;
  googleMapsUrl: string;
  photoUrl?: string;
  thumbUrl?: string;
  photoUrls?: string[];
  photoAttributions?: Array<PhotoAttribution | null>;
  wikipediaTag?: string;
  reviews: ReviewSnippet[];
  openNow?: boolean;
  formattedAddress?: string;
}

export interface RankedSpot extends Spot {
  rank: number;
  bayesianRating: number;
  smartScore: number; // 0-100 index combining rating quality & review volume
  hiddenGemScore: number; // 0-100 index favoring high stars with fewer crowds
}

export interface MapBounds {
  north: number;
  south: number;
  east: number;
  west: number;
}

export interface SavedRoadtrip {
  id: string;
  name: string;
  spotIds: string[];
  createdAt: string;
}

export interface RoadtripTemplate {
  id: string;
  name: string;
  tagline: string;
  regionLabel: string;
  spotIds: string[];
}
