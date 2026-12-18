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
    scenic: 'Aussichtspunkte',
    gorges: 'Klammen & Bergwerke',
    unique_dining: 'Genuss & Handwerk',
    roadtrip: 'Roadtrips',
    exhibitions: 'Ausstellungen',
    spas: 'Thermen',
    archery: 'Bogenschießen',
    wildlife: 'Wildparks',
    gardens: 'Gärten',
    monasteries: 'Klöster',
    ruins: 'Ruinen',
  },
  en: {
    all: 'All',
    castles: 'Castles',
    lakes: 'Lakes & Coast',
    scenic: 'Viewpoints',
    gorges: 'Gorges & Mines',
    unique_dining: 'Food & Craft',
    roadtrip: 'Roadtrips',
    exhibitions: 'Exhibitions',
    spas: 'Spas & Therme',
    archery: 'Bogenschießen',
    wildlife: 'Wildlife',
    gardens: 'Gardens',
    monasteries: 'Monasteries',
    ruins: 'Ruins',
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
    bilderbuch: string;
    photographedPlaces: (count: string) => string;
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
    rated: string;
    rankingInfoAria: string;
    rankingTitle: string;
    rankingConsensusTitle: string;
    rankingConsensusBody: string;
    rankingStarsTitle: string;
    rankingStarsBody: string;
    rankingReadersTitle: string;
    rankingReadersBody: string;
    noMatches: string;
    reset: string;
    annualReadersTooltip: (count: string) => string;
    langsSuffix: (count: number) => string;
    save: string;
    unsave: string;
    showMore: (visible: string, total: string) => string;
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
    readersLabel: (formatted: string) => string;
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
    docTitle: 'fernweh — Deutschlands 10.000 beste Orte',
    start: {
      openMap: 'Karte öffnen',
      headline: 'Deutschlands 10.000 beste Orte.',
      steps: [
        { title: 'Ganz Deutschland auf einer Karte', chip: 'Deutschlandkarte' },
        { title: 'Radius setzen oder Gebiet zeichnen', chip: 'Radius & Gebiet' },
        { title: 'Im Bilderbuch entdecken & merken', chip: 'Bilderbuch' },
      ],
      exploreMap: 'Karte entdecken',
      bilderbuch: 'Bilderbuch',
      photographedPlaces: (count) => `${count} fotografierte Orte`,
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
      rated: 'Bewertet',
      rankingInfoAria: 'Wie das Ranking funktioniert',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Konsens:',
      rankingConsensusBody:
        'Bayesianische Sterne × log(Bewertungen) — hohe Sterne mit breiter Zustimmung führen.',
      rankingStarsTitle: 'Sterne:',
      rankingStarsBody: 'Reine Sterne-Sortierung (ab 4,9★) für ruhigere Geheimtipps.',
      rankingReadersTitle: '↗ /J.:',
      rankingReadersBody:
        'Echte jährliche Wikipedia-Aufrufe über alle 10.000 Orte in Deutschland.',
      noMatches: 'Keine Orte für diesen Filter',
      reset: 'Zurücksetzen',
      annualReadersTooltip: (count) => `${count} jährliche Wikipedia-Aufrufe`,
      langsSuffix: (count) => `${count} Spr.`,
      save: 'Merken',
      unsave: 'Entfernen',
      showMore: (visible, total) => `Mehr anzeigen (${visible} von ${total})`,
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
      popupSaved: '♥ Gemerkt',
      popupSave: '♡ Merken',
      popupPhotos: 'Fotos',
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
      readersLabel: (formatted) => `${formatted} Aufrufe`,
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
    docTitle: "fernweh — Germany's 10,000 Best Places",
    start: {
      openMap: 'Open map',
      headline: "Germany's 10,000 best places.",
      steps: [
        { title: 'All of Germany on one map', chip: 'Full map' },
        { title: 'Set a radius or draw an area', chip: 'Radius & draw' },
        { title: 'Explore in Bilderbuch & save', chip: 'Bilderbuch' },
      ],
      exploreMap: 'Explore map',
      bilderbuch: 'Bilderbuch',
      photographedPlaces: (count) => `${count} photographed places`,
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
      rated: 'Rated',
      rankingInfoAria: 'How ranking works',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Consensus:',
      rankingConsensusBody:
        'Bayesian star score × log(reviews) — rewards high stars backed by broad agreement.',
      rankingStarsTitle: 'Stars:',
      rankingStarsBody: 'Pure star order (4.9★ down) for quieter gems.',
      rankingReadersTitle: '↗ /yr:',
      rankingReadersBody: 'Real German Wikipedia annual readership across all 10,000 landmarks.',
      noMatches: 'No places match this filter',
      reset: 'Reset',
      annualReadersTooltip: (count) => `${count} annual German Wikipedia readers`,
      langsSuffix: (count) => `${count} langs`,
      save: 'Save',
      unsave: 'Unsave',
      showMore: (visible, total) => `Show more (${visible} of ${total})`,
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
      popupSaved: '♥ Saved',
      popupSave: '♡ Save',
      popupPhotos: 'Photos',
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
      readersLabel: (formatted) => `${formatted} readers`,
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
