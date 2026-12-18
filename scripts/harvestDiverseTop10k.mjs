// Broadens Fernweh's Germany atlas beyond castles to ALL high-appeal roadtrip & date
// destinations: Salt mines (Salzbergwerke), distilleries, historic breweries, wineries,
// destination restaurants, theme parks, steam trains, UNESCO squares, opera houses,
// alpine huts, thermal spas, and wildlife parks — then selects the TRUE Top 10,000 in total!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const UA = 'FernwehDE-DiverseTop10k/1.0 (https://eybmits.github.io/fernweh-germany/)';
const EXACT_TOTAL = 10000;

const BAD_PHOTO_RE =
  /(wappen|logo|coat_of_arms|flag_of|siegel|karte|locator|map_|_map\.|lageplan|grundriss|stadtplan|flurkarte|schema|diagram|icon|symbol|emblem|infotafel|informationstafel|gedenktafel|denkmaltafel|hinweistafel|hinweisschild|wegweiser|ortsschild|plaque|merian|kupferstich|stahlstich|holzstich|radierung|lithograph|zeichnung|drawing|sketch|illustration|postkarte|ansichtskarte|bundesarchiv|fotothek|portrait|bueste|bust_|grabstein|epitaph|scherbe|münze|muenze|coin|ticket|stempel|briefmarke|baustelle|construction|parkplatz|toilet|\bwc_|commons-logo|wikipedia-logo|wikidata-logo|question_book|edit-clear|ambox|disambig|360x180|360gx180g|equirectangular|stereoskopie|tombleson|wandmalerei|gemälde|gemaelde|painting|oil_on_canvas|flasche|bottle|etikett|label_|kronkorken|bierdeckel|coaster|menu|speisekarte)/i;

const VINTAGE_YEAR_RE = /(?:^|[\s,(])(?:1[5-8]\d\d|19[0-5]\d)(?:[\s,.)]|$)/;

const NOISE_RE =
  /(begriffsklärung|list of|liste der|liste von|friedhof|cemetery|bahnhof|flughafen|airport|krankenhaus|hospital|klinik|grundschule|gymnasium|realschule|universität|hochschule|autobahn|supermarkt|finanzamt|polizei|justizvollzug|kläranlage|mülldeponie|sendemast|funkmast|umspannwerk|kaserne|parkhaus|tankstelle|mcdonald|burger king|subway|starbucks|kz\b|konzentrationslager|vernichtungslager)/i;

const GOOD_PHOTO_RE =
  /(panorama|pano|sunset|sonnenuntergang|sunrise|sonnenaufgang|aerial|luftbild|drohne|drone|hdr|golden|abend|nacht|night|spiegelung|reflection|herbst|autumn|winter|sommer)/i;

