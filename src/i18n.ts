import type { CategoryId } from './types';

export type Lang = 'de' | 'en';

export const LS_LANG = 'fernweh_lang_v1';

export function readInitialLang(): Lang {
  try {
    const raw = localStorage.getItem(LS_LANG);
    if (raw === 'en' || raw === 'de') return raw;
  } catch {
    // ignore
  }
  return 'de';
}

export function formatNumber(n: number, lang: Lang): string {
  return n.toLocaleString(lang === 'de' ? 'de-DE' : 'en-US');
}

export function formatCityDisplay(city: string, lang: Lang): string {
  if (lang === 'de' && city === 'Germany') return 'Deutschland';
  if (lang === 'en' && city === 'Deutschland') return 'Germany';
  return city;
}

export const CATEGORY_TAB_LABELS: Record<Lang, Record<CategoryId | 'all', string>> = {
  de: {
    all: 'Alle',
    castles: 'Burgen & Schlösser',
    lakes: 'Seen & Küste',
    old_towns: 'Altstädte',
    scenic: 'Berge & Aussicht',
    gorges: 'Klammen & Wasserfälle',
    caves_mines: 'Höhlen & Bergwerke',
    wineries: 'Wein & Brennereien',
    unique_dining: 'Besondere Lokale',
    theme_parks: 'Freizeit & Action',
    tech_science: 'Technik & Erlebnis',
    exhibitions: 'Museen & Kultur',
    spas: 'Thermen & Spa',
    roadtrip: 'Roadtrips & Brücken',
    archery: 'Bogenschießen',
    wildlife: 'Wildparks & Zoos',
    gardens: 'Gärten & Parks',
    monasteries: 'Klöster',
    ruins: 'Burgruinen',
  },
  en: {
    all: 'All',
    castles: 'Castles',
    lakes: 'Lakes & Coast',
    old_towns: 'Old Towns',
    scenic: 'Peaks & Views',
    gorges: 'Gorges & Falls',
    caves_mines: 'Caves & Mines',
    wineries: 'Wineries & Craft',
    unique_dining: 'Unique Dining',
    theme_parks: 'Parks & Action',
    tech_science: 'Tech & Science',
    exhibitions: 'Museums & Art',
    spas: 'Spas & Therme',
    roadtrip: 'Scenic Drives',
    archery: 'Bogenschießen',
    wildlife: 'Wildlife & Zoos',
    gardens: 'Gardens & Parks',
    monasteries: 'Monasteries',
    ruins: 'Castle Ruins',
  },
};

export interface Translations {
  docTitle: string;
  start: {
    openMap: string;
    headline: string;
    steps: readonly [
      { title: string; chip: string },
      { title: string; chip: string },
      { title: string; chip: string },
    ];
    exploreMap: string;
    liveRatingsBadge: string;
    demoRegion: string;
    saved: string;
    save: string;
  };
  workspace: {
    list: string;
    map: string;
    backToStart: string;
    bilderbuch: string;
    savedAria: (count: number) => string;
    searchPlaceholder: string;
    clearSearch: string;
    placesCount: (count: string) => string;
    consensus: string;
    stars: string;
    rankingInfoAria: string;
    rankingTitle: string;
    rankingConsensusTitle: string;
    rankingConsensusBody: string;
    rankingStarsTitle: string;
    rankingStarsBody: string;
    rankingLiveBody: string;
    noMatches: string;
    reset: string;
    save: string;
    unsave: string;
    retry: string;
    searchError: string;
    changeKey: string;
    connectKeyTitle: string;
    connectKeyDesc: string;
    connectKeySteps: readonly string[];
    getDemoKey: string;
    demoKeyDisclaimer: string;
    keyPlaceholder: string;
    connect: string;
  };
  map: {
    radius: string;
    draw: string;
    drawingActive: string;
    mapView: string;
    satelliteView: string;
    drawPrompt: string;
    cancel: string;
    myGps: string;
    radiusAria: string;
    redraw: string;
    placesCount: (count: string) => string;
    bilderbuchCount: (count: string) => string;
    clearArea: string;
    popupSaved: string;
    popupSave: string;
    popupPhotos: string;
    searchThisArea: string;
    searchingLive: string;
    apiKeyError: string;
  };
  bilderbuch: {
    map: string;
    radiusLabel: (km: number) => string;
    drawnArea: string;
    germany: string;
    consensus: string;
    starsOnly: string;
    savedCount: (count: number) => string;
    previous: string;
    nextPlace: string;
    photoCounter: (idx: number, total: number) => string;
    prevPhotoAria: string;
    nextPhotoAria: string;
    saveStamp: string;
    skipStamp: string;
    photoCredit: (name: string) => string;
    undo: string;
    undoTitle: string;
    skip: string;
    save: string;
    saved: string;
    next: string;
    keyboardHint: string;
  };
  savedDrawer: {
    title: string;
    clearAll: string;
    close: string;
    emptyTitle: string;
    emptyBody: string;
    openInMaps: string;
    remove: string;
    stops: (count: number) => string;
    openSingleMaps: string;
    openRouteMaps: string;
  };
}

