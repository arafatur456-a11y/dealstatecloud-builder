/**
 * Builds the WordPress theme's generated files and, with --zip, the installable theme ZIP:
 *
 *   npm run build:theme [-- --zip]
 *
 * Writes wordpress/dealstate-theme/dist/ from packages/ (nothing there is edited by hand):
 *   designs.json                      the designs the theme offers
 *   designs/<id>/manifest.json        the design's manifest with its shared sections resolved
 *   designs/<id>/templates.json       section and partial Mustache sources, as the Node renderer loads them
 *   designs/<id>/strings.json         UI strings (core with the design's on top)
 *   designs/<id>/site.css             the design's CSS (core, shared sections, design), compacted
 *   designs/<id>/demo/site.json       the demo site (config and content, validated, defaults filled in)
 *   designs/<id>/demo/media/…         its media
 *   designs/<id>/preview.jpg          its picture on the import screens
 *   designs/<id>/demo-import/…        its package for the One Click Demo Import plugin, when it has one
 *   designs/<id>/elementor/…          and its pages as Elementor template files
 *   fonts.css, fonts/*.woff2          every font a design or customer may choose, self-hosted
 *   js/dsb.js                         the browser runtime
 *   runtime-strings.json              the runtime's own UI strings
 *
 * and the parity fixtures that wordpress/dealstate-theme/tests/parity.php checks the PHP renderer against:
 *   out/theme-fixtures/<id>.json        every view of the demo site with the HTML mustache.js gave for it
 *   out/theme-fixtures/<id>.pages.json  the demo site, and every page the Node renderer made of it
 *   out/theme-fixtures/formats.json     numbers, prices, dates and plurals as the Node renderer formats them
 *   out/theme-fixtures/leads/specs.json each demo's lead forms as a static site's ERP bridge checks them
 *                                       (tests/lead-parity.php holds the theme's lead checks to the bridge's)
 *
 * --zip also needs the theme's PHP dependencies (composer install --no-dev in the theme folder) and writes
 * out/theme/dealstate-theme.zip.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import Mustache from 'mustache';
import {
  compactCss,
  escapeHtml,
  createLocale,
  loadTemplate,
  renderSite,
  runtimeBundle,
  templatesRoot,
  type RenderedView,
} from '@dsb/renderer';
import { RUNTIME_STRINGS } from '@dsb/runtime';
import { formatProblems, validateSite } from '@dsb/schema';
import { bridgeFormsSpec } from '@dsb/bridge';
import { templatesForPhp, zipFiles, type ZipEntry } from '../src/index';
import { repoRoot } from './identity';

Mustache.escape = escapeHtml;

const args = process.argv.slice(2);
const root = repoRoot;
const themeDir = join(root, 'wordpress', 'dealstate-theme');
const distDir = join(themeDir, 'dist');
const fixturesDir = join(root, 'out', 'theme-fixtures');
const templates = templatesRoot();
/** Fixed so that the fixtures and the demo views do not change with the calendar. */
const YEAR = 2026;

const write = (path: string, content: string | Uint8Array) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
};
const json = (value: unknown) => `${JSON.stringify(value)}\n`;

rmSync(distDir, { recursive: true, force: true });
rmSync(fixturesDir, { recursive: true, force: true });

