import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { validateSite, type SiteConfig, type SiteContent } from '@dsb/schema';
import { build } from 'esbuild';
import {
  loadTemplate,
  rebaseFiles,
  renderSite,
  runtimeBundle,
  templatesRoot,
  type LoadedTemplate,
  type RenderResult,
} from '../src/index';
// @ts-expect-error plain JS build script of the runtime package
import { BUILD_OPTIONS } from '@dsb/runtime/build';
import { displayPhone } from '../src/render';
import { PHONE_PATTERN } from '../src/forms-vm';

const TEMPLATE = 'dev-skyline';
const demoDir = join(templatesRoot(), TEMPLATE, 'demo');

let template: LoadedTemplate;
let demo: { config: SiteConfig; content: SiteContent };

function loadDemo(): { config: SiteConfig; content: SiteContent } {
  const result = validateSite(JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8')), template.manifest, 'draft');
  if (!result.ok) throw new Error(JSON.stringify(result.problems, null, 2));
  return result.value;
}

const text = (result: RenderResult, path: string): string => {
  const file = result.files.find((f) => f.path === path);
  if (!file) throw new Error(`${path} not rendered; have ${result.files.map((f) => f.path).join(', ')}`);
  return String(file.content);
};

const html = (result: RenderResult) => result.files.filter((f) => f.path.endsWith('.html'));

describe(`renderSite (${TEMPLATE} demo)`, () => {
  let result: RenderResult;

  beforeAll(async () => {
    template = loadTemplate(TEMPLATE);
    demo = loadDemo();
    result = await renderSite({ ...demo, template, mediaRoot: demoDir, year: 2026 });
  }, 30_000);

  it('renders every page in both languages plus the root redirect', () => {
    const pages = html(result)
      .map((f) => f.path)
      .sort();
    for (const lang of ['en', 'ar']) {
      for (const path of [
        '',
        'projects/',
        'about/',
        'contact/',
        ...demo.content.projects.map((p) => `projects/${p.slug}/`),
      ]) {
        expect(pages).toContain(`${lang}/${path}index.html`);
      }
    }
    expect(pages).toContain('index.html');
    expect(text(result, 'index.html')).toContain("localStorage.getItem('dsb:lang')");
  });

  it('finds all media and leaves no template tags behind', () => {
    expect(result.missingMedia).toEqual([]);
    for (const file of html(result)) {
      expect(String(file.content), file.path).not.toMatch(/\{\{|\}\}/);
      expect(String(file.content), file.path).not.toContain('undefined');
    }
  });

  it('sets language and direction per page', () => {
    expect(text(result, 'en/index.html')).toMatch(/<html lang="en" dir="ltr"/);
    expect(text(result, 'ar/index.html')).toMatch(/<html lang="ar" dir="rtl"/);
    expect(text(result, 'ar/index.html')).toContain('حيث يبدأ الأفق');
  });

  it('links the language switch to the same page in the other language', () => {
    const page = text(result, 'en/projects/noor-heights/index.html');
    expect(page).toMatch(
      /data-lang-switch[^>]*href="\/ar\/projects\/noor-heights\/"|href="\/ar\/projects\/noor-heights\/"[^>]*data-lang-switch/,
    );
  });

  it('every internal link and asset points at a rendered file or a page anchor', () => {
    const paths = new Set(result.files.map((f) => '/' + f.path));
    for (const file of html(result)) {
      const content = String(file.content);
      const ids = new Set([...content.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
      for (const [, attr] of content.matchAll(/\s(?:href|src)="(\/[^"]*|#[^"]*)"/g)) {
        const [path, hash] = attr!.split('#');
        if (path) {
          const target = path.endsWith('/') ? `${path}index.html` : path;
          expect(paths.has(target) || target.startsWith('/erp-bridge/'), `${file.path} → ${attr}`).toBe(true);
        } else if (hash && !hash.startsWith('i-')) {
          expect(ids.has(hash), `${file.path} → #${hash}`).toBe(true);
        }
      }
    }
  });

  it('moves every page, asset and form address under a preview prefix', () => {
    const base = '/preview/site-1';
    const moved = rebaseFiles(result.files, base);
    const paths = new Set(moved.map((f) => `${base}/${f.path}`));
    for (const file of moved.filter((f) => f.path.endsWith('.html'))) {
      const content = String(file.content);
      for (const [, url] of content.matchAll(/\s(?:href|src|action|data-[\w-]+)="(\/[^"#]*)/g)) {
        if (url!.startsWith('//')) continue;
        expect(url!.startsWith(`${base}/`), `${file.path} → ${url}`).toBe(true);
        const target = url!.endsWith('/') ? `${url}index.html` : url!.split('?')[0]!;
        expect(paths.has(target) || target.startsWith(`${base}/erp-bridge/`), `${file.path} → ${url}`).toBe(true);
      }
    }
    const css = String(moved.find((f) => f.path.endsWith('.css'))!.content);
    expect(css).toContain(`url(${base}/assets/fonts/`);
    expect(css).not.toMatch(/url\(\/assets/);
    expect(String(moved.find((f) => f.path === 'index.html')!.content)).toContain(`location.replace("${base}/"+l+'/'`);
    expect(String(moved.find((f) => f.path === 'en/contact/index.html')!.content)).toContain(
      `data-endpoint="${base}/erp-bridge/index.php?route=lead"`,
    );
  });

  it('bundles the runtime with the same options as the runtime package', async () => {
    const own = await build({ ...BUILD_OPTIONS, absWorkingDir: join(templatesRoot(), '..', 'runtime'), write: false });
    expect(await runtimeBundle()).toBe(own.outputFiles![0]!.text);
  });

  it('uses every section type of the template somewhere in the demo', () => {
    const used = new Set(Object.values(demo.config.pages).flatMap((page) => page?.sections.map((s) => s.type) ?? []));
    expect(template.manifest.sections.map((s) => s.type).filter((type) => !used.has(type))).toEqual([]);
  });

  it('fingerprints CSS and JS and keeps the runtime small', () => {
    const css = result.files.find((f) => /^assets\/css\/site\.[0-9a-f]{10}\.css$/.test(f.path));
    const js = result.files.find((f) => /^assets\/js\/dsb\.[0-9a-f]{10}\.js$/.test(f.path));
    expect(css).toBeDefined();
    expect(js).toBeDefined();
    expect(String(js!.content).length).toBeLessThan(40_000);
    expect(text(result, 'en/index.html')).toContain(`/${css!.path}`);
  });

  it('wires lead forms to the bridge with a honeypot and the ERP form key', () => {
    const page = text(result, 'en/index.html');
    expect(page).toContain('data-endpoint="/erp-bridge/index.php?route=lead"');
    expect(page).toMatch(/data-dsb-form="register-interest"/);
    expect(page).toContain('name="website"');
  });

  it('leaves canonical and hreflang out without a domain, and makes them absolute with one', async () => {
    expect(text(result, 'en/index.html')).not.toContain('rel="canonical"');
    const config = structuredClone(demo.config);
    config.site.domain = 'https://aurum.example';
    const withDomain = await renderSite({ config, content: demo.content, template, mediaRoot: demoDir, year: 2026 });
    const page = text(withDomain, 'ar/about/index.html');
    expect(page).toContain('<link rel="canonical" href="https://aurum.example/ar/about/">');
    expect(page).toContain('<link rel="alternate" hreflang="en" href="https://aurum.example/en/about/">');
    expect(page).toContain('hreflang="x-default" href="https://aurum.example/"');
    const sitemap = text(withDomain, 'sitemap.xml');
    expect(sitemap).toContain('<loc>https://aurum.example/ar/about/</loc>');
    expect(sitemap).toContain(
      '<xhtml:link rel="alternate" hreflang="en" href="https://aurum.example/ar/about/"/>'.replace('/ar/', '/en/'),
    );
    expect(text(withDomain, 'robots.txt')).toContain('Sitemap: https://aurum.example/sitemap.xml');
  }, 30_000);

  it('renders a 404 page per language that is not indexed and links home', () => {
    for (const lang of ['en', 'ar']) {
      const page = text(result, `${lang}/404.html`);
      expect(page).toContain('<meta name="robots" content="noindex">');
      expect(page).toContain(`href="/${lang}/"`);
      expect(page).not.toContain('rel="canonical"');
      expect(page).not.toContain('aria-current="page"');
    }
    // The root 404 is the default language's (ar in the demo).
    expect(text(result, '404.html')).toBe(text(result, 'ar/404.html'));
    expect(result.files.some((f) => f.path === 'sitemap.xml')).toBe(false);
    expect(text(result, 'robots.txt')).toContain('Disallow: /erp-bridge/');
  });

  it('escapes user text', async () => {
    const config = structuredClone(demo.config);
    config.brand.name.en = 'Aurum <script>alert(1)</script> & "Co"';
    const escaped = await renderSite({ config, content: demo.content, template, mediaRoot: demoDir, year: 2026 });
    const page = text(escaped, 'en/index.html');
    expect(page).not.toContain('<script>alert(1)</script>');
    expect(page).toContain('Aurum &lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;Co&quot;');
  }, 30_000);
});

describe('displayPhone', () => {
  it('writes a phone pattern browsers can compile (v flag) that takes Arabic digits', () => {
    const pattern = new RegExp(`^(?:${PHONE_PATTERN})$`, 'v');
    expect(pattern.test('٠٥٥١٢٣٤٥٦٧')).toBe(true);
    expect(pattern.test('+966 (55) 123-4567')).toBe(true);
    expect(pattern.test('call me')).toBe(false);
  });

  it('groups Saudi numbers and leaves others alone', () => {
    expect(displayPhone('+966500000000')).toBe('+966 50 000 0000');
    expect(displayPhone('+966112345678')).toBe('+966 11 234 5678');
    expect(displayPhone('920012345')).toBe('920 012 345');
    expect(displayPhone('+971501234567')).toBe('+971501234567');
  });
});