// 62 curated flagship high-appeal German destinations across salt mines, distilleries,
// historic breweries, wineries, special dining, theme parks, steam trains, UNESCO towns & zoos!
const CURATED_DIVERSE_HIGHLIGHTS = [
  // ===== SALT MINES & UNDERGROUND WONDERS (gorges) =====
  { id: 'salzbergwerk-berchtesgaden', name: 'Salzbergwerk Berchtesgaden', subtitle: '500-year-old active salt mine with miner slides & underground salt lake', category: 'gorges', city: 'Berchtesgaden', lat: 47.6373, lng: 13.0156, rating: 4.6, reviewCount: 16500, wikiTitle: 'Salzbergwerk Berchtesgaden' },
  { id: 'erlebnis-bergwerk-merkers', name: 'Erlebnis Bergwerk Merkers', subtitle: '800m deep crystal grotto & world’s largest underground concert hall', category: 'gorges', city: 'Krayenberggemeinde', lat: 50.8186, lng: 10.0567, rating: 4.8, reviewCount: 3800, wikiTitle: 'Erlebnisbergwerk Merkers' },
  { id: 'salzbergwerk-bad-friedrichshall', name: 'Besucherbergwerk Bad Friedrichshall', subtitle: '180m underground salt chambers, light shows & dome hall', category: 'gorges', city: 'Bad Friedrichshall', lat: 49.2225, lng: 9.2116, rating: 4.6, reviewCount: 4200, wikiTitle: 'Salzbergwerk Bad Friedrichshall' },
  { id: 'rammelsberg-goslar', name: 'Weltkulturerbe Rammelsberg', subtitle: '1,000-year UNESCO silver & copper mine with underground train', category: 'gorges', city: 'Goslar (Harz)', lat: 51.8919, lng: 10.4201, rating: 4.7, reviewCount: 6400, wikiTitle: 'Rammelsberg' },
  { id: 'besucherbergwerk-f60', name: 'Besucherbergwerk F60', subtitle: '502m “Lying Eiffel Tower of Lusatia” colossal mining bridge', category: 'exhibitions', city: 'Lichterfeld', lat: 51.5861, lng: 13.7769, rating: 4.6, reviewCount: 4600, wikiTitle: 'Förderbrücke F60' },
  { id: 'salzmuseum-lueneburg', name: 'Deutsches Salzmuseum Lüneburg', subtitle: '1,000-year medieval saltworks in the historic Hanseatic salt town', category: 'exhibitions', city: 'Lüneburg', lat: 53.2463, lng: 10.4021, rating: 4.6, reviewCount: 2900, wikiTitle: 'Deutsches Salzmuseum' },
  { id: 'bergbau-museum-bochum', name: 'Deutsches Bergbau-Museum Bochum', subtitle: 'World’s largest mining museum with 2.5 km underground visitor mine', category: 'exhibitions', city: 'Bochum', lat: 51.4889, lng: 7.2167, rating: 4.6, reviewCount: 8100, wikiTitle: 'Deutsches Bergbau-Museum Bochum' },
  { id: 'barbarossahoehle-kyffhaeuser', name: 'Barbarossahöhle', subtitle: 'Rare alabaster gypsum cave with underground emerald lakes', category: 'gorges', city: 'Kyffhäuserland', lat: 51.3742, lng: 11.0361, rating: 4.5, reviewCount: 3900, wikiTitle: 'Barbarossahöhle' },

  // ===== DISTILLERIES, HISTORIC BREWERIES, WINERIES & SPECIAL DINING (unique_dining -> Food & Craft) =====
  { id: 'slyrs-whisky-schliersee', name: 'Slyrs Whisky Destillerie', subtitle: 'Bavaria’s famous alpine single malt whisky distillery & tasting room', category: 'unique_dining', city: 'Schliersee', lat: 47.7031, lng: 11.8691, rating: 4.7, reviewCount: 3400, wikiTitle: 'Slyrs' },
  { id: 'lantenhammer-destillerie', name: 'Lantenhammer Erlebnisdestillerie', subtitle: 'Artisan Bavarian fruit spirits, copper stills & guided tastings', category: 'unique_dining', city: 'Hausham (Schliersee)', lat: 47.7438, lng: 11.8392, rating: 4.8, reviewCount: 1600, wikiTitle: 'Schliersee' },
  { id: 'st-kilian-distillers', name: 'St. Kilian Distillers', subtitle: 'Germany’s largest single malt whisky distillery with Scottish pot stills', category: 'unique_dining', city: 'Rüdenau (Odenwald)', lat: 49.7131, lng: 9.1847, rating: 4.8, reviewCount: 1200, wikiTitle: 'Miltenberg' },
  { id: 'schlitzer-destillerie', name: 'Schlitzer Korn- & Edelobstbrennerei', subtitle: 'Founded in 1585 — one of the world’s oldest active distilleries', category: 'unique_dining', city: 'Schlitz (Hesse)', lat: 50.6744, lng: 9.5608, rating: 4.7, reviewCount: 850, wikiTitle: 'Schlitz (Vogelsbergkreis)' },
  { id: 'rotkaeppchen-sektkellerei', name: 'Rotkäppchen Sektkellerei', subtitle: '1856 vaulted champagne cellars & giant 120,000-liter oak barrel', category: 'unique_dining', city: 'Freyburg (Saale-Unstrut)', lat: 51.2131, lng: 11.7711, rating: 4.6, reviewCount: 4900, wikiTitle: 'Rotkäppchen Sektkellerei' },
  { id: 'weihenstephan-brewery', name: 'Staatsbrauerei Weihenstephan (Est. 1040)', subtitle: 'The world’s oldest continuously operating brewery & hilltop beer garden', category: 'unique_dining', city: 'Freising', lat: 48.3953, lng: 11.7289, rating: 4.6, reviewCount: 5800, wikiTitle: 'Bayerische Staatsbrauerei Weihenstephan' },
  { id: 'schlenkerla-bamberg', name: 'Schlenkerla Rauchbierbrauerei', subtitle: '1405 timbered Franconian tavern famed for oak-smoked beer', category: 'unique_dining', city: 'Bamberg', lat: 49.8917, lng: 10.8849, rating: 4.6, reviewCount: 12800, wikiTitle: 'Schlenkerla' },
  { id: 'hofbraeuhaus-muenchen', name: 'Hofbräuhaus München', subtitle: '1589 royal Bavarian beer hall with vaulted painted ceilings & brass music', category: 'unique_dining', city: 'Munich', lat: 48.1376, lng: 11.5798, rating: 4.4, reviewCount: 89000, wikiTitle: 'Hofbräuhaus am Platzl' },
  { id: 'augustiner-keller-muenchen', name: 'Augustiner-Keller Biergarten', subtitle: '5,000-seat chestnut-shaded historic Munich beer garden & vaulted cellar', category: 'unique_dining', city: 'Munich', lat: 48.1429, lng: 11.5515, rating: 4.6, reviewCount: 24500, wikiTitle: 'Augustiner-Keller' },
  { id: 'schloss-vollrads-rheingau', name: 'Schloss Vollrads Weingut', subtitle: '800-year moated water tower & Riesling estate in the Rheingau hills', category: 'unique_dining', city: 'Oestrich-Winkel', lat: 50.0169, lng: 7.9977, rating: 4.6, reviewCount: 2400, wikiTitle: 'Schloss Vollrads' },
  { id: 'schokoladenmuseum-koeln', name: 'Schokoladenmuseum Köln', subtitle: 'Rhine peninsula chocolate museum with 3m golden chocolate fountain', category: 'unique_dining', city: 'Cologne', lat: 50.9322, lng: 6.9642, rating: 4.4, reviewCount: 36200, wikiTitle: 'Schokoladenmuseum Köln' },
  { id: 'ritter-sport-schokowelt', name: 'Ritter Sport Bunte Schokowelt', subtitle: 'Flagship chocolate museum, custom bar workshop & factory outlet', category: 'unique_dining', city: 'Waldenbuch (Stuttgart)', lat: 48.6368, lng: 9.1318, rating: 4.5, reviewCount: 9600, wikiTitle: 'Waldenbuch' },
  { id: 'speicherstadt-kaffeeroesterei', name: 'Speicherstadt Kaffeerösterei', subtitle: '1888 brick warehouse coffee roastery on Hamburg’s UNESCO canals', category: 'unique_dining', city: 'Hamburg', lat: 53.5439, lng: 9.9949, rating: 4.6, reviewCount: 7400, wikiTitle: 'Speicherstadt' },
  { id: 'schwarzwaldstube-baiersbronn', name: 'Schwarzwaldstube — Traube Tonbach', subtitle: 'Legendary 3-Michelin-star Black Forest culinary pilgrimage destination', category: 'unique_dining', city: 'Baiersbronn', lat: 48.5326, lng: 8.3563, rating: 4.9, reviewCount: 980, wikiTitle: 'Hotel Traube Tonbach' },
  { id: 'brauhaus-frueh-koeln', name: 'Brauhaus Früh am Dom', subtitle: 'Iconic 1904 Kölsch brewery tavern steps from Cologne Cathedral', category: 'unique_dining', city: 'Cologne', lat: 50.9403, lng: 6.9569, rating: 4.4, reviewCount: 34000, wikiTitle: 'Cölner Hofbräu Früh' },

  // ===== THEME PARKS, STEAM TRAINS, COASTERS & EPIC ROADTRIP ADVENTURES (roadtrip) =====
  { id: 'europa-park-rust', name: 'Europa-Park Rust', subtitle: 'Europe’s #1 themed resort with 17 European realms & world-class coasters', category: 'roadtrip', city: 'Rust (Black Forest)', lat: 48.266, lng: 7.722, rating: 4.8, reviewCount: 138000, wikiTitle: 'Europa-Park' },
  { id: 'phantasialand-bruehl', name: 'Phantasialand', subtitle: 'Ultra-immersive steampunk & fantasy worlds (Rookburgh, Klugheim)', category: 'roadtrip', city: 'Brühl (Cologne)', lat: 50.799, lng: 6.8794, rating: 4.7, reviewCount: 96000, wikiTitle: 'Phantasialand' },
  { id: 'tropical-islands-brandenburg', name: 'Tropical Islands Resort', subtitle: 'Indoor rainforest, sandy beach & lagoon inside a colossal airship hangar', category: 'spas', city: 'Krausnick', lat: 52.0389, lng: 13.7486, rating: 4.3, reviewCount: 56000, wikiTitle: 'Tropical Islands' },
  { id: 'erlebnispark-tripsdrill', name: 'Erlebnispark Tripsdrill', subtitle: 'Germany’s oldest theme park nestled in Swabian vineyards with wildlife park', category: 'roadtrip', city: 'Cleebronn', lat: 49.0352, lng: 9.0518, rating: 4.7, reviewCount: 24500, wikiTitle: 'Erlebnispark Tripsdrill' },
  { id: 'heide-park-soltau', name: 'Heide Park Resort', subtitle: 'Northern Germany’s biggest coaster park with Colossos wooden coaster', category: 'roadtrip', city: 'Soltau', lat: 53.0247, lng: 9.8781, rating: 4.4, reviewCount: 46000, wikiTitle: 'Heide Park' },
  { id: 'hansa-park-sierksdorf', name: 'HANSA-PARK', subtitle: 'Germany’s only seaside theme park overlooking the Baltic Bay of Lübeck', category: 'roadtrip', city: 'Sierksdorf', lat: 54.0757, lng: 10.7795, rating: 4.6, reviewCount: 29000, wikiTitle: 'Hansa-Park' },
  { id: 'wuppertaler-schwebebahn', name: 'Wuppertaler Schwebebahn', subtitle: '1901 suspended monorail gliding 12m above the Wupper River', category: 'roadtrip', city: 'Wuppertal', lat: 51.2562, lng: 7.1508, rating: 4.7, reviewCount: 8600, wikiTitle: 'Wuppertaler Schwebebahn' },
  { id: 'brockenbahn-harz', name: 'Harzer Schmalspurbahnen — Brockenbahn', subtitle: 'Historic steam locomotive climbing misty Harz forests to the Brocken summit', category: 'roadtrip', city: 'Wernigerode (Harz)', lat: 51.8001, lng: 10.6164, rating: 4.7, reviewCount: 6200, wikiTitle: 'Brockenbahn' },
  { id: 'rasender-roland-ruegen', name: 'Rasender Roland Steam Railway', subtitle: '1895 narrow-gauge steam train linking Rügen’s Baltic resort towns', category: 'roadtrip', city: 'Putbus / Binz (Rügen)', lat: 54.3982, lng: 13.6061, rating: 4.7, reviewCount: 4800, wikiTitle: 'Rügensche Bäderbahn' },
  { id: 'baumwipfelpfad-bayerischer-wald', name: 'Baumwipfelpfad Bayerischer Wald', subtitle: 'Iconic 44m wooden “Tree Egg” spiral tower above the Bavarian Forest', category: 'roadtrip', city: 'Neuschönau', lat: 48.8919, lng: 13.4894, rating: 4.7, reviewCount: 14200, wikiTitle: 'Baumwipfelpfad Bayerischer Wald' },
  { id: 'baumwipfelpfad-ruegen', name: 'Baumwipfelpfad Naturerbe Zentrum Rügen', subtitle: 'Eagle’s-nest spiral tower overlooking the Baltic Sea & Jasmund cliffs', category: 'roadtrip', city: 'Prora (Rügen)', lat: 54.4264, lng: 13.5621, rating: 4.6, reviewCount: 11400, wikiTitle: 'Naturerbe-Zentrum Rügen' },
  { id: 'olympiapark-muenchen', name: 'Olympiapark & Olympiaturm München', subtitle: '1972 iconic tented roofs, lakeside hills & 291m Alps-view tower', category: 'gardens', city: 'Munich', lat: 48.1755, lng: 11.5518, rating: 4.7, reviewCount: 58000, wikiTitle: 'Olympiapark (München)' },

  // ===== ICONIC LANDMARKS, UNESCO OLD TOWNS & MONUMENTS (scenic / monasteries / exhibitions) =====
  { id: 'brandenburger-tor-berlin', name: 'Brandenburger Tor', subtitle: 'Germany’s iconic neoclassical triumphal arch & historic heart of Berlin', category: 'scenic', city: 'Berlin', lat: 52.5163, lng: 13.3777, rating: 4.7, reviewCount: 185000, wikiTitle: 'Brandenburger Tor' },
  { id: 'koelner-dom', name: 'Kölner Dom (UNESCO)', subtitle: '157m Gothic twin-spired cathedral & panoramic 533-step tower climb', category: 'monasteries', city: 'Cologne', lat: 50.9413, lng: 6.9583, rating: 4.8, reviewCount: 94000, wikiTitle: 'Kölner Dom' },
  { id: 'frauenkirche-dresden', name: 'Frauenkirche Dresden', subtitle: 'Reborn Baroque sandstone dome overlooking the Elbe & Old Town', category: 'monasteries', city: 'Dresden', lat: 51.0519, lng: 13.7416, rating: 4.8, reviewCount: 46000, wikiTitle: 'Frauenkirche (Dresden)' },
  { id: 'semperoper-dresden', name: 'Semperoper Dresden', subtitle: 'Dresden’s opulent Italian High Renaissance opera palace on Theaterplatz', category: 'exhibitions', city: 'Dresden', lat: 51.0545, lng: 13.7352, rating: 4.7, reviewCount: 26000, wikiTitle: 'Semperoper' },
  { id: 'ulmer-muenster', name: 'Ulmer Münster', subtitle: 'World’s tallest church steeple (161.5m) with views to the Swiss Alps', category: 'monasteries', city: 'Ulm', lat: 48.3986, lng: 9.9924, rating: 4.7, reviewCount: 24000, wikiTitle: 'Ulmer Münster' },
  { id: 'porta-nigra-trier', name: 'Porta Nigra (UNESCO)', subtitle: '170 AD monumental Roman city gate — largest north of the Alps', category: 'ruins', city: 'Trier', lat: 49.7596, lng: 6.6441, rating: 4.7, reviewCount: 28000, wikiTitle: 'Porta Nigra' },
  { id: 'holstentor-luebeck', name: 'Holstentor & UNESCO Altstadt Lübeck', subtitle: 'Iconic 1478 twin-towered brick city gate & island old town', category: 'castles', city: 'Lübeck', lat: 53.8662, lng: 10.6797, rating: 4.6, reviewCount: 29000, wikiTitle: 'Holstentor' },
  { id: 'kraemerbruecke-erfurt', name: 'Krämerbrücke Erfurt', subtitle: 'Medieval stone bridge lined end-to-end with inhabited half-timbered houses', category: 'scenic', city: 'Erfurt', lat: 50.9788, lng: 11.031, rating: 4.7, reviewCount: 19000, wikiTitle: 'Krämerbrücke' },
  { id: 'deutsches-eck-koblenz', name: 'Deutsches Eck Koblenz', subtitle: 'Dramatic meeting point of the Rhine and Moselle rivers', category: 'scenic', city: 'Koblenz', lat: 50.3644, lng: 7.6061, rating: 4.6, reviewCount: 32000, wikiTitle: 'Deutsches Eck' },
  { id: 'voelkerschlachtdenkmal-leipzig', name: 'Völkerschlachtdenkmal Leipzig', subtitle: '91m monumental granite hall of fame & reflection pool', category: 'scenic', city: 'Leipzig', lat: 51.3124, lng: 12.4133, rating: 4.7, reviewCount: 28000, wikiTitle: 'Völkerschlachtdenkmal' },
  { id: 'hermannsdenkmal-detmold', name: 'Hermannsdenkmal', subtitle: '53m copper statue towering above the Teutoburg Forest canopy', category: 'scenic', city: 'Detmold', lat: 51.9117, lng: 8.8396, rating: 4.6, reviewCount: 16000, wikiTitle: 'Hermannsdenkmal' },
  { id: 'niederwalddenkmal-ruedesheim', name: 'Niederwalddenkmal & Seilbahn', subtitle: 'Germania monument reached by cable car soaring over Rhine vineyards', category: 'scenic', city: 'Rüdesheim am Rhein', lat: 49.981, lng: 7.8998, rating: 4.7, reviewCount: 18000, wikiTitle: 'Niederwalddenkmal' },
  { id: 'altstadt-monschau', name: 'Altstadt Monschau (Eifel)', subtitle: 'Fairytale slate-roofed half-timbered village tucked in the Rur river gorge', category: 'scenic', city: 'Monschau', lat: 50.5533, lng: 6.2421, rating: 4.7, reviewCount: 11000, wikiTitle: 'Monschau' },
  { id: 'altes-rathaus-bamberg', name: 'Altes Rathaus & UNESCO Altstadt Bamberg', subtitle: 'Frescoed town hall perched on its own island bridge in the Regnitz river', category: 'scenic', city: 'Bamberg', lat: 49.8916, lng: 10.8868, rating: 4.8, reviewCount: 24000, wikiTitle: 'Altes Rathaus (Bamberg)' },
  { id: 'steinerne-bruecke-regensburg', name: 'Steinerne Brücke & Altstadt Regensburg', subtitle: '12th-century Danube stone bridge & Germany’s best-preserved medieval city', category: 'scenic', city: 'Regensburg', lat: 49.0223, lng: 12.0972, rating: 4.7, reviewCount: 21000, wikiTitle: 'Steinerne Brücke' },
  { id: 'lindau-hafen-bodensee', name: 'Lindau Hafen & Bayerischer Löwe', subtitle: 'Island harbor guarded by lighthouse & lion with Alpine Lake Constance backdrop', category: 'lakes', city: 'Lindau (Bodensee)', lat: 47.5435, lng: 9.6838, rating: 4.7, reviewCount: 19000, wikiTitle: 'Hafeneinfahrt Lindau' },
  { id: 'meersburg-bodensee', name: 'Burg & Altstadt Meersburg', subtitle: 'Germany’s oldest inhabited castle above terraced Lake Constance vineyards', category: 'castles', city: 'Meersburg (Bodensee)', lat: 47.6939, lng: 9.2712, rating: 4.7, reviewCount: 14000, wikiTitle: 'Burg Meersburg' },
  { id: 'bernkastel-kues-mosel', name: 'Bernkastel-Kues Marktplatz', subtitle: 'Postcard Moselle wine town with crooked medieval timber houses', category: 'scenic', city: 'Bernkastel-Kues', lat: 49.9163, lng: 7.0759, rating: 4.7, reviewCount: 11000, wikiTitle: 'Bernkastel-Kues' },
  { id: 'east-side-gallery-berlin', name: 'East Side Gallery', subtitle: '1.3 km open-air mural gallery painted along the historic Berlin Wall', category: 'exhibitions', city: 'Berlin', lat: 52.505, lng: 13.4397, rating: 4.5, reviewCount: 92000, wikiTitle: 'East Side Gallery' },
  { id: 'museumsinsel-berlin', name: 'Museumsinsel Berlin (UNESCO)', subtitle: 'Five monumental classical museums on the Spree island', category: 'exhibitions', city: 'Berlin', lat: 52.5169, lng: 13.4019, rating: 4.7, reviewCount: 41000, wikiTitle: 'Museumsinsel (Berlin)' },

  // ===== FLAGSHIP ZOOS & AQUARIUMS (wildlife) =====
  { id: 'zoo-leipzig-gondwanaland', name: 'Zoo Leipzig & Gondwanaland', subtitle: 'World-acclaimed zoo with Europe’s largest tropical rainforest hall & boat ride', category: 'wildlife', city: 'Leipzig', lat: 51.3489, lng: 12.3694, rating: 4.7, reviewCount: 48000, wikiTitle: 'Zoo Leipzig' },
  { id: 'wilhelma-stuttgart', name: 'Wilhelma — Zoo & Botanical Garden', subtitle: 'Moorish 19th-century royal palace gardens combined with a renowned zoo', category: 'wildlife', city: 'Stuttgart', lat: 48.8058, lng: 9.2073, rating: 4.6, reviewCount: 36000, wikiTitle: 'Wilhelma' },
  { id: 'tierpark-hagenbeck-hamburg', name: 'Tierpark Hagenbeck', subtitle: 'Historic bar-free panoramic zoo & tropical aquarium in Hamburg', category: 'wildlife', city: 'Hamburg', lat: 53.5964, lng: 9.9378, rating: 4.5, reviewCount: 32000, wikiTitle: 'Tierpark Hagenbeck' },
  { id: 'erlebnis-zoo-hannover', name: 'Erlebnis-Zoo Hannover', subtitle: 'Seven immersive animal theme worlds with Zambezi river boat safari', category: 'wildlife', city: 'Hannover', lat: 52.3806, lng: 9.7699, rating: 4.6, reviewCount: 31000, wikiTitle: 'Erlebnis-Zoo Hannover' },
  { id: 'tiergarten-nuernberg', name: 'Tiergarten Nürnberg', subtitle: 'Forested sandstone-cliff landscape zoo with dolphin lagoon & manatees', category: 'wildlife', city: 'Nuremberg', lat: 49.4462, lng: 11.1404, rating: 4.6, reviewCount: 28000, wikiTitle: 'Tiergarten Nürnberg' },
];

