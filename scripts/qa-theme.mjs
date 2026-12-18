/**
 * Browser smoke test of the WordPress theme on a running WordPress (see wordpress/dealstate-theme/README.md):
 *
 *   node scripts/qa-theme.mjs [http://127.0.0.1:8090] --design dev-skyline [--shots dir]
 *
 * Opens the front page in English and Arabic at phone and desktop widths and checks that the page is the
 * design's (its stylesheet and colour tokens applied, the runtime started), that lang/dir are right, and that
 * there are no PHP warnings, console errors, failed requests, broken images or sideways scrolling.
 * Exits 1 on any failure.
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const base = (args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:8090').replace(/\/$/, '');
const option = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : null);
const design = option('design') ?? 'dev-skyline';
const shots = option('shots');
if (shots) mkdirSync(shots, { recursive: true });

const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1440, height: 900 },
];
const browser = await chromium.launch();
const failures = [];

for (const lang of ['en', 'ar']) {
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    const page = await context.newPage();
    const problems = [];
    page.on('console', (msg) => msg.type() === 'error' && problems.push(`console: ${msg.text()}`));
    page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
    page.on('requestfailed', (req) => problems.push(`requestfailed: ${req.url()}`));
    page.on('response', (res) => {
      if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
      // A missing file under PHP's built-in server or a wrong address falls back to an HTML page with 200.
      const type = res.headers()['content-type'] ?? '';
      const path = new URL(res.url()).pathname;
      if (path.endsWith('.css') && !type.includes('text/css')) problems.push(`not CSS (${type}): ${res.url()}`);
      if (path.endsWith('.js') && !type.includes('javascript')) problems.push(`not JavaScript (${type}): ${res.url()}`);
    });
    const response = await page.goto(`${base}/${lang === 'ar' ? '?lang=ar' : ''}`, { waitUntil: 'networkidle' });
    if (response?.status() !== 200) problems.push(`front page answered ${response?.status()}`);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 100));
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    await page.waitForTimeout(800);
    const info = await page.evaluate((id) => {
      const root = document.documentElement;
      const sheet = [...document.styleSheets].find((s) => s.href?.includes(`/dist/designs/${id}/site.css`));
      let rules = 0;
      try {
        rules = sheet ? sheet.cssRules.length : 0;
      } catch {
        rules = -1;
      }
      return {
        lang: root.lang,
        dir: root.dir,
        classes: root.className,
        rules,
        imagesFit: [...document.querySelectorAll('main img')].every((img) => getComputedStyle(img).maxWidth !== 'none'),
        token: getComputedStyle(root).getPropertyValue('--c-accent').trim(),
        sections: document.querySelectorAll('main > section, main > div > section').length,
        h1: document.querySelector('h1')?.textContent?.trim() ?? '',
        php: /(Warning|Notice|Deprecated|Fatal error|Parse error):/.test(document.body.innerText),
        brokenImages: [...document.images]
          .filter((img) => img.loading !== 'lazy' || img.getBoundingClientRect().top < innerHeight)
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.currentSrc || img.src),
        overflow: root.scrollWidth - root.clientWidth,
      };
    }, design);

    if (info.lang !== lang) problems.push(`lang="${info.lang}"`);
    if (info.dir !== (lang === 'ar' ? 'rtl' : 'ltr')) problems.push(`dir="${info.dir}"`);
    if (!/\bdsb-ready\b/.test(info.classes) || /\bno-js\b/.test(info.classes)) {
      problems.push(`runtime did not start (html class "${info.classes}")`);
    }
    if (info.rules < 50) problems.push(`the design's stylesheet is not applied (${info.rules} rules)`);
    if (!info.imagesFit) problems.push('images are not limited to their boxes (base styles missing)');
    if (!info.token) problems.push('the colour tokens are missing (--c-accent)');
    if (info.sections < 3) problems.push(`only ${info.sections} sections rendered`);
    if (!info.h1) problems.push('no h1');
    if (info.php) problems.push('PHP warning or error in the page');
    for (const src of info.brokenImages) problems.push(`broken image: ${src}`);
    if (info.overflow > 1) problems.push(`scrolls sideways by ${info.overflow}px`);

    if (shots) await page.screenshot({ path: join(shots, `${design}-${lang}-${viewport.name}.png`), fullPage: false });
    const label = `${design} ${lang} ${viewport.name}`;
    if (problems.length) failures.push(...problems.map((p) => `${label}: ${p}`));
    console.log(`${problems.length ? '✗' : '✓'} ${label}: ${info.sections} sections, "${info.h1.slice(0, 40)}"`);
    await context.close();
  }
}
await browser.close();

if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`\n${design}: theme front page OK in both languages`);
