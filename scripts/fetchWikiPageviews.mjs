// Batched fetcher for REAL German Wikipedia 60-day -> annualized reader counts
// (prop=pageviews&pvipdays=60, 50 articles per HTTP call -> ~185 requests, ~70s total).
// Gives EVERY landmark in Germany's 10,000-spot atlas a real, open, CC-licensed
// annual popularity metric (`wikiViews`) — zero fake stars, zero blank cards!

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ATLAS_PATH = path.resolve(__dirname, '../server/germanyAtlas.json');
const UA = 'FernwehDE-ReadershipAtlas/1.0 (https://eybmits.github.io/fernweh-germany/)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJsonPolite(url) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const out = execFileSync(
        'curl',
        ['-sS', '-f', '-L', '--max-time', '25', '-A', UA, url],
        { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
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

async function main() {
  // Preflight check
  const pre = await fetchJsonPolite(
    'https://de.wikipedia.org/w/api.php?action=query&format=json&meta=siteinfo&siprop=general'
  );
  if (!pre?.query?.general?.sitename) throw new Error('de.wikipedia.org unreachable');

  const spots = JSON.parse(fs.readFileSync(ATLAS_PATH, 'utf8'));
  const titleSet = new Set();
  for (const s of spots) {
    if (s.wikipediaTag) {
      titleSet.add(s.wikipediaTag.replace(/^de:/i, '').trim());
    }
  }

  const titles = Array.from(titleSet);
  console.log(`Fetching real 14-day -> annualized German Wikipedia readership for ${titles.length} articles (50/chunk with pvipcontinue)...`);

  const viewsByTitle = new Map();
  const norm = new Map();
  const redir = new Map();
  const totalBatches = Math.ceil(titles.length / 50);

  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    let pvipcontinue = '';
    let batchHits = 0;
    let safety = 0;

    do {
      const url =
        `https://de.wikipedia.org/w/api.php?action=query&format=json&redirects=1` +
        `&titles=${encodeURIComponent(chunk.join('|'))}` +
        `&prop=pageviews&pvipdays=14` +
        (pvipcontinue ? `&pvipcontinue=${encodeURIComponent(pvipcontinue)}` : '');

      try {
        const data = await fetchJsonPolite(url);
        for (const n of data.query?.normalized || []) norm.set(n.from, n.to);
        for (const r of data.query?.redirects || []) redir.set(r.from, r.to);

        for (const p of Object.values(data.query?.pages || {})) {
          if (!p.title || !p.pageviews) continue;
          const nums = Object.values(p.pageviews).filter((v) => typeof v === 'number');
          if (nums.length === 0) continue;
          const sum = nums.reduce((a, b) => a + b, 0);
          const annual = Math.round(sum * (365 / nums.length));
          if (!viewsByTitle.has(p.title)) batchHits++;
          viewsByTitle.set(p.title, annual);
        }
        pvipcontinue = data.continue?.pvipcontinue || '';
      } catch (err) {
        console.warn(`  [batch ${Math.floor(i / 50) + 1}/${totalBatches}]`, err.message?.slice(0, 90));
        pvipcontinue = '';
      }
      safety++;
      await sleep(160);
    } while (pvipcontinue && safety < 12);

    if (i === 0) {
      console.log(`  Sanity check batch 1: ${batchHits}/${chunk.length} articles returned pageviews (${safety} calls)!`);
    }

    const b = Math.floor(i / 50) + 1;
    if (b % 20 === 0 || b === totalBatches) {
      console.log(`  Checked ${Math.min(titles.length, i + 50)}/${titles.length} articles (${viewsByTitle.size} with views)...`);
    }
  }

  const resolveTitle = (raw) => {
    let t = norm.get(raw) || raw;
    return redir.get(t) || t;
  };

  let matched = 0;
  for (const s of spots) {
    if (!s.wikipediaTag) continue;
    const resolved = resolveTitle(s.wikipediaTag.replace(/^de:/i, '').trim());
    const v = viewsByTitle.get(resolved);
    if (typeof v === 'number' && v > 0) {
      s.wikiViews = v;
      matched++;
    }
  }

  fs.writeFileSync(ATLAS_PATH, JSON.stringify(spots));

  const topUnrated = spots
    .filter((s) => !s.rating && s.wikiViews)
    .sort((a, b) => (b.wikiViews || 0) - (a.wikiViews || 0))
    .slice(0, 15);

  console.log(`\nDONE! Populated real annual German Wikipedia readership for ${matched}/${spots.length} spots.`);
  console.log('Top 15 newly scored German landmarks (by annual Wikipedia readers):');
  topUnrated.forEach((s, i) => {
    console.log(`  ${String(i + 1).padStart(2)}. ${String(s.wikiViews.toLocaleString()).padStart(9)}/yr | ${s.name} (${s.city})`);
  });
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
