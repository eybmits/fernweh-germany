# Fernweh — Deutschlands 10.000 beste Orte

**Live site:** https://eybmits.github.io/fernweh-germany/

A fast, visual-first Germany roadtrip & date-planning atlas showcasing **10,000** photographed non-ordinary destinations across all 16 German states — castles, ruins, alpine lakes & coastlines, historic old towns, viewpoints, gorges & waterfalls, caves & salt mines, wineries & distilleries, theme parks, tech & science worlds, museums, thermal spas, 3D-Bogenparcours archery parks, gardens, wildlife parks, monasteries, scenic drives, and destination dining.

## Highlights
- **Warm Editorial Atlas Front Page** — Bilingual **DE / EN** landing page with a live HiDPI Germany map preview, organic hand-drawn area animation, and instant Bilderbuch card preview.
- **Live `4.5★+` Google Places Integration** — Hidden quota-capped Cloud Run proxy (`worker/`) queries the official Places API (New) on demand (`minRating: 4.5`, `Cache-Control: no-store`, zero visitor API-key screen, strictly within Google Cloud's free tier).
- **Consensus & Stars Ranking** — Switch anytime between **Konsens / Consensus** (Bayesian stars × log(reviews)) and pure **Sterne / Stars**, plus a **Regen / Rain-safe** filter.
- **Natural Freehand Drawing & Drive-Time Radius** — Sketch smooth organic loops directly on the map (HiDPI quadratic-Bézier pen canvas + closed Chaikin smoothing) or pick a start city / GPS with `30m / 1h / 2h` drive-time presets.
- **Full-Screen Bilderbuch & Community Tips** — Visual swipe deck with multi-angle HD photography, keyboard navigation (`←/→`, `Space`, `Enter`, `X`, `Z`), and anonymous 1-tap community ratings & roadtrip tips backed by Firestore Free Tier (`europe-west1`).
- **Optimized Multi-Stop Routes & Shareable Trips** — Save stops, auto-optimize the driving order from your start city, share via `?trip=...&from=...` links, and open directly in Google Maps.

## Local Development
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
