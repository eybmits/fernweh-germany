# Fernweh Live Google Ratings Proxy ($0/month)

This tiny server-side proxy keeps `GOOGLE_MAPS_API_KEY` hidden on the server so visitors of
`https://eybmits.github.io/fernweh-germany/` never see an API key prompt.
It works identically on **Google Cloud Run (Free Tier)** and **Cloudflare Workers (Free Plan)**.

## Security, Cost & Compliance Safeguards
- Pure pass-through (`Cache-Control: no-store`) — never caches or stores Google ratings/reviews.
- Minimal 6-field `X-Goog-FieldMask` (`places.id,places.displayName,places.location,places.rating,places.userRatingCount,places.googleMapsUri`) + `X-Goog-Maps-Solution-ID: gmp_git_agentskills_v1`.
- Hard daily quota caps of **30 requests/day** on both `SearchNearbyRequestPerDayPerProject` and `SearchTextRequestPerDayPerProject` in Google Cloud (≤ 930/month per SKU vs Google's 1,000 free Enterprise calls/month tier = **$0/month**), plus an in-process daily guard (`DAILY_QUOTA_LIMIT=28`).
- Strict CORS allowlist (`https://eybmits.github.io` + localhost dev) and Germany bounding-box validation.

## Option A: Google Cloud Run (Active — `europe-west1` Always Free Tier)
```bash
gcloud run deploy fernweh-ratings-proxy \
  --source=./worker \
  --project=fernweh-germany-live \
  --region=europe-west1 \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=1 \
  --memory=256Mi \
  --cpu=1
```

## Option B: Cloudflare Workers (Free Plan)
```bash
cd worker
npx wrangler login
npx wrangler secret put GOOGLE_MAPS_API_KEY
npx wrangler deploy
```

## Connecting to GitHub Pages
Set the GitHub Actions repository variable `VITE_RATINGS_PROXY_URL` to the deployed proxy URL
(no trailing slash) and re-run **Deploy Fernweh to GitHub Pages**.