// Fonts: every registry family and subset, so a brand font chosen later needs no rebuild.
interface FontRegistry {
  families: Record<string, { package: string; weight?: string; weights?: number[]; files: Record<string, string> }>;
  unicodeRanges: Record<string, string>;
}
const registry = JSON.parse(readFileSync(join(templates, '_core', 'fonts.json'), 'utf8')) as FontRegistry;
const requireFromTemplates = createRequire(join(templates, 'package.json'));
const fontRules: string[] = [];
for (const [name, family] of Object.entries(registry.families)) {
  const dir = join(dirname(requireFromTemplates.resolve(`${family.package}/package.json`)), 'files');
  const weights = family.weights ? family.weights.map(String) : [family.weight ?? '400'];
  for (const [subset, pattern] of Object.entries(family.files)) {
    for (const weight of weights) {
      const file = pattern.replace('{weight}', weight);
      cpSync(join(dir, file), join(distDir, 'fonts', file));
      fontRules.push(
        `@font-face{font-family:'${name}';font-style:normal;font-display:swap;font-weight:${weight};src:url(fonts/${file}) format('woff2');unicode-range:${registry.unicodeRanges[subset]}}`,
      );
    }
  }
}
write(join(distDir, 'fonts.css'), `${fontRules.join('\n')}\n`);
// The registry, for the theme's font choices and font preloading (same rule as the renderer's assets.ts).
write(join(distDir, 'fonts.json'), json(registry));
write(join(distDir, 'js', 'dsb.js'), await runtimeBundle());
write(join(distDir, 'runtime-strings.json'), json(RUNTIME_STRINGS));

const ids = readdirSync(templates)
  .filter((name) => !name.startsWith('_') && existsSync(join(templates, name, 'manifest.json')))
  .sort();
const designs: { id: string; category: string; name: unknown }[] = [];
const leadSpecs: Record<string, unknown> = {};

for (const id of ids) {
  const template = loadTemplate(id);
  const out = join(distDir, 'designs', id);
  designs.push({ id, category: template.manifest.category, name: template.manifest.name });
  write(join(out, 'manifest.json'), json(template.manifest));
  write(join(out, 'templates.json'), json(templatesForPhp(template.sections, template.partials)));
  write(join(out, 'strings.json'), json(template.strings));
  write(join(out, 'site.css'), `${compactCss(template.css.join('\n'))}\n`);

  const demoDir = join(templates, id, 'demo');
  const checked = validateSite(
    JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8')),
    template.manifest,
    'draft',
  );
  if (!checked.ok) {
    console.error(formatProblems(checked.problems, 'en').join('\n'));
    throw new Error(`${id}: the demo site is invalid`);
  }
  write(join(out, 'demo', 'site.json'), json(checked.value));
  leadSpecs[id] = bridgeFormsSpec(checked.value.config, checked.value.content);
  cpSync(join(demoDir, 'media'), join(out, 'demo', 'media'), { recursive: true });
  // The gallery picture for the import screens, and the demo import package (WXR, customizer, manifests) if any.
  const preview = join(root, 'apps/platform/public/thumbnails', `${id}.jpg`);
  if (existsSync(preview)) cpSync(preview, join(out, 'preview.jpg'));
  const packageDir = join(templates, id, 'demo-import');
  if (existsSync(packageDir)) {
    cpSync(packageDir, join(out, 'demo-import'), { recursive: true });
    cpSync(join(templates, id, 'elementor'), join(out, 'elementor'), { recursive: true });
  }

  // The fixtures are rendered with a domain, so canonical, hreflang and og:image links are checked too. One
  // developer and one agent design are also rendered with Arabic-Indic digits.
  const variants: [string, 'latn' | 'arab'][] = [[id, 'latn']];
  if (id === 'dev-skyline' || id === 'agent-noir') variants.push([`${id}~arab`, 'arab']);
  for (const [name, digits] of variants) {
    const site = structuredClone(checked.value);
    site.config.site.domain = 'https://www.example.com';
    site.config.site.languages.digits = digits;
    const views: RenderedView[] = [];
    const result = await renderSite({ ...site, template, year: YEAR, onRender: (entry) => views.push(entry) });

    // The views go through JSON to reach PHP; a view that renders differently after that would make the
    // parity test meaningless, so it is checked here.
    for (const entry of views) {
      const source = entry.template === 'layout' ? template.partials.layout! : template.sections[entry.template]!;
      const again = Mustache.render(source, JSON.parse(JSON.stringify(entry.view)), template.partials);
      if (again !== entry.html)
        throw new Error(`${id}: the ${entry.template} view of /${entry.path} is not plain data`);
    }
    if (digits === 'latn') write(join(fixturesDir, `${id}.json`), json(views));

    // Asset paths are the static site's (hashed file names); the PHP renderer is given the same ones.
    const layouts = views.filter((v) => v.template === 'layout') as {
      lang: string;
      view: { assets: unknown; page: { preload: { href: string }[] } };
    }[];
    const pages = Object.fromEntries(
      result.files
        .filter((file) => /^(en|ar)\/(.*\/)?(index|404)\.html$/.test(file.path))
        .map((file) => [file.path, String(file.content)]),
    );
    write(
      join(fixturesDir, `${name}.pages.json`),
      json({
        design: id,
        site,
        year: YEAR,
        assets: layouts[0]!.view.assets,
        preload: Object.fromEntries(layouts.map((l) => [l.lang, l.view.page.preload.map((p) => p.href)])),
        pages,
      }),
    );
    console.log(`${name}: ${Object.keys(pages).length} pages, ${views.length} views`);
  }
}

