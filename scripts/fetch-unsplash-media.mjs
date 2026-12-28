// Real photography from Unsplash for a design's demo, with credits.
//
//   npm run media:unsplash -- search <design>   search the design's queries; results cached in .tmp/unsplash/<design>/
//   npm run media:unsplash -- fetch <design>    download the photos chosen in <design>/demo/unsplash.json
//
// The key is read from UNSPLASH_ACCESS_KEY (put it in .env, which git ignores; see .env.example). It is used only
// here, on your machine: the photos are saved into <design>/demo/media/ and the built sites never call Unsplash.
// Behind an HTTPS proxy, run with NODE_USE_ENV_PROXY=1 (Node 22.21+), as Node's fetch ignores HTTPS_PROXY.
//
// Requests: one per search query, plus one "download" event per photo kept (required by the Unsplash API
// guidelines; sent once per photo, remembered in demo/media/unsplash-credits.json). Image files come from
// images.unsplash.com, which is not counted. The demo key allows 50 requests an hour: the script stops before it
// runs out and can be run again later; finished work is not repeated.
//
// demo/unsplash.json:
//   { "queries": { "<name>": { "query": "…", "orientation": "landscape|portrait|squarish" } },
//     "slots": { "<file in media/>": { "id": "<photo id>", "width": 1600, "height": 1000, "alt": { "en": "…", "ar": "…" },
//                                     "focus": "attention|entropy|center", "quality": 72 } } }
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [mode, design] = process.argv.slice(2);
if (!['search', 'fetch'].includes(mode) || !design) {
  console.error('usage: fetch-unsplash-media.mjs search|fetch <design>');
  process.exit(2);
}
const key = process.env.UNSPLASH_ACCESS_KEY;
if (!key) {
  console.error('UNSPLASH_ACCESS_KEY is not set: copy .env.example to .env and fill it in.');
  process.exit(2);
}
const demoDir = join(root, 'packages', 'templates', design, 'demo');
const plan = JSON.parse(readFileSync(join(demoDir, 'unsplash.json'), 'utf8'));
const cacheDir = join(root, '.tmp', 'unsplash', design);
mkdirSync(cacheDir, { recursive: true });
const cacheFile = join(cacheDir, 'candidates.json');
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : { queries: {}, photos: {} };
const saveCache = () => writeFileSync(cacheFile, JSON.stringify(cache, null, 2));
const RESERVE = 2;
let remaining = Infinity;

