/**
 * Pictures for the template gallery: one screenshot of each design's demo home page, from a running platform.
 *   node scripts/template-thumbnails.mjs [baseUrl]   (default http://localhost:3000)
 * Writes apps/platform/public/thumbnails/<id>.jpg (1280×800 viewport, saved at 720×450). Run it again after
 * changing a design; test/catalog.test.ts checks that every design has one.
 */
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const base = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const root = join(import.meta.dirname, '..');
const templatesDir = join(root, 'packages/templates');
const out = join(root, 'apps/platform/public/thumbnails');
mkdirSync(out, { recursive: true });

const ids = readdirSync(templatesDir).filter(
  (id) => !id.startsWith('_') && existsSync(join(templatesDir, id, 'manifest.json')),
);
const browser = await chromium.launch();
// 1280×800 CSS pixels drawn at 0.5625 → 720×450 pixels: the whole first screen, small enough for a card.
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5625 });
const page = await context.newPage();
for (const id of ids) {
  await page.goto(`${base}/templates/${id}/demo/en/`, { waitUntil: 'networkidle' });
  // Let entrance animations settle; reduced motion where the design honours it.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, `${id}.jpg`), type: 'jpeg', quality: 80 });
  console.log(`✓ ${id}`);
}
await browser.close();
