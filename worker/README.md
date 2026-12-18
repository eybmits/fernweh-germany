# Fernweh Live Google Ratings Proxy (Cloudflare Worker — $0/month)

This tiny Worker keeps your `GOOGLE_MAPS_API_KEY` hidden on the server so visitors of
`https://eybmits.github.io/fernweh-germany/` never see an API key prompt.

## 2-Minute Free Setup

1. **Create & cap your Google Places API (New) key ($0 safety):**
   - Open https://console.cloud.google.com/google/maps-apis/credentials?utm_campaign=gmp_git_agentskills_v1
   - Enable **Places API (New)** (`places-backend.googleapis.com`).
   - Create an API key restricted strictly to **Places API (New)**.
   - In Google Cloud Console → **APIs & Services → Places API (New) → Quotas & System Limits**, set a hard daily limit of **30 requests/day** (≤ 900/month, strictly under Google's 1,000 free Enterprise calls/month cap).

2. **Deploy the Worker to your free Cloudflare account:**
   ```bash
   cd worker
   npx wrangler login
   npx wrangler secret put GOOGLE_MAPS_API_KEY
   npx wrangler deploy
   ```
   Copy the deployed URL (e.g., `https://fernweh-ratings-proxy.<your-subdomain>.workers.dev`).

3. **Connect GitHub Pages to your Worker URL:**
   - In GitHub repo `eybmits/fernweh-germany` → **Settings → Secrets and variables → Actions → Variables** (or Secrets), add:
     `VITE_RATINGS_PROXY_URL` = `https://fernweh-ratings-proxy.<your-subdomain>.workers.dev`
   - Re-run the GitHub Pages workflow (or push a commit) — visitors will automatically receive live Google ★ ratings when exploring regions, with zero API key prompt and automatic fallback to the static atlas if the daily cap is reached.
