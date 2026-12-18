# Fernweh — Top 10,000 Germany Roadtrip & Date Atlas

**Live site:** https://eybmits.github.io/fernweh-germany/

A fast, visual-first Germany roadtrip & date-planning atlas featuring the **Top 10,000** non-restaurant destinations across all 16 German states — castles, ruins, lakes & coastlines, viewpoints, gorges & caves, 3D-Bogenparcours archery parks, immersive exhibitions, thermal spas, palace gardens, wildlife sanctuaries, monasteries, scenic roadtrips, and only truly roadtrip-worthy unique dining landmarks.

## Features
- **60fps Interactive Germany Map** — Leaflet Canvas renders all 10,000 places smoothly with **Radius** circle (GPS or click, 15–300 km) and **Freehand Draw** area selection, plus Atlas / Satellite toggle.
- **Full-Screen Bilderbuch** — Tinder-style swipe deck with multi-angle `1280px` HD photography, tap-to-cycle angles, keyboard shortcuts (`←/→`, `Space`, `Enter`, `X`, `Z`), and instant filtering to your selected area or category.
- **13 Curated Categories** — Castles, Lakes & Coast, Viewpoints, Gorges & Caves, Bogenschießen (3D), Exhibitions, Spas & Therme, Ruins, Gardens, Wildlife, Monasteries, Roadtrips, and Unique Dining.
- **Transparent Ranking** — Switch anytime between **`★ Stars`** and **`★ × Reviews`**.
- **Saved Roadtrip Route** — Save spots as you browse or swipe, then open an optimized multi-stop driving route directly in Google Maps.
- **Blazing Fast Static CDN Build** — Compact `public/atlas.json` (`480 KB` Brotli) + pre-audited `500px` Retina card thumbnails and `1280px` HD Bilderbuch galleries from Wikimedia's CDN.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