// Diverse non-castle Wikidata SPARQL classes (Salt mines, breweries, wineries, distilleries,
// notable historic restaurants, thermal spas, opera houses, squares, alpine huts, monuments, bridges!)
const DIVERSE_WIKIDATA_BATCHES = [
  { name: 'salt_mines', q: 'Q211880', category: 'gorges', subtitle: 'Salt Mine (Salzbergwerk)', minLinks: 1, limit: 150 },
  { name: 'breweries', q: 'Q131734', category: 'unique_dining', subtitle: 'Historic Brewery (Brauerei)', minLinks: 1, limit: 500 },
  { name: 'wineries', q: 'Q156362', category: 'unique_dining', subtitle: 'Scenic Winery (Weingut)', minLinks: 1, limit: 350 },
  { name: 'distilleries', q: 'Q1251750', category: 'unique_dining', subtitle: 'Distillery (Brennerei)', minLinks: 1, limit: 150 },
  { name: 'notable_restaurants', q: 'Q11707', category: 'unique_dining', subtitle: 'Historic / Landmark Restaurant', minLinks: 2, limit: 250 },
  { name: 'inns_taverns', q: 'Q256020', category: 'unique_dining', subtitle: 'Historic Inn & Tavern', minLinks: 2, limit: 250 },
  { name: 'beer_gardens', q: 'Q857909', category: 'unique_dining', subtitle: 'Traditional Beer Garden', minLinks: 1, limit: 120 },
  { name: 'opera_houses', q: 'Q153562', category: 'exhibitions', subtitle: 'Opera House', minLinks: 2, limit: 150 },
  { name: 'theatres_notable', q: 'Q24354', category: 'exhibitions', subtitle: 'Historic Theatre', minLinks: 4, limit: 250 },
  { name: 'historic_squares', q: 'Q174782', category: 'scenic', subtitle: 'Historic Town Square', minLinks: 4, limit: 350 },
  { name: 'alpine_huts', q: 'Q182676', category: 'roadtrip', subtitle: 'Alpine Mountain Hut (Berghütte)', minLinks: 1, limit: 350 },
  { name: 'water_parks', q: 'Q209563', category: 'spas', subtitle: 'Thermal & Water Park', minLinks: 1, limit: 150 },
  { name: 'spas_baths_alt', q: 'Q275021', category: 'spas', subtitle: 'Historic Spa & Bathhouse', minLinks: 1, limit: 200 },
  { name: 'historic_bridges_top', q: 'Q12280', category: 'scenic', subtitle: 'Iconic Bridge', minLinks: 8, limit: 250 },
  { name: 'mountains_top', q: 'Q8502', category: 'scenic', subtitle: 'Mountain Peak', minLinks: 8, limit: 350 },
  { name: 'churches_iconic', q: 'Q16970', category: 'monasteries', subtitle: 'Historic Cathedral / Landmark Church', minLinks: 12, limit: 200 },
  { name: 'aquariums', q: 'Q45782', category: 'wildlife', subtitle: 'Public Aquarium', minLinks: 1, limit: 120 },
  { name: 'amusement_parks_extra', q: 'Q194195', category: 'roadtrip', subtitle: 'Theme & Adventure Park', minLinks: 1, limit: 250 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function inferRegion(lat, lng) {
  if (lat >= 53.0) return 'north_coast';
  if (lat >= 51.9 && lng >= 12.2) return 'berlin_brandenburg';
  if (lat < 51.9 && lat >= 50.2 && lng >= 11.8) return 'saxon_east';
  if (lat >= 51.2 && lat < 53.0 && lng >= 9.3 && lng < 12.2) return 'harz_central';
  if (lat >= 50.3 && lat < 52.3 && lng < 9.3) {
    if (lat < 50.6 && lng < 8.5) return 'rhine_moselle';
    return 'nrw_eifel';
  }
  if (lat >= 49.0 && lat < 50.4 && lng < 8.6) return 'rhine_moselle';
  if (lat < 49.0 && lng < 8.85) return 'black_forest';
  if (lat >= 48.6 && lat < 50.4 && lng >= 8.6 && lng < 11.8) return 'franconia_swabia';
  if (lat < 48.6 && lng >= 8.85) return 'bavaria_alps';
  return 'harz_central';
}

function parseWktPoint(wkt) {
  const m = /Point\(\s*([+-]?\d+(?:\.\d+)?)\s+([+-]?\d+(?:\.\d+)?)\s*\)/i.exec(wkt || '');
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < 47.25 || lat > 55.08 || lng < 5.85 || lng > 15.05) return null;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

function extractCityFromDesc(desc) {
  if (!desc) return 'Germany';
  const m = /\b(?:in|bei|nahe|auf)\s+(?:der\s+|dem\s+)?([A-ZÄÖÜ][a-zäöüßA-ZÄÖÜ\s-]+?)(?:,|\.|;|\s+im\s+|\s+in\s+|\s+am\s+|$)/.exec(
    desc
  );
  if (m && m[1] && m[1].length >= 3 && m[1].length <= 36) {
    const c = m[1].trim();
    if (!/^(Deutschland|Bayern|Baden-Württemberg|Hessen|Sachsen|NRW|Nordrhein-Westfalen|Niedersachsen|Thüringen|Brandenburg|Rheinland-Pfalz|Saarland|Schleswig-Holstein|Mecklenburg-Vorpommern|Sachsen-Anhalt|Landkreis|Gemeinde|Stadt)$/i.test(c)) {
      return c;
    }
  }
  return 'Germany';
}

function extractCommonsFileTitle(url) {
  if (!url) return null;
  const m = url.match(/Special:FilePath\/([^?]+)/i);
  if (m) {
    try {
      return `File:${decodeURIComponent(m[1]).replaceAll('_', ' ')}`;
    } catch {
      return `File:${m[1].replaceAll('_', ' ')}`;
    }
  }
  return null;
}

function stripUtm(u) {
  const i = (u || '').indexOf('?utm_source=');
  return i > 0 ? u.slice(0, i) : u || '';
}

function toThumb500(u) {
  const c = stripUtm(u);
  return c.includes('/thumb/') && /\/\d+px-/.test(c) ? c.replace(/\/\d+px-/, '/500px-') : c;
}

async function fetchJsonPolite(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const out = execFileSync(
        'curl',
        ['-sS', '-f', '-L', '--max-time', '35', '-A', UA, url],
        { encoding: 'utf8', maxBuffer: 35 * 1024 * 1024 }
      );
      return JSON.parse(out);
    } catch (err) {
      const msg = String(err.message || '');
      if (msg.includes('429') || msg.includes('503') || msg.includes('502')) {
        await sleep(2500 * attempt);
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed after retries: ' + url.slice(0, 120));
}

function querySparql(batch) {
  const sparql = `
SELECT ?item ?itemLabel ?itemDescription ?coord ?image ?sitelinks ?deArticle WHERE {
  ?item wdt:P31 wd:${batch.q} ;
        wdt:P17 wd:Q183 ;
        wdt:P625 ?coord ;
        wdt:P18 ?image ;
        wikibase:sitelinks ?sitelinks .
  FILTER(?sitelinks >= ${batch.minLinks})
  OPTIONAL {
    ?deUrl schema:about ?item ;
           schema:isPartOf <https://de.wikipedia.org/> ;
           schema:name ?deArticle .
  }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "de,en". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${batch.limit}
  `.trim();

  const out = execFileSync(
    'curl',
    [
      '-sS',
      '-f',
      '-L',
      '--max-time',
      '40',
      '-A',
      UA,
      '-H',
      'Accept: application/sparql-results+json',
      '--data-urlencode',
      `query=${sparql}`,
      'https://query.wikidata.org/sparql',
    ],
    { encoding: 'utf8', maxBuffer: 40 * 1024 * 1024 }
  );
  return JSON.parse(out).results?.bindings || [];
}

function scoreImage(title, info) {
  const mime = (info.mime || '').toLowerCase();
  if (!/^image\/(jpeg|jpg|webp|png)$/.test(mime)) return null;
  const rawHd = info.thumburl || info.url;
  if (!rawHd) return null;
  const hdUrl = stripUtm(rawHd);
  const desc = String(info.extmetadata?.ImageDescription?.value || '').replace(/<[^>]+>/g, ' ');
  if (BAD_PHOTO_RE.test(title) || VINTAGE_YEAR_RE.test(title) || BAD_PHOTO_RE.test(desc)) return null;

  const w = info.width || 0;
  const h = info.height || 0;
  if (w < 800 || h < 450) return null;
  const aspect = w / h;
  if (aspect < 1.04 || aspect > 2.6) return null;

  const assess = String(info.extmetadata?.Assessments?.value || '').toLowerCase();
  let score = 0;
  if (assess.includes('featured')) score += 130;
  else if (assess.includes('quality')) score += 85;
  else if (assess.includes('valued')) score += 40;
  if (w >= 2400) score += 26;
  else if (w >= 1600) score += 18;
  else score += 10;
  if (aspect >= 1.28 && aspect <= 1.92) score += 32;
  else score += 12;
  if (GOOD_PHOTO_RE.test(`${title} ${desc}`)) score += 22;
  if (/201[6-9]|202[0-6]/.test(title)) score += 10;

  return { hdUrl, thumbUrl: toThumb500(hdUrl), score };
}

async function batchCommonsInfo(files, cacheMap, width = 1920, label = 'Commons') {
  const toQuery = [];
  const seen = new Set();
  for (const f of files) {
    if (!f) continue;
    const key = f.replaceAll('_', ' ');
    if (cacheMap.has(key) || seen.has(key)) continue;
    seen.add(key);
    toQuery.push(key);
  }
  if (toQuery.length === 0) return;

  console.log(`[${label}] Auditing ${toQuery.length} photos on Wikimedia Commons (50/req, ${width}px)...`);
  const totalBatches = Math.ceil(toQuery.length / 50);

  for (let i = 0; i < toQuery.length; i += 50) {
    const chunk = toQuery.slice(i, i + 50);
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiextmetadatafilter=Assessments|ImageDescription&iiurlwidth=${width}`;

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
        const sc = scoreImage(p.title, info);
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
    await sleep(280);
  }
}

async function batchWikiPageviews(titles) {
  const unique = Array.from(new Set(titles.filter(Boolean)));
  const views = new Map();
  const norm = new Map();
  const redir = new Map();
  if (unique.length === 0) return { views, resolve: (t) => t };

  console.log(`[Views] Fetching real German Wikipedia annual readership for ${unique.length} new articles...`);
  for (let i = 0; i < unique.length; i += 50) {
    const chunk = unique.slice(i, i + 50);
    let cont = '';
    let safety = 0;
    do {
      const url =
        `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
        `&titles=${encodeURIComponent(chunk.join('|'))}` +
        `&prop=pageviews&pvipdays=14` +
        (cont ? `&pvipcontinue=${encodeURIComponent(cont)}` : '');
      try {
        const data = await fetchJsonPolite(url);
        for (const n of data.query?.normalized || []) norm.set(n.from, n.to);
        for (const r of data.query?.redirects || []) redir.set(r.from, r.to);
        for (const p of Object.values(data.query?.pages || {})) {
          if (!p.title || !p.pageviews) continue;
          const nums = Object.values(p.pageviews).filter((v) => typeof v === 'number');
          if (nums.length === 0) continue;
          const sum = nums.reduce((a, b) => a + b, 0);
          views.set(p.title, Math.round(sum * (365 / nums.length)));
        }
        cont = data.continue?.pvipcontinue || '';
      } catch {
        cont = '';
      }
      safety++;
      await sleep(160);
    } while (cont && safety < 10);
  }
  const resolve = (raw) => {
    let t = norm.get(raw) || raw;
    return redir.get(t) || t;
  };
  return { views, resolve };
}

async function main() {
  const pre = await fetchJsonPolite(
    'https://commons.wikimedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('Network unavailable');

  const existing = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  console.log(`Loaded ${existing.length} existing Germany spots.`);

  const commonsCache = new Map();

  // =========================================================================
  // PHASE 1: Curate multi-angle 1920px HD galleries for all 60 new flagship highlights!
  // =========================================================================
  const curatedWikiTitles = Array.from(new Set(CURATED_DIVERSE_HIGHLIGHTS.map((h) => h.wikiTitle)));
  const pageFiles = new Map();
  const normW = new Map();
  const redirW = new Map();
  const curatedCandidateFiles = [];

  console.log(`\nPhase 1: Fetching German Wikipedia galleries for ${curatedWikiTitles.length} flagship diverse destinations...`);
  for (let i = 0; i < curatedWikiTitles.length; i += 15) {
    const chunk = curatedWikiTitles.slice(i, i + 15);
    const url =
      `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
      `&titles=${encodeURIComponent(chunk.join('|'))}` +
      `&prop=pageimages|images&piprop=name&imlimit=max`;
    try {
      const data = await fetchJsonPolite(url);
      for (const n of data.query?.normalized || []) normW.set(n.from, n.to);
      for (const r of data.query?.redirects || []) redirW.set(r.from, r.to);
      for (const p of Object.values(data.query?.pages || {})) {
        if (!p.title || p.missing !== undefined) continue;
        const list = [];
        if (p.pageimage) list.push(`File:${p.pageimage.replaceAll('_', ' ')}`);
        for (const img of p.images || []) {
          if (!img.title || !/\.(jpe?g|png|webp)$/i.test(img.title)) continue;
          if (BAD_PHOTO_RE.test(img.title) || VINTAGE_YEAR_RE.test(img.title)) continue;
          const f = img.title.replace(/^Datei:/i, 'File:').replaceAll('_', ' ');
          if (!list.includes(f)) list.push(f);
        }
        const trimmed = list.slice(0, 12);
        pageFiles.set(p.title, trimmed);
        trimmed.forEach((f) => curatedCandidateFiles.push(f));
      }
    } catch (err) {
      console.warn('  [Phase 1 warn]', err.message?.slice(0, 80));
    }
    await sleep(300);
  }
  const resolveW = (t) => redirW.get(normW.get(t) || t) || normW.get(t) || t;
  await batchCommonsInfo(curatedCandidateFiles, commonsCache, 1920, 'Phase 1 Flagship 1920px HD');

  const existingById = new Map(existing.map((s) => [s.id, s]));
  const normName = (str) => str.toLowerCase().replace(/[^a-zäöüß0-9]+/g, ' ').trim();
  const addedCurated = [];

  for (const h of CURATED_DIVERSE_HIGHLIGHTS) {
    if (existingById.has(h.id)) continue;
    const files = pageFiles.get(resolveW(h.wikiTitle)) || [];
    const cands = [];
    files.forEach((f, idx) => {
      const sc = commonsCache.get(f);
      if (sc) cands.push({ ...sc, score: sc.score + (idx === 0 ? 22 : 0) });
    });
    cands.sort((a, b) => b.score - a.score);
    const uniq = [];
    const seenU = new Set();
    for (const c of cands) {
      if (seenU.has(c.hdUrl)) continue;
      seenU.add(c.hdUrl);
      uniq.push(c);
      if (uniq.length >= 5) break;
    }
    if (uniq.length === 0) {
      console.warn(`  [skip no HD photo] ${h.id}`);
      continue;
    }

    // Remove any unrated Wikidata duplicate sitting right at the same landmark
    const hn = normName(h.name);
    for (let i = existing.length - 1; i >= 0; i--) {
      const ex = existing[i];
      if (ex.rating > 0) continue;
      if (Math.abs(ex.lat - h.lat) > 0.008 || Math.abs(ex.lng - h.lng) > 0.012) continue;
      const en = normName(ex.name);
      if (hn.includes(en) || en.includes(hn) || (en.length >= 6 && hn.includes(en.slice(0, 7)))) {
        existing.splice(i, 1);
      }
    }

    const spotObj = {
      id: h.id,
      name: h.name,
      subtitle: h.subtitle,
      category: h.category,
      region: inferRegion(h.lat, h.lng),
      state: 'Germany',
      city: h.city,
      lat: h.lat,
      lng: h.lng,
      rating: h.rating,
      reviewCount: h.reviewCount,
      source: 'curated',
      weather: 'both',
      durationHours: 2.5,
      priceTier: 'low',
      bestSeason: 'Year-round',
      bestTime: 'Daytime',
      vibes: [h.category],
      description: h.subtitle,
      dateTip: '',
      googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${h.name} ${h.city} Germany`)}`,
      photoUrl: uniq[0].hdUrl,
      thumbUrl: uniq[0].thumbUrl,
      photoUrls: uniq.map((u) => u.hdUrl),
      wikipediaTag: `de:${h.wikiTitle}`,
      reviews: [],
    };
    addedCurated.push(spotObj);
    existingById.set(h.id, spotObj);
    console.log(`  + [${h.category.padEnd(13)}] ${h.name.padEnd(40)} (${uniq.length} HD imgs)`);
  }
  console.log(`Phase 1 complete: +${addedCurated.length} flagship diverse destinations added!\n`);

  // =========================================================================
  // PHASE 2: Scrape 18 diverse non-castle Wikidata classes!
  // =========================================================================
  const seenIds = new Set([...existing.map((s) => s.id), ...addedCurated.map((s) => s.id)]);
  const seenCoordKeys = new Set(
    [...existing, ...addedCurated].map((s) => `${s.name.toLowerCase().slice(0, 10)}@${s.lat.toFixed(2)},${s.lng.toFixed(2)}`)
  );

  const newWdCandidates = [];
  console.log(`Phase 2: Querying ${DIVERSE_WIKIDATA_BATCHES.length} diverse non-castle Wikidata classes...`);
  for (let bIdx = 0; bIdx < DIVERSE_WIKIDATA_BATCHES.length; bIdx++) {
    const batch = DIVERSE_WIKIDATA_BATCHES[bIdx];
    try {
      const rows = querySparql(batch);
      let addedHere = 0;
      for (const r of rows) {
        const qid = (r.item?.value || '').split('/').pop();
        if (!qid) continue;
        const id = `wd-${qid}`;
        if (seenIds.has(id)) continue;

        const name = (r.itemLabel?.value || '').trim();
        const desc = (r.itemDescription?.value || '').trim();
        if (!name || name.length < 3 || /^Q\d+$/.test(name) || NOISE_RE.test(`${name} ${desc}`)) continue;

        const pt = parseWktPoint(r.coord?.value);
        if (!pt) continue;

        const cKey = `${name.toLowerCase().slice(0, 10)}@${pt.lat.toFixed(2)},${pt.lng.toFixed(2)}`;
        if (seenCoordKeys.has(cKey)) continue;

        const fileTitle = extractCommonsFileTitle(r.image?.value);
        if (!fileTitle || BAD_PHOTO_RE.test(fileTitle) || VINTAGE_YEAR_RE.test(fileTitle)) continue;

        const sitelinks = Number(r.sitelinks?.value || 0);
        const city = extractCityFromDesc(desc);

        seenIds.add(id);
        seenCoordKeys.add(cKey);
        newWdCandidates.push({
          fileTitle,
          spot: {
            id,
            name,
            subtitle: desc && desc.length <= 72 ? desc : batch.subtitle,
            category: batch.category,
            region: inferRegion(pt.lat, pt.lng),
            state: 'Germany',
            city,
            lat: pt.lat,
            lng: pt.lng,
            rating: 0,
            reviewCount: 0,
            wikiSitelinks: sitelinks,
            wikiViews: 0,
            source: 'wikidata',
            weather: 'both',
            durationHours: 2,
            priceTier: 'low',
            bestSeason: 'Year-round',
            bestTime: 'Daytime',
            vibes: [],
            description: desc || batch.subtitle,
            dateTip: '',
            googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${name} ${city !== 'Germany' ? city : ''} Germany`.trim()
            )}`,
            wikipediaTag: r.deArticle?.value ? `de:${r.deArticle.value}` : undefined,
            reviews: [],
          },
        });
        addedHere++;
      }
      console.log(`  [${String(bIdx + 1).padStart(2)}/${DIVERSE_WIKIDATA_BATCHES.length}] ${batch.name.padEnd(22)} rows=${String(rows.length).padStart(4)} -> +${addedHere} new`);
    } catch (err) {
      console.warn(`  [warn] ${batch.name}:`, err.message?.slice(0, 80));
    }
    await sleep(550);
  }
  console.log(`\nPhase 2 found ${newWdCandidates.length} new diverse candidates!`);

  // =========================================================================
  // PHASE 3: Audit photos on Commons (1280px/500px) & fetch real German Wikipedia readership!
  // =========================================================================
  await batchCommonsInfo(
    newWdCandidates.map((c) => c.fileTitle),
    commonsCache,
    1280,
    'Phase 3 New Diverse Photos'
  );

  const verifiedNewWd = [];
  for (const c of newWdCandidates) {
    const sc = commonsCache.get(c.fileTitle);
    if (!sc) continue;
    c.spot.photoUrl = sc.hdUrl;
    c.spot.thumbUrl = sc.thumbUrl;
    c.spot.photoUrls = [sc.hdUrl];
    verifiedNewWd.push(c.spot);
  }
  console.log(`Phase 3: ${verifiedNewWd.length}/${newWdCandidates.length} new diverse spots passed strict HD landscape audit!`);

  const { views, resolve } = await batchWikiPageviews(
    verifiedNewWd.map((s) => (s.wikipediaTag ? s.wikipediaTag.replace(/^de:/i, '') : '')).filter(Boolean)
  );
  for (const s of verifiedNewWd) {
    if (!s.wikipediaTag) continue;
    const v = views.get(resolve(s.wikipediaTag.replace(/^de:/i, '')));
    if (v && v > 0) s.wikiViews = v;
  }

  // =========================================================================
  // PHASE 4: Combine ALL places & select the TRUE TOP 10,000 IN TOTAL!
  //   - Always keep 100% of star-rated highlights (~255) & 3D archery parks (33)
  //   - Rank remaining ~11,500+ spots by real appeal:
  //       annual Wikipedia readership + sitelinks + gentle diversity multiplier for
  //       under-represented high-appeal categories (Food & Craft, Spas, Wildlife,
  //       Gorges/Salt Mines, Roadtrips, Gardens) so obscure tiny ruins drop out cleanly!
  // =========================================================================
  const allCombined = [...addedCurated, ...existing, ...verifiedNewWd];

  const mustKeep = [];
  const pool = [];
  for (const s of allCombined) {
    if (s.rating > 0 || s.category === 'archery') mustKeep.push(s);
    else pool.push(s);
  }

  const CAT_DIVERSITY_WEIGHT = {
    unique_dining: 2.2, // Distilleries, historic breweries, wineries, landmark dining
    spas: 2.4, // Thermal spas & bathhouses
    gorges: 1.8, // Salt mines, gorges, caves, waterfalls
    wildlife: 1.8, // Zoos, wildlife parks, aquariums
    roadtrip: 1.6, // Theme parks, steam trains, alpine huts, cable cars
    gardens: 1.35, // Botanical & palace gardens
    lakes: 1.25, // Lakes, islands, lighthouses
    scenic: 1.2, // Viewpoints, squares, monuments, bridges
    exhibitions: 1.15, // Museums, opera houses, industrial heritage
    monasteries: 1.0,
    castles: 0.85, // Keep Germany's best castles, let tiny obscure ruins make room!
    ruins: 0.72,
  };

  const appealScore = (s) => {
    const base = (s.wikiViews || 0) + (s.wikiSitelinks || 0) * 650 + ((s.photoUrls?.length || 1) >= 2 ? 1200 : 0);
    const w = CAT_DIVERSITY_WEIGHT[s.category] || 1.0;
    return base * w;
  };

  pool.sort((a, b) => appealScore(b) - appealScore(a));
  const remainingSlots = Math.max(0, EXACT_TOTAL - mustKeep.length);
  const top10k = [...mustKeep, ...pool.slice(0, remainingSlots)];

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(top10k));

  const byCat = {};
  const ratedByCat = {};
  for (const s of top10k) {
    byCat[s.category] = (byCat[s.category] || 0) + 1;
    if (s.rating > 0) ratedByCat[s.category] = (ratedByCat[s.category] || 0) + 1;
  }

  console.log('\n================ DIVERSE TOP 10,000 GERMANY ATLAS COMPLETE ================');
  console.log(`Total spots (exact)      : ${top10k.length}`);
  console.log(`Star-rated highlights    : ${top10k.filter((s) => s.rating > 0).length}`);
  console.log(`Trimmed lower-appeal pool: ${Math.max(0, pool.length - remainingSlots)}`);
  console.log(`Missing photoUrl         : ${top10k.filter((s) => !s.photoUrl).length}`);
  console.log('By category:', JSON.stringify(byCat, null, 2));
  console.log('Rated highlights by cat:', JSON.stringify(ratedByCat, null, 2));
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
