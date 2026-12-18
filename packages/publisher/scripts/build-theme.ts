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
 *   designs/<id>/demo/home.json       the demo home page's views, until the theme renders its own (W1–W3)
 *   designs/<id>/demo/media/…         the media those views use
 *   fonts.css, fonts/*.woff2          every font a design or customer may choose, self-hosted
 *   js/dsb.js                         the browser runtime
 *
 * and out/theme-fixtures/<id>.json: every view of the demo site with the HTML mustache.js gave for it, which
 * wordpress/dealstate-theme/tests/parity.php renders again with mustache.php and compares.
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
  loadTemplate,
  renderSite,
  runtimeBundle,
  templatesRoot,
  type RenderedView,
} from '@dsb/renderer';
import { formatProblems, validateSite } from '@dsb/schema';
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
write(join(distDir, 'js', 'dsb.js'), await runtimeBundle());

const ids = readdirSync(templates)
  .filter((name) => !name.startsWith('_') && existsSync(join(templates, name, 'manifest.json')))
  .sort();
const designs: { id: string; category: string; name: unknown }[] = [];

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
  const views: RenderedView[] = [];
  await renderSite({ ...checked.value, template, year: YEAR, onRender: (entry) => views.push(entry) });

  // The views go through JSON to reach PHP; a view that renders differently after that would make the
  // parity test meaningless, so it is checked here.
  for (const entry of views) {
    const source = entry.template === 'layout' ? template.partials.layout! : template.sections[entry.template]!;
    const again = Mustache.render(source, JSON.parse(JSON.stringify(entry.view)), template.partials);
    if (again !== entry.html) throw new Error(`${id}: the ${entry.template} view of /${entry.path} is not plain data`);
  }
  write(join(fixturesDir, `${id}.json`), json(views));

  // The demo home page for the theme's front page until W3: sections, and the layout's view for the header
  // and footer (its sectionsHtml is the theme's to render).
  const home: Record<string, { layout: unknown; sections: { type: string; view: unknown }[] }> = {};
  const media = new Set<string>();
  for (const entry of views.filter((v) => v.path === '')) {
    const page = (home[entry.lang] ??= { layout: null, sections: [] });
    if (entry.template === 'layout') page.layout = { ...(entry.view as object), sectionsHtml: '' };
    else page.sections.push({ type: entry.template, view: entry.view });
    for (const match of JSON.stringify(entry.view).matchAll(/"\/(media\/[^"?#]+)"/g)) media.add(match[1]!);
  }
  write(join(out, 'demo', 'home.json'), json(home));
  for (const ref of media) {
    const source = join(demoDir, ref);
    if (existsSync(source)) cpSync(source, join(out, 'demo', ref));
  }
  console.log(`${id}: ${views.length} views, ${media.size} media`);
}
write(join(distDir, 'designs.json'), json(designs));

if (args.includes('--zip')) {
  if (!existsSync(join(themeDir, 'vendor', 'autoload.php'))) {
    throw new Error('Run "composer install --no-dev" in wordpress/dealstate-theme first');
  }
  // What a WordPress site needs; tests, Composer files and the like stay out.
  const skip = /^(tests|node_modules|\.[^/]*|composer\.(json|lock)|phpunit[^/]*|vendor\/bin)(\/|$)/;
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