export const TRANSLATIONS: Record<Lang, Translations> = {
  de: {
    docTitle: 'fernweh — Deutschlands beste Orte',
    start: {
      openMap: 'Karte öffnen',
      headline: 'Deutschlands beste Orte.',
      steps: [
        { title: 'Ganz Deutschland auf einer Karte', chip: 'Deutschlandkarte' },
        { title: 'Radius setzen oder Gebiet zeichnen', chip: 'Radius & Gebiet' },
        { title: 'Im Bilderbuch entdecken & merken', chip: 'Bilderbuch' },
      ],
      exploreMap: 'Karte entdecken',
      liveRatingsBadge: 'Live Google-Bewertungen in ganz Deutschland',
      demoRegion: 'Bayerische Alpen',
      saved: 'Gemerkt',
      save: 'Merken',
    },
    workspace: {
      list: 'Liste',
      map: 'Karte',
      backToStart: 'Zur Startseite',
      bilderbuch: 'Bilderbuch',
      savedAria: (count) => `Gemerkte Orte (${count})`,
      searchPlaceholder: 'Burgen, Seen, Salzbergwerke, Thermen, Orte…',
      clearSearch: 'Suche löschen',
      placesCount: (count) => `${count} Orte`,
      consensus: 'Konsens',
      stars: 'Sterne',
      rankingInfoAria: 'Wie das Ranking funktioniert',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Konsens:',
      rankingConsensusBody:
        'Bayesianische Sterne × log(Bewertungen) — hohe Google-Sterne mit breiter Zustimmung führen.',
      rankingStarsTitle: 'Sterne:',
      rankingStarsBody: 'Reine Google-Sterne-Sortierung (ab 4,9★) für ruhigere Geheimtipps.',
      rankingLiveBody:
        'Alle Orte werden live über die Google Places API (New) geladen — jeder angezeigte Ort hat eine echte Google ★-Bewertung.',
      noMatches: 'Keine bewerteten Orte in diesem Bereich gefunden',
      reset: 'Zurücksetzen',
      save: 'Merken',
      unsave: 'Entfernen',
      retry: 'Erneut versuchen',
      searchError: 'Orte konnten gerade nicht geladen werden.',
      changeKey: 'API-Key',
      connectKeyTitle: 'Google Maps API-Schlüssel verbinden',
      connectKeyDesc:
        'Für echte Live-Google-★-Bewertungen und Fotos aller Orte in Deutschland benötigt die Karte deinen Google Maps API-Schlüssel (oder einen kostenlosen Maps Demo Key).',
      connectKeySteps: [
        'Kostenlosen Maps Demo Key öffnen (keine Kreditkarte nötig)',
        'Mit Google-Konto anmelden & Bedingungen bestätigen',
        'Schlüssel kopieren und hier einfügen (nur für diese Sitzung gespeichert)',
      ],
      getDemoKey: 'Kostenlosen Maps Demo Key holen',
      demoKeyDisclaimer:
        'Der Maps Demo Key hat ein tägliches Limit und ist für Prototyping gedacht. Für den Produktivbetrieb nutze einen eingeschränkten Google Cloud API-Schlüssel mit aktivierter Maps JavaScript API & Places API (New).',
      keyPlaceholder: 'AIza… Google Maps API-Schlüssel einfügen',
      connect: 'Verbinden',
    },
    map: {
      radius: 'Radius',
      draw: 'Zeichnen',
      drawingActive: 'Zeichnen…',
      mapView: 'Karte',
      satelliteView: 'Satellit',
      drawPrompt: 'Auf der Karte ziehen, um ein Gebiet zu zeichnen',
      cancel: 'Abbrechen',
      myGps: 'Mein Standort',
      radiusAria: 'Radius in km',
      redraw: 'Neu zeichnen',
      placesCount: (count) => `${count} Orte`,
      bilderbuchCount: (count) => `Bilderbuch (${count})`,
      clearArea: 'Gebiet entfernen',
      popupSaved: 'Gemerkt',
      popupSave: 'Merken',
      popupPhotos: 'Fotos',
      searchThisArea: 'Diesen Bereich suchen',
      searchingLive: 'Lade Google-Bewertungen…',
      apiKeyError: 'Google Maps API-Schlüssel ungültig oder Places API (New) nicht aktiviert.',
    },
    bilderbuch: {
      map: 'Karte',
      radiusLabel: (km) => `${km} km Radius`,
      drawnArea: 'Gezeichnetes Gebiet',
      germany: 'Deutschland',
      consensus: 'Konsens',
      starsOnly: 'Nur Sterne',
      savedCount: (count) => `Gemerkt (${count})`,
      previous: 'Vorheriger Ort',
      nextPlace: 'Nächster Ort',
      photoCounter: (idx, total) => `Foto ${idx} / ${total}`,
      prevPhotoAria: 'Vorheriges Foto dieses Ortes',
      nextPhotoAria: 'Nächstes Foto dieses Ortes',
      saveStamp: 'Gemerkt',
      skipStamp: 'Weiter',
      photoCredit: (name) => `Foto: ${name}`,
      undo: 'Rückgängig',
      undoTitle: 'Rückgängig (Z)',
      skip: 'Weiter',
      save: 'Merken',
      saved: 'Gemerkt',
      next: 'Nächster',
      keyboardHint: '← → Ort wechseln · Leertaste Foto wechseln',
    },
    savedDrawer: {
      title: 'Gemerkt',
      clearAll: 'Alle entfernen',
      close: 'Schließen',
      emptyTitle: 'Noch keine Orte gemerkt',
      emptyBody:
        'Tippe auf das Herz bei einem Foto oder wische im Bilderbuch nach rechts, um Stopps für deine Route zu sammeln.',
      openInMaps: 'In Google Maps öffnen',
      remove: 'Entfernen',
      stops: (count) => `${count} Stopps`,
      openSingleMaps: 'In Google Maps öffnen',
      openRouteMaps: 'Route in Google Maps öffnen',
    },
  },
  en: {
    docTitle: "fernweh — Germany's Best Places",
    start: {
      openMap: 'Open map',
      headline: "Germany's best places.",
      steps: [
        { title: 'All of Germany on one map', chip: 'Full map' },
        { title: 'Set a radius or draw an area', chip: 'Radius & draw' },
        { title: 'Explore in Bilderbuch & save', chip: 'Bilderbuch' },
      ],
      exploreMap: 'Explore map',
      liveRatingsBadge: 'Live Google ratings across Germany',
      demoRegion: 'Bavarian Alps',
      saved: 'Saved',
      save: 'Save',
    },
    workspace: {
      list: 'List',
      map: 'Map',
      backToStart: 'Back to start',
      bilderbuch: 'Bilderbuch',
      savedAria: (count) => `Saved places (${count})`,
      searchPlaceholder: 'Search castles, lakes, salt mines, spas, cities…',
      clearSearch: 'Clear search',
      placesCount: (count) => `${count} places`,
      consensus: 'Consensus',
      stars: 'Stars',
      rankingInfoAria: 'How ranking works',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Consensus:',
      rankingConsensusBody:
        'Bayesian star score × log(reviews) — rewards high Google stars backed by broad agreement.',
      rankingStarsTitle: 'Stars:',
      rankingStarsBody: 'Pure Google star order (4.9★ down) for quieter gems.',
      rankingLiveBody:
        'All places load live from Google Places API (New) — every displayed place has a verified Google ★ rating.',
      noMatches: 'No rated places found in this area',
      reset: 'Reset',
      save: 'Save',
      unsave: 'Unsave',
      retry: 'Retry',
      searchError: 'Could not load places right now.',
      changeKey: 'API key',
      connectKeyTitle: 'Connect Google Maps API key',
      connectKeyDesc:
        'To load live Google ★ ratings and photos for every place across Germany, connect your Google Maps API key (or a free Maps Demo Key).',
      connectKeySteps: [
        'Open the free Maps Demo Key portal (no billing card required)',
        'Sign in with a Google account & accept the Demo Project Terms',
        'Copy the key and paste it below (stored only for this browser session)',
      ],
      getDemoKey: 'Get free Maps Demo Key',
      demoKeyDisclaimer:
        'The Maps Demo Key has a daily reset limit and is for prototyping only. For production, use a restricted Google Cloud API key with Maps JavaScript API & Places API (New) enabled.',
      keyPlaceholder: 'Paste AIza… Google Maps API key',
      connect: 'Connect',
    },
    map: {
      radius: 'Radius',
      draw: 'Draw',
      drawingActive: 'Drawing…',
      mapView: 'Map',
      satelliteView: 'Satellite',
      drawPrompt: 'Drag on the map to draw an area',
      cancel: 'Cancel',
      myGps: 'My GPS',
      radiusAria: 'Radius in km',
      redraw: 'Redraw',
      placesCount: (count) => `${count} places`,
      bilderbuchCount: (count) => `Bilderbuch (${count})`,
      clearArea: 'Clear area',
      popupSaved: 'Saved',
      popupSave: 'Save',
      popupPhotos: 'Photos',
      searchThisArea: 'Search this area',
      searchingLive: 'Loading Google ratings…',
      apiKeyError: 'Invalid Google Maps API key or Places API (New) not enabled.',
    },
    bilderbuch: {
      map: 'Map',
      radiusLabel: (km) => `${km} km radius`,
      drawnArea: 'Drawn area',
      germany: 'Germany',
      consensus: 'Consensus',
      starsOnly: 'Stars only',
      savedCount: (count) => `Saved (${count})`,
      previous: 'Previous',
      nextPlace: 'Next place',
      photoCounter: (idx, total) => `Photo ${idx} / ${total}`,
      prevPhotoAria: 'Previous photo of this place',
      nextPhotoAria: 'Next photo of this place',
      saveStamp: 'Save',
      skipStamp: 'Skip',
      photoCredit: (name) => `Photo: ${name}`,
      undo: 'Undo',
      undoTitle: 'Undo (Z)',
      skip: 'Skip',
      save: 'Save',
      saved: 'Saved',
      next: 'Next',
      keyboardHint: '← → switch place · Space switch photo',
    },
    savedDrawer: {
      title: 'Saved',
      clearAll: 'Clear all saved',
      close: 'Close saved',
      emptyTitle: 'No saved places yet',
      emptyBody:
        'Tap the heart on any photo or swipe right in Bilderbuch to collect stops for your roadtrip route.',
      openInMaps: 'Open in Google Maps',
      remove: 'Remove',
      stops: (count) => `${count} stops`,
      openSingleMaps: 'Open in Google Maps',
      openRouteMaps: 'Open Route in Google Maps',
    },
  },
};