async function api(path) {
  if (remaining <= RESERVE) throw new Error(`stopping: ${remaining} requests left this hour; run again later`);
  const res = await fetch(`https://api.unsplash.com${path}`, {
    headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' },
  });
  remaining = Number(res.headers.get('x-ratelimit-remaining') ?? remaining);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

// Only what the credits and the download need.
const keep = (p) => ({
  id: p.id,
  width: p.width,
  height: p.height,
  color: p.color,
  description: p.description ?? null,
  alt_description: p.alt_description ?? null,
  raw: p.urls.raw,
  thumb: p.urls.small,
  html: p.links.html,
  download_location: p.links.download_location,
  author: { name: p.user.name, username: p.user.username, profile: p.user.links.html },
});

if (mode === 'search') {
  for (const [name, q] of Object.entries(plan.queries)) {
    if (cache.queries[name]?.query === q.query) continue; // already searched
    const params = new URLSearchParams({
      query: q.query,
      per_page: '30',
      orientation: q.orientation ?? 'landscape',
      content_filter: 'high',
      order_by: 'relevant',
    });
    const result = await api(`/search/photos?${params}`);
    cache.queries[name] = { ...q, ids: result.results.map((p) => p.id) };
    for (const p of result.results) cache.photos[p.id] = keep(p);
    saveCache();
    console.log(`${name}: ${result.results.length} of ${result.total} (${remaining} requests left)`);
  }
  // A contact sheet per query, to choose from.
  const sheet = Object.entries(cache.queries)
    .map(
      ([name, q]) =>
        `<h2>${name} — ${q.query}</h2><div class="g">${q.ids
          .map((id) => `<figure><img src="${cache.photos[id].thumb}"><figcaption>${id}</figcaption></figure>`)
          .join('')}</div>`,
    )
    .join('');
  writeFileSync(
    join(cacheDir, 'sheet.html'),
    `<!doctype html><meta charset="utf-8"><style>body{font:12px system-ui;margin:12px;background:#111;color:#eee}
.g{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}figure{margin:0}img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}
figcaption{font:11px monospace;padding:2px 0}</style>${sheet}`,
  );
  console.log(`contact sheet: ${join(cacheDir, 'sheet.html')}`);
}

if (mode === 'fetch') {
  const mediaDir = join(demoDir, 'media');
  mkdirSync(mediaDir, { recursive: true }); // a new design has no media folder yet
  const creditsFile = join(mediaDir, 'unsplash-credits.json');
  const credits = existsSync(creditsFile) ? JSON.parse(readFileSync(creditsFile, 'utf8')) : { photos: {}, files: {} };
  for (const [file, slot] of Object.entries(plan.slots)) {
    const photo = cache.photos[slot.id] ?? credits.photos[slot.id] ?? keep(await api(`/photos/${slot.id}`));
    // The download event, once per photo (Unsplash API guidelines).
    if (!credits.photos[slot.id]?.tracked) {
      await api(new URL(photo.download_location).pathname + new URL(photo.download_location).search);
      credits.photos[slot.id] = { ...photo, tracked: new Date().toISOString().slice(0, 10) };
      writeFileSync(creditsFile, JSON.stringify(credits, null, 2) + '\n');
    }
    // Ask Unsplash's image service for a little more than needed, then crop and compress here.
    const url = new URL(photo.raw);
    url.searchParams.set('w', String(Math.round(slot.width * 1.25)));
    url.searchParams.set('q', '90');
    url.searchParams.set('fm', 'jpg');
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${file}: image HTTP ${res.status}`);
    const input = Buffer.from(await res.arrayBuffer());
    const output = await sharp(input)
      .rotate()
      .resize(slot.width, slot.height, {
        fit: 'cover',
        position: slot.position ?? (slot.focus === 'entropy' ? sharp.strategy.entropy : sharp.strategy.attention),
      })
      .modulate(slot.modulate ?? {})
      .jpeg({ quality: slot.quality ?? 72, mozjpeg: true, progressive: true, chromaSubsampling: '4:2:0' })
      .toBuffer();
    mkdirSync(dirname(join(mediaDir, file)), { recursive: true });
    writeFileSync(join(mediaDir, file), output);
    credits.files[file] = { id: slot.id, width: slot.width, height: slot.height, alt: slot.alt ?? null };
    console.log(`${file}: ${photo.author.name} (${Math.round(output.length / 1024)} KB)`);
  }
  // Files no longer chosen drop out of the credits.
  for (const file of Object.keys(credits.files)) if (!plan.slots[file]) delete credits.files[file];
  const used = new Set(Object.values(credits.files).map((f) => f.id));
  for (const id of Object.keys(credits.photos)) if (!used.has(id)) delete credits.photos[id];
  writeFileSync(creditsFile, JSON.stringify(credits, null, 2) + '\n');

  // MEDIA-CREDITS.md next to the design, as the Unsplash guidelines ask: photographer and Unsplash, both linked.
  const utm = '?utm_source=dealstate_cloud&utm_medium=referral';
  const rows = Object.entries(credits.files)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([file, f]) => {
      const p = credits.photos[f.id];
      return `| \`media/${file}\` | ${f.alt?.en ?? ''} | ${f.alt?.ar ?? ''} | [${p.author.name}](${p.author.profile}${utm}) | [${f.id}](${p.html}${utm}) |`;
    });
  writeFileSync(
    join(demoDir, '..', 'MEDIA-CREDITS.md'),
    `# Photo credits\n\nThe demo's photographs are from [Unsplash](https://unsplash.com/${utm}), used under the\n[Unsplash License](https://unsplash.com/license) (free to use; credit is appreciated, not required). They were found\nwith the Unsplash API and downloaded with \`npm run media:unsplash -- fetch ${design}\`, which records each download\nwith Unsplash. A site built from this design should replace them with photos of its own listings, team and city:\nthe team portraits are of real people, not of the demo's fictional advisers.\n\nFloor plans, logos and the favicon are drawn for the demo, not photographs.${plan.creditsNote ? `\n\n${plan.creditsNote}` : ''}\n\n| File | Shows | يُظهر | Photographer | Unsplash photo |\n| ---- | ----- | ----- | ------------ | -------------- |\n${rows.join('\n')}\n`,
  );
  console.log(
    `${Object.keys(credits.files).length} files, ${used.size} photos; ${remaining === Infinity ? 'no API requests needed' : `${remaining} API requests left this hour`}`,
  );
}
