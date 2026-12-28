/**
 * Browser QA for a rendered site served by the preview script.
 *   node scripts/qa-site.mjs [baseUrl] [--shots dir]
 * Checks every page in every language at phone and desktop widths: console errors, failed requests,
 * broken images, broken internal links, horizontal overflow, lang/dir attributes. Exits 1 on any failure.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://localhost:4173').replace(/\/$/, '');
const shotsIndex = args.indexOf('--shots');
const shots = shotsIndex >= 0 ? args[shotsIndex + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });

const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];

const browser = await chromium.launch();
const failures = [];
const visited = new Set();
const queue = ['/en/', '/ar/'];
const linkTargets = new Set();

async function checkPage(path, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const problems = [];
  page.on('console', (msg) => msg.type() === 'error' && problems.push(`console: ${msg.text()}`));
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('requestfailed', (req) => problems.push(`requestfailed: ${req.url()}`));
  page.on('response', (res) => res.status() >= 400 && problems.push(`HTTP ${res.status()}: ${res.url()}`));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  // Scroll through so lazy images load and reveal animations run.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 120));
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(1200);
  const info = await page.evaluate(() => {
    const doc = document.documentElement;
    const lang = doc.lang;
    const wide = [...document.querySelectorAll('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || getComputedStyle(el).position === 'fixed') return false;
        let p = el.parentElement;
        while (p) {
          const o = getComputedStyle(p).overflowX;
          if (o === 'hidden' || o === 'clip' || o === 'auto' || o === 'scroll') return false;
          p = p.parentElement;
        }
        return r.right > doc.clientWidth + 1 || r.left < -1;
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
    // Text pushed outside the viewport inside a clipping container (overflow: hidden hides it from the check above).
    const offscreenText = [...document.querySelectorAll('h1, h2, h3, p, a, button, label, li, td, th, dt, dd')]
      .filter((el) => {
        if (
          !el.textContent.trim() ||
          el.closest(
            '[aria-hidden="true"], [data-marquee], [data-drift], .sk-ticker, .visually-hidden, dialog:not([open])',
          )
        )
          return false;
        for (let a = el.parentElement; a; a = a.parentElement) {
          const o = getComputedStyle(a).overflowX;
          if (o === 'auto' || o === 'scroll') return false; // reachable by scrolling
        }
        const r = el.getBoundingClientRect();
        return r.width > 0 && (r.right > doc.clientWidth + 1 || r.left < -1);
      })
      .slice(0, 5)
      .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`);
    return {
      offscreenText,
      lang,
      dir: doc.dir,
      overflow: doc.scrollWidth - doc.clientWidth,
      wide,
      brokenImages: [...document.images]
        .filter((i) => i.complete && i.naturalWidth === 0)
        .map((i) => i.currentSrc || i.src),
      links: [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')),
      title: document.title,
      h1: document.querySelectorAll('h1').length,
    };
  });
  const expectedLang = path.split('/')[1];
  if (info.lang !== expectedLang) problems.push(`lang=${info.lang}`);
  if (info.dir !== (expectedLang === 'ar' ? 'rtl' : 'ltr')) problems.push(`dir=${info.dir}`);
  if (info.overflow > 0) problems.push(`horizontal overflow ${info.overflow}px: ${info.wide.join(', ')}`);
  if (info.offscreenText.length) problems.push(`text outside the viewport: ${info.offscreenText.join(', ')}`);
  if (info.brokenImages.length) problems.push(`broken images: ${info.brokenImages.join(', ')}`);
  if (info.h1 !== 1) problems.push(`${info.h1} h1 elements`);
  for (const href of info.links) {
    if (href.startsWith('/') && !href.startsWith('//')) {
      const clean = href.split('#')[0].split('?')[0];
      if (clean) linkTargets.add(clean);
      if (/^\/(en|ar)\//.test(clean) && clean.endsWith('/') && !visited.has(clean)) {
        visited.add(clean);
        queue.push(clean);
      }
    }
  }
  if (shots) {
    const name = `${path.replace(/^\/|\/$/g, '').replace(/\//g, '_') || 'root'}-${viewport.name}.png`;
    await page.screenshot({ path: join(shots, name), fullPage: true });
  }
  await context.close();
  for (const p of problems) failures.push(`${path} [${viewport.name}] ${p}`);
  return info;
}

visited.add('/en/').add('/ar/');
while (queue.length) {
  const path = queue.shift();
  for (const vp of viewports) await checkPage(path, vp);
  console.log(`checked ${path}`);
}

for (const target of linkTargets) {
  const res = await fetch(base + target);
  if (res.status >= 400) failures.push(`broken link ${target} → ${res.status}`);
}

await browser.close();
if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n` + failures.map((f) => '  ✗ ' + f).join('\n'));
  process.exit(1);
}
console.log(`\nAll ${visited.size} pages passed at ${viewports.map((v) => v.width).join(' and ')} px.`);
