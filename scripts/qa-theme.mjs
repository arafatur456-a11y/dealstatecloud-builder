/**
 * Browser test of the WordPress theme's pages on the test WordPress (see wordpress/dealstate-theme/README.md):
 *
 *   node scripts/qa-theme.mjs [http://127.0.0.1:8090] --design dev-skyline [--shots dir]
 *
 * Chooses the design and imports its demo listings and projects (tests/content-roundtrip.php), then opens one
 * page of each type the design has (home, projects or properties, a project or a property, about, contact) and
 * the 404 page, in English and Arabic: every page at phone width, the home and detail pages at desktop width
 * too. Checks that the page is the design's (its stylesheet and colour tokens applied, the runtime started),
 * lang/dir, the status, title, canonical and hreflang links, an h1, and that there are no PHP warnings, console
 * errors, failed requests, broken images or sideways scrolling. At phone width each page is also checked with
 * axe-core against WCAG 2.1 A and AA. Exits 1 on any failure.
 */
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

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
const root = resolve(import.meta.dirname, '..');
const wp = (...a) => execFileSync(join(root, '.tmp/wordpress/wp'), a, { cwd: root, encoding: 'utf8' }).trim();
wp('theme', 'mod', 'set', 'dealstate_design', design);
wp('eval-file', 'wordpress/dealstate-theme/tests/content-roundtrip.php', design);
// One page of each type: the first of each key.
const all = JSON.parse(
  wp(
    'eval',
    'echo wp_json_encode( array_map( function ( $p ) { return array( "key" => $p["key"], "path" => $p["path"] ); }, DealState\\Theme::site()->pages() ) );',
  ),
);
const pages = [];
for (const p of all) if (!pages.some((q) => q.key === p.key)) pages.push(p);
pages.push({ key: 'not-found', path: 'no-such-page' });
const detail = new Set(['home', 'project', 'property']);

const axeSource = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const browser = await chromium.launch();
const failures = [];

for (const lang of ['en', 'ar']) {
  for (const target of pages) {
    for (const viewport of viewports) {
      if (viewport.name === 'desktop' && !detail.has(target.key)) continue;
      const pagePath = `/${lang}/${target.path ? `${target.path}/` : ''}`;
      const missing = target.key === 'not-found';
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
      const page = await context.newPage();
      const problems = [];
      page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
      page.on('requestfailed', (req) => problems.push(`requestfailed: ${req.url()}`));
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !(missing && msg.text().includes('404'))) problems.push(`console: ${msg.text()}`);
      });
      page.on('response', (res) => {
        if (res.status() >= 400 && !(missing && res.url() === `${base}${pagePath}`)) {
          problems.push(`HTTP ${res.status()}: ${res.url()}`);
        }
        // A missing file under PHP's built-in server or a wrong address falls back to an HTML page with 200.
        const type = res.headers()['content-type'] ?? '';
        const path = new URL(res.url()).pathname;
        if (path.endsWith('.css') && !type.includes('text/css')) problems.push(`not CSS (${type}): ${res.url()}`);
        if (path.endsWith('.js') && !type.includes('javascript'))
          problems.push(`not JavaScript (${type}): ${res.url()}`);
      });
      const response = await page.goto(`${base}${pagePath}`, { waitUntil: 'networkidle' });
      if (response?.status() !== (missing ? 404 : 200)) problems.push(`${pagePath} answered ${response?.status()}`);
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
          imagesFit: [...document.querySelectorAll('main img')].every(
            (img) => getComputedStyle(img).maxWidth !== 'none',
          ),
          token: getComputedStyle(root).getPropertyValue('--c-accent').trim(),
          sections: document.querySelectorAll('main > section, main > div > section').length,
          h1: document.querySelector('h1')?.textContent?.trim() ?? '',
          php: /(Warning|Notice|Deprecated|Fatal error|Parse error):/.test(document.body.innerText),
          brokenImages: [...document.images]
            .filter((img) => img.loading !== 'lazy' || img.getBoundingClientRect().top < innerHeight)
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.currentSrc || img.src),
          overflow: root.scrollWidth - root.clientWidth,
          title: document.title,
          canonical: document.querySelector('link[rel=canonical]')?.getAttribute('href') ?? '',
          alternates: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map((l) => l.hreflang),
          robots: document.querySelector('meta[name=robots]')?.getAttribute('content') ?? '',
          bodyClass: document.body.className,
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
      if (info.sections < (target.key === 'home' ? 3 : 1)) problems.push(`only ${info.sections} sections rendered`);
      if (!info.title) problems.push('no title');
      if (!info.bodyClass.includes(`page--${missing ? 'home' : target.key}`))
        problems.push(`body class "${info.bodyClass}"`);
      if (missing) {
        if (!info.robots.includes('noindex')) problems.push('the 404 page is not noindex');
      } else {
        if (!info.canonical.endsWith(pagePath)) problems.push(`canonical ${info.canonical}`);
        if (info.alternates.sort().join() !== 'ar,en,x-default') problems.push(`hreflang ${info.alternates}`);
      }
      if (!info.h1) problems.push('no h1');
      if (info.php) problems.push('PHP warning or error in the page');
      for (const src of info.brokenImages) problems.push(`broken image: ${src}`);
      if (info.overflow > 1) problems.push(`scrolls sideways by ${info.overflow}px`);

      if (viewport.name === 'mobile') {
        await page.evaluate(axeSource);
        const axe = await page.evaluate(() =>
          axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }),
        );
        for (const v of axe.violations) {
          const where = v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(' '))
            .join(', ');
          problems.push(`axe ${v.id} (${v.impact}) ${v.help} ×${v.nodes.length}: ${where}`);
        }
      }

      const label = `${design} ${lang} ${target.key} ${viewport.name}`;
      if (shots) await page.screenshot({ path: join(shots, `${label.replaceAll(' ', '-')}.png`), fullPage: false });
      if (problems.length) failures.push(...problems.map((p) => `${label}: ${p}`));
      console.log(`${problems.length ? '✗' : '✓'} ${label}: ${info.sections} sections, "${info.h1.slice(0, 40)}"`);
      await context.close();
    }
  }
}
await browser.close();

if (failures.length) {
  console.error(`\n${failures.length} problem(s):\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`\n${design}: ${pages.length} page types OK in both languages`);