// Formatting the demos may not reach (months, Arabic-Indic digits, negatives, rounding, plural categories):
// the PHP Locale must give what Node's Intl gives.
const formatStrings = loadTemplate('dev-skyline').strings;
const formats = (
  [
    ['en', 'latn'],
    ['ar', 'latn'],
    ['ar', 'arab'],
  ] as const
).map(([lang, digits]) => {
  const locale = createLocale(lang, digits, formatStrings[lang]);
  const numbers = [0, 1, 7, 12, 999, 1000, 1234, 12345.678, 1500000, 1e9, 0.5, 2.5, 0.125, 1.005, 99.995, -3, -1234.5];
  return {
    lang,
    digits,
    number: numbers.map((n) => [n, locale.number(n)]),
    number2: numbers.map((n) => [n, locale.number(n, 2)]),
    price: [0, 450, 85000, 1250000, 18500000, -5].map((n) => [n, locale.price(n)]),
    period: [
      ...Array.from({ length: 12 }, (_, m) => `2027-${String(m + 1).padStart(2, '0')}`),
      '2026',
      '2028-Q1',
      '2029-Q4',
    ].map((p) => [p, locale.period(p)]),
    date: [
      ...Array.from(
        { length: 12 },
        (_, m) => `2026-${String(m + 1).padStart(2, '0')}-${String(((m * 7) % 28) + 1).padStart(2, '0')}`,
      ),
      '2027-02-28',
      '2028-12-31',
    ].map((d) => [d, locale.date(d)]),
    plural: Array.from({ length: 121 }, (_, n) => [n, locale.plural('bedrooms', n)]),
  };
});
write(join(fixturesDir, 'formats.json'), json(formats));
write(join(fixturesDir, 'leads', 'specs.json'), json(leadSpecs));
write(join(distDir, 'designs.json'), json(designs));

if (args.includes('--zip')) {
  if (!existsSync(join(themeDir, 'vendor', 'autoload.php'))) {
    throw new Error('Run "composer install --no-dev" in wordpress/dealstate-theme first');
  }
  // What a WordPress site needs; tests, Composer files and the like stay out.
  const skip = /^(tests|node_modules|\.[^/]*|README\.md|composer\.(json|lock)|phpunit[^/]*|vendor\/bin)(\/|$)/;
  const files: ZipEntry[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      const rel = relative(themeDir, path).split('\\').join('/');
      if (skip.test(rel)) continue;
      if (statSync(path).isDirectory()) walk(path);
      else files.push({ path: `dealstate-theme/${rel}`, content: readFileSync(path) });
    }
  };
  walk(themeDir);
  const zip = join(root, 'out', 'theme', 'dealstate-theme.zip');
  write(zip, zipFiles(files));
  console.log(`${relative(root, zip)}: ${files.length} files, ${(statSync(zip).size / 1024 / 1024).toFixed(1)} MB`);
}
