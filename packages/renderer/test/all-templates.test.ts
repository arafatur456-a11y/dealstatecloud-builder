import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateSite } from '@dsb/schema';
import { loadTemplate, renderSite, templatesRoot } from '../src/index';

/** Every design that ships a demo site: each must validate, render and use all of its own sections. */
const designs = readdirSync(templatesRoot(), { withFileTypes: true })
  .filter(
    (d) => d.isDirectory() && !d.name.startsWith('_') && existsSync(join(templatesRoot(), d.name, 'demo', 'site.json')),
  )
  .map((d) => d.name)
  .sort();

describe('every design demo', () => {
  it('finds the eighteen designs', () => {
    expect(designs.filter((d) => d.startsWith('dev-'))).toHaveLength(7);
    expect(designs.filter((d) => d.startsWith('agent-'))).toHaveLength(11);
  });

  describe.each(designs)('%s', (id) => {
    it('validates, renders both languages and links only to files it produced', async () => {
      const template = loadTemplate(id);
      const demoDir = join(templatesRoot(), id, 'demo');
      const checked = validateSite(
        JSON.parse(readFileSync(join(demoDir, 'site.json'), 'utf8')),
        template.manifest,
        'draft',
      );
      if (!checked.ok) throw new Error(JSON.stringify(checked.problems, null, 2));
      const { config, content } = checked.value;

      // The design's signature sections, and the page types it offers, all appear in the demo.
      const used = new Set(Object.values(config.pages).flatMap((p) => p?.sections.map((s) => s.type) ?? []));
      const own = template.manifest.sections
        .filter((s) => !(template.manifest.use ?? []).includes(s.type))
        .map((s) => s.type);
      expect(own.length).toBeGreaterThanOrEqual(2);
      for (const type of own) expect(used, `${id} demo uses ${type}`).toContain(type);
      for (const page of template.manifest.pages)
        expect(Object.keys(config.pages), `${id} demo has page ${page}`).toContain(page);

      const result = await renderSite({ ...checked.value, template, mediaRoot: demoDir, year: 2026 });
      const paths = new Set(result.files.map((f) => f.path));
      const pages = result.files.filter((f) => f.path.endsWith('.html'));
      for (const lang of ['en', 'ar']) expect(paths).toContain(`${lang}/index.html`);
      expect(content.projects.length + content.properties.length).toBeGreaterThan(0);

      const missing = new Set<string>();
      for (const page of pages) {
        const html = String(page.content);
        expect(html, `${id} ${page.path} has no unrendered tags`).not.toMatch(/\{\{|\}\}/);
        for (const [, href = ''] of html.matchAll(/(?:href|src)="(\/[^"#?]*)/g)) {
          if (href.startsWith('/erp-bridge/')) continue;
          const file = (href.endsWith('/') ? `${href}index.html` : href).slice(1);
          if (!paths.has(file) && !existsSync(join(demoDir, file))) missing.add(`${page.path} → ${href}`);
        }
      }
      expect([...missing]).toEqual([]);
    }, 60_000);
  });
});

describe('link fields', () => {
  it('give site paths the language and a trailing slash, keeping a query or anchor after it', async () => {
    const { linkHref } = await import('../src/section-vm');
    const ctx = { locale: { lang: 'ar' } } as Parameters<typeof linkHref>[1];
    expect(linkHref('/properties', ctx)).toBe('/ar/properties/');
    expect(linkHref('/properties?type=villa&q=sea_view', ctx)).toBe('/ar/properties/?type=villa&q=sea_view');
    expect(linkHref('/contact#valuation', ctx)).toBe('/ar/contact/#valuation');
    expect(linkHref('/properties/?q=hittin', ctx)).toBe('/ar/properties/?q=hittin');
    expect(linkHref('/en/about', ctx)).toBe('/en/about');
    expect(linkHref('#team', ctx)).toBe('#team');
    expect(linkHref('https://example.com/a?b', ctx)).toBe('https://example.com/a?b');
  });
});
