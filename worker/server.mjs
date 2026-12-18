import http from 'node:http';
import worker from './src/index.js';
import { createFirestoreCommunityStore } from './src/communityStore.js';

const PORT = Number(process.env.PORT || 8080);
const GCP_PROJECT_ID = process.env.GCP_PROJECT_ID || 'fernweh-germany-live';
const communityStore = createFirestoreCommunityStore(GCP_PROJECT_ID);

const server = http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || `localhost:${PORT}`;
    const url = new URL(req.url || '/', `https://${host}`);
    const chunks = [];
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      for await (const chunk of req) chunks.push(chunk);
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) v.forEach((val) => headers.append(k, val));
      else if (v !== undefined) headers.set(k, v);
    }

    const webReq = new Request(url, {
      method: req.method,
      headers,
      body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
    });

    const webRes = await worker.fetch(webReq, {
      GOOGLE_MAPS_API_KEY: process.env.GOOGLE_MAPS_API_KEY || '',
      DAILY_QUOTA_LIMIT: process.env.DAILY_QUOTA_LIMIT || '28',
      ALLOWED_ORIGINS:
        process.env.ALLOWED_ORIGINS ||
        'https://eybmits.github.io,http://localhost:5173,http://localhost:3456',
      COMMUNITY_STORE: communityStore,
    });

    const outHeaders = {};
    webRes.headers.forEach((value, key) => {
      outHeaders[key] = value;
    });
    res.writeHead(webRes.status, outHeaders);
    if (webRes.body) {
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
    } else {
      res.end();
    }
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Internal server error' }));
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Fernweh live proxy & community API listening on :${PORT}`);
});
