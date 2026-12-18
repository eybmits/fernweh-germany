import type { CategoryId, HomeCity, RegionId, RoadtripTemplate } from '../types';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  shortLabel: string;
  germanLabel: string;
  color: string;
  bgSoft: string;
  textColor: string;
  borderColor: string;
  emoji: string;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  castles: {
    id: 'castles',
    label: 'Castles & Palaces',
    shortLabel: 'Castles',
    germanLabel: 'Burgen & Schlösser',
    color: '#88292F',
    bgSoft: '#FBF4F4',
    textColor: '#7A2329',
    borderColor: '#EBD6D7',
    emoji: '•',
  },
  ruins: {
    id: 'ruins',
    label: 'Medieval Ruins',
    shortLabel: 'Ruins',
    germanLabel: 'Burgruinen',
    color: '#6E4C36',
    bgSoft: '#F8F4F0',
    textColor: '#5B3E2B',
    borderColor: '#E5D9CE',
    emoji: '•',
  },
  lakes: {
    id: 'lakes',
    label: 'Lakes, Islands & Coast',
    shortLabel: 'Lakes & Coast',
    germanLabel: 'Seen, Inseln & Küste',
    color: '#19647E',
    bgSoft: '#F1F7FA',
    textColor: '#145166',
    borderColor: '#CEE2EA',
    emoji: '•',
  },
  scenic: {
    id: 'scenic',
    label: 'Viewpoints & Peaks',
    shortLabel: 'Viewpoints',
    germanLabel: 'Aussichtspunkte & Berge',
    color: '#23577A',
    bgSoft: '#F2F6FA',
    textColor: '#1C4866',
    borderColor: '#D2DFEA',
    emoji: '•',
  },
  gorges: {
    id: 'gorges',
    label: 'Gorges, Caves & Salt Mines',
    shortLabel: 'Gorges & Mines',
    germanLabel: 'Klammen, Höhlen & Salzbergwerke',
    color: '#1A5E63',
    bgSoft: '#F1F8F8',
    textColor: '#154F54',
    borderColor: '#CFE4E5',
    emoji: '•',
  },
  archery: {
    id: 'archery',
    label: 'Bogenschießen (3D)',
    shortLabel: 'Bogenschießen',
    germanLabel: '3D-Bogenparcours & Bogenschießen',
    color: '#1E5641',
    bgSoft: '#F2F7F4',
    textColor: '#194937',
    borderColor: '#D2E3DB',
    emoji: '•',
  },
  exhibitions: {
    id: 'exhibitions',
    label: 'Exhibitions & Tech',
    shortLabel: 'Exhibitions',
    germanLabel: 'Sonderausstellungen & Erlebnis',
    color: '#4E3C7A',
    bgSoft: '#F6F4FA',
    textColor: '#433369',
    borderColor: '#DFD9EC',
    emoji: '•',
  },
  gardens: {
    id: 'gardens',
    label: 'Gardens & Palace Parks',
    shortLabel: 'Gardens',
    germanLabel: 'Schlossparks & Botanische Gärten',
    color: '#2D6A4F',
    bgSoft: '#F2F8F4',
    textColor: '#23543E',
    borderColor: '#D1E5D8',
    emoji: '•',
  },
  wildlife: {
    id: 'wildlife',
    label: 'Wildlife & Falconry',
    shortLabel: 'Wildlife',
    germanLabel: 'Wildparks, Falknerei & Aquarien',
    color: '#5C6B2E',
    bgSoft: '#F6F8F1',
    textColor: '#4A5724',
    borderColor: '#DCE3CC',
    emoji: '•',
  },
  monasteries: {
    id: 'monasteries',
    label: 'Monasteries & Abbeys',
    shortLabel: 'Monasteries',
    germanLabel: 'Klöster & Abteien',
    color: '#6B4E71',
    bgSoft: '#F8F4F9',
    textColor: '#583F5E',
    borderColor: '#E3D7E6',
    emoji: '•',
  },
  spas: {
    id: 'spas',
    label: 'Spas & Therme',
    shortLabel: 'Spas & Therme',
    germanLabel: 'Thermen & Wellness-Oasen',
    color: '#287271',
    bgSoft: '#F1F8F8',
    textColor: '#205D5C',
    borderColor: '#CFE4E3',
    emoji: '•',
  },
  roadtrip: {
    id: 'roadtrip',
    label: 'Scenic Drives & Action',
    shortLabel: 'Roadtrips',
    germanLabel: 'Panoramastraßen, Brücken & Action',
    color: '#8A5A1E',
    bgSoft: '#FAF6EE',
    textColor: '#754C18',
    borderColor: '#EAE0CC',
    emoji: '•',
  },
  unique_dining: {
    id: 'unique_dining',
    label: 'Special Dining, Distilleries & Wineries',
    shortLabel: 'Food & Craft',
    germanLabel: 'Erlebnisgastronomie, Brennereien, Brauereien & Weingüter',
    color: '#9A4322',
    bgSoft: '#FBF5F1',
    textColor: '#82381B',
    borderColor: '#EBD9CE',
    emoji: '•',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = [
  CATEGORIES.castles,
  CATEGORIES.lakes,
  CATEGORIES.scenic,
  CATEGORIES.gorges,
  CATEGORIES.unique_dining,
  CATEGORIES.roadtrip,
  CATEGORIES.exhibitions,
  CATEGORIES.spas,
  CATEGORIES.archery,
  CATEGORIES.wildlife,
  CATEGORIES.gardens,
  CATEGORIES.monasteries,
  CATEGORIES.ruins,
];

export interface RegionMeta {
  id: RegionId;
  label: string;
  center: [number, number];
  zoom: number;
}

export const REGIONS: RegionMeta[] = [
  { id: 'all', label: 'All of Germany', center: [51.1657, 10.4515], zoom: 6 },
  { id: 'bavaria_alps', label: 'Bavaria & Alps', center: [47.72, 11.45], zoom: 8 },
  { id: 'black_forest', label: 'Black Forest & Bodensee', center: [48.18, 8.32], zoom: 8 },
  { id: 'rhine_moselle', label: 'Rhine, Moselle & Saar', center: [49.92, 7.22], zoom: 8 },
  { id: 'franconia_swabia', label: 'Franconia & Swabian Jura', center: [49.05, 9.85], zoom: 8 },
  { id: 'nrw_eifel', label: 'NRW, Ruhr & Eifel', center: [51.1, 7.3], zoom: 8 },
  { id: 'harz_central', label: 'Harz & Thuringia', center: [51.35, 10.65], zoom: 8 },
  { id: 'saxon_east', label: 'Saxon Switzerland & Saxony', center: [51.15, 13.55], zoom: 8 },
  { id: 'berlin_brandenburg', label: 'Berlin & Brandenburg', center: [52.28, 13.4], zoom: 8 },
  { id: 'north_coast', label: 'North & Baltic Coast', center: [53.85, 10.3], zoom: 7 },
];

export const ROADTRIP_TEMPLATES: RoadtripTemplate[] = [
  {
    id: 'moselle-castles-archery',
    name: 'Moselle Castles, Bridge & Eifel Archery',
    tagline: 'Medieval spires, a 360m forest suspension bridge & woodland 3D Bogenschießen',
    regionLabel: 'Moselle & Eifel',
    spotIds: ['burg-eltz', 'geierlay-bridge', 'reichsburg-cochem', 'bogenparcours-eifel', 'burg-satzvey'],
  },
  {
    id: 'alps-gorges-panoramas',
    name: 'Bavarian Alps Fairytale, Gorges & Summit Drive',
    tagline: 'Turquoise lakes, roaring rock gorges, alpine archery & Germany’s highest scenic road',
    regionLabel: 'Bavaria & Alps',
    spotIds: [
      'bogenparcours-allgaeu-bolsterlang',
      'breitachklamm',
      'schloss-neuschwanstein',
      'eibsee-zugspitze',
      'partnachklamm',
      'rossfeldpanoramastrasse',
      'koenigssee-obersee',
    ],
  },
  {
    id: 'black-forest-treetops-archery',
    name: 'Black Forest B500, Treetops & 3D Archery',
    tagline: 'Panoramic ridge highway, spiral canopy tower, waterfalls & forest archery date',
    regionLabel: 'Black Forest',
    spotIds: [
      'baumwipfelpfad-schwarzwald',
      'schwarzwaldhochstrasse-b500',
      'triberger-wasserfaelle',
      'bogenparcours-eisenbach',
      'todtnauer-wasserfall',
    ],
  },
  {
    id: 'franconia-bow-caves-castle',
    name: 'Franconian Archery, Caves, Water Castle & Historic Inn',
    tagline: 'Top-rated 3D archery paired with caves, a water castle & Germany’s oldest inn',
    regionLabel: 'Spessart & Franconia',
    spotIds: [
      'schloss-mespelbrunn',
      'bogenparcours-collenberg',
      'gasthaus-zum-riesen-miltenberg',
      'rothenburg-stadtmauer',
      'bogenparcours-pottenstein',
      'teufelshoehle-pottenstein',
    ],
  },
  {
    id: 'ruhr-light-exhibitions',
    name: 'Ruhr Mega-Exhibitions & Rhine Castle Sunset',
    tagline: 'Rain-proof 360° digital light cathedrals, UNESCO industrial art & Neo-Gothic views',
    regionLabel: 'NRW & Ruhr',
    spotIds: [
      'gasometer-oberhausen',
      'zeche-zollverein',
      'phoenix-des-lumieres',
      'schloss-drachenburg',
    ],
  },
  {
    id: 'saxony-rocks-panoramas',
    name: 'Saxon Switzerland Rocks, Mirror Bridge & 360° Art',
    tagline: 'Sandstone canyon sunrises, hilltop fortress, Devil’s Bridge & Panometer',
    regionLabel: 'Saxony',
    spotIds: [
      'panometer-leipzig',
      'schloss-moritzburg',
      'bastei-bridge',
      'festung-koenigstein',
      'rakotzbruecke',
    ],
  },
  {
    id: 'winter-magic-bavaria-alps',
    name: 'Winter Magic: Ice Gorge, Snow Igloos & 2,962m Summit',
    tagline: 'Frozen Partnachklamm icicles, Zugspitze Iglu-Dorf snow art, turquoise Eibsee & summit dining',
    regionLabel: 'Bavarian Alps',
    spotIds: [
      'partnachklamm',
      'eibsee-zugspitze',
      'alpen-iglu-dorf',
      'panorama-2962-zugspitze',
      'schloss-neuschwanstein',
    ],
  },
  {
    id: 'harz-castles-archery-bridges',
    name: 'Harz Mountains: Fairytale Castle, 3D Archery & Megazipline',
    tagline: 'Wernigerode castle views, 458m Titan-RT canyon bridge, Harz 3D archery & Devil’s Wall',
    regionLabel: 'Harz',
    spotIds: [
      'burg-wernigerode',
      'titan-rt-harzdrenalin',
      'bogenparcours-hohegeiss',
      'teufelsmauer-harz',
      'quedlinburg-schlossberg',
    ],
  },
];

export const GERMAN_CITIES: HomeCity[] = [
  { id: 'munich', name: 'Munich', lat: 48.1351, lng: 11.582 },
  { id: 'berlin', name: 'Berlin', lat: 52.52, lng: 13.405 },
  { id: 'hamburg', name: 'Hamburg', lat: 53.5511, lng: 9.9937 },
  { id: 'cologne', name: 'Cologne', lat: 50.9375, lng: 6.9603 },
  { id: 'frankfurt', name: 'Frankfurt', lat: 50.1109, lng: 8.6821 },
  { id: 'stuttgart', name: 'Stuttgart', lat: 48.7758, lng: 9.1829 },
  { id: 'duesseldorf', name: 'Düsseldorf', lat: 51.2277, lng: 6.7735 },
  { id: 'leipzig', name: 'Leipzig', lat: 51.3397, lng: 12.3731 },
  { id: 'dresden', name: 'Dresden', lat: 51.0504, lng: 13.7373 },
  { id: 'nuremberg', name: 'Nuremberg', lat: 49.4521, lng: 11.0767 },
  { id: 'hannover', name: 'Hannover', lat: 52.3759, lng: 9.732 },
  { id: 'freiburg', name: 'Freiburg', lat: 47.999, lng: 7.8421 },
  { id: 'dortmund', name: 'Dortmund', lat: 51.5136, lng: 7.4653 },
  { id: 'heidelberg', name: 'Heidelberg', lat: 49.3988, lng: 8.6724 },
  { id: 'wuerzburg', name: 'Würzburg', lat: 49.7913, lng: 9.9534 },
  { id: 'kassel', name: 'Kassel', lat: 51.3127, lng: 9.4797 },
];
