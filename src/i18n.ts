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
    photographedPlaces: (count: string) => string;
    demoRegion: string;
    saved: string;
    save: string;
  };
  workspace: {
    list: string;
    map: string;
    backToStart: string;
    savedAria: (count: number) => string;
    searchPlaceholder: string;
    clearSearch: string;
    placesCount: (count: string) => string;
    consensus: string;
    stars: string;
    hiddenGems: string;
    rainSafe: string;
    rainSafeTitle: string;
    driveFromCity: (city: string) => string;
    liveRatedHeader: (count: string) => string;
    loadMoreGoogle: string;
    loadingMoreGoogle: string;
    showUnratedToggle: (count: string) => string;
    hideUnratedToggle: string;
    communityBadge: string;
    sharedTripLoaded: (count: number) => string;
    rankingInfoAria: string;
    rankingTitle: string;
    rankingConsensusTitle: string;
    rankingConsensusBody: string;
    rankingStarsTitle: string;
    rankingStarsBody: string;
    rankingGemsTitle: string;
    rankingGemsBody: string;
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
    startCityPlaceholder: string;
    drive30m: string;
    drive1h: string;
    drive2h: string;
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
    photoCredit: (name: string) => string;
    undo: string;
    undoTitle: string;
    skip: string;
    save: string;
    saved: string;
    next: string;
    keyboardHint: string;
    ratePlace: string;
    rateTitle: string;
    tipPlaceholder: string;
    submitRating: string;
    savingRating: string;
    ratedThanks: string;
    communityCount: (count: number) => string;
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
    fromCity: (city: string) => string;
    shareTrip: string;
    linkCopied: string;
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
      photographedPlaces: (count) => `${count} fotografierte Orte`,
      demoRegion: 'Bayerische Alpen',
      saved: 'Gemerkt',
      save: 'Merken',
    },
    workspace: {
      list: 'Liste',
      map: 'Karte',
      backToStart: 'Zur Startseite',
      savedAria: (count) => `Gemerkte Orte (${count})`,
      searchPlaceholder: 'Burgen, Seen, Altstädte, Salzbergwerke, Orte…',
      clearSearch: 'Suche löschen',
      placesCount: (count) => `${count} Orte`,
      consensus: 'Konsens',
      stars: 'Sterne',
      hiddenGems: 'Geheimtipps',
      rainSafe: 'Regen',
      rainSafeTitle: 'Nur wetterfeste Indoor-Ziele (Thermen, Bergwerke, Museen, Schlösser)',
      driveFromCity: (city) => `1 Std. ab ${city}`,
      liveRatedHeader: (count) => `${count} live 4,5★+`,
      loadMoreGoogle: 'Mehr 4,5★+ Orte laden (+20)',
      loadingMoreGoogle: 'Lade weitere 4,5★+ Orte…',
      showUnratedToggle: (count) => `+ ${count} weitere Orte ohne Google ★ anzeigen`,
      hideUnratedToggle: 'Orte ohne Google ★ ausblenden',
      communityBadge: 'Community',
      sharedTripLoaded: (count) => `Geteilter Trip geladen (${count} Stopps)`,
      rankingInfoAria: 'Wie das Ranking funktioniert',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Konsens:',
      rankingConsensusBody:
        'Nur 4,5★+ Orte, gewichtet nach Sternen × log(Bewertungen) — hohe Sterne mit breiter Zustimmung führen.',
      rankingStarsTitle: 'Sterne:',
      rankingStarsBody: 'Nur 4,5★+ Orte — reine Sterne-Sortierung ab 5,0★ abwärts.',
      rankingGemsTitle: 'Geheimtipps:',
      rankingGemsBody: 'Hoch bewertete Orte abseits der Massen.',
      rankingReadersTitle: '↗ /J.:',
      rankingReadersBody:
        'Echte jährliche Wikipedia-Aufrufe als objektive Beliebtheit für alle 10.000 Orte.',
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
      myGps: 'GPS',
      startCityPlaceholder: 'Startstadt…',
      drive30m: '30m',
      drive1h: '1 Std',
      drive2h: '2 Std',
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
      photoCredit: (name) => `Foto: ${name}`,
      undo: 'Rückgängig',
      undoTitle: 'Rückgängig (Z)',
      skip: 'Weiter',
      save: 'Merken',
      saved: 'Gemerkt',
      next: 'Nächster',
      keyboardHint: '← → Ort wechseln · Leertaste Foto wechseln',
      ratePlace: 'Bewerten',
      rateTitle: 'Community-Bewertung & Tipp',
      tipPlaceholder: 'Kurzer Roadtrip-Tipp (optional, z. B. Parkplatz, beste Uhrzeit)…',
      submitRating: 'Speichern',
      savingRating: 'Speichert…',
      ratedThanks: 'Danke für deine Bewertung!',
      communityCount: (count) => `Community (${count})`,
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
      fromCity: (city) => `Ab ${city}`,
      shareTrip: 'Trip teilen',
      linkCopied: 'Link kopiert',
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
      photographedPlaces: (count) => `${count} photographed places`,
      demoRegion: 'Bavarian Alps',
      saved: 'Saved',
      save: 'Save',
    },
    workspace: {
      list: 'List',
      map: 'Map',
      backToStart: 'Back to start',
      savedAria: (count) => `Saved places (${count})`,
      searchPlaceholder: 'Search castles, lakes, old towns, salt mines, cities…',
      clearSearch: 'Clear search',
      placesCount: (count) => `${count} places`,
      consensus: 'Consensus',
      stars: 'Stars',
      hiddenGems: 'Gems',
      rainSafe: 'Rain-safe',
      rainSafeTitle: 'Indoor & rain-friendly spots only (spas, mines, museums, castles)',
      driveFromCity: (city) => `1h drive from ${city}`,
      liveRatedHeader: (count) => `${count} live 4.5★+`,
      loadMoreGoogle: 'Load more 4.5★+ places (+20)',
      loadingMoreGoogle: 'Loading more 4.5★+ places…',
      showUnratedToggle: (count) => `+ Show ${count} more places without Google ★`,
      hideUnratedToggle: 'Hide places without Google ★',
      communityBadge: 'Community',
      sharedTripLoaded: (count) => `Shared trip loaded (${count} stops)`,
      rankingInfoAria: 'How ranking works',
      rankingTitle: 'Ranking',
      rankingConsensusTitle: 'Consensus:',
      rankingConsensusBody:
        'Only 4.5★+ places, weighted by stars × log(reviews) — high ratings with broad agreement lead.',
      rankingStarsTitle: 'Stars:',
      rankingStarsBody: 'Only 4.5★+ places — pure star order from 5.0★ down.',
      rankingGemsTitle: 'Gems:',
      rankingGemsBody: 'High-rated places away from mega-tourist crowds.',
      rankingReadersTitle: '↗ /yr:',
      rankingReadersBody: 'Real annual German Wikipedia readership across all 10,000 places.',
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
      myGps: 'GPS',
      startCityPlaceholder: 'Start city…',
      drive30m: '30m',
      drive1h: '1h',
      drive2h: '2h',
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
      photoCredit: (name) => `Photo: ${name}`,
      undo: 'Undo',
      undoTitle: 'Undo (Z)',
      skip: 'Skip',
      save: 'Save',
      saved: 'Saved',
      next: 'Next',
      keyboardHint: '← → switch place · Space switch photo',
      ratePlace: 'Rate',
      rateTitle: 'Community Rating & Tip',
      tipPlaceholder: 'Short roadtrip tip (optional, e.g. parking, best time)…',
      submitRating: 'Save',
      savingRating: 'Saving…',
      ratedThanks: 'Thanks for rating!',
      communityCount: (count) => `Community (${count})`,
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
      fromCity: (city) => `From ${city}`,
      shareTrip: 'Share trip',
      linkCopied: 'Link copied',
      openSingleMaps: 'Open in Google Maps',
      openRouteMaps: 'Open Route in Google Maps',
    },
  },
};
