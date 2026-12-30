import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateSite, type SiteConfig, type SiteContent } from '@dsb/schema';
import {
  loadBuilderTemplate,
  loadTemplate,
  renderSite,
  resolveMarkers,
  templatesRoot,
  mark,
  COLUMNS_TYPE,
} from '../src/index';

const ids = readdirSync(templatesRoot()).filter((id) => /^(agent|dev)-/.test(id));

function demo(id: string): { config: SiteConfig; content: SiteContent } {
  const bundle = JSON.parse(readFileSync(join(templatesRoot(), id, 'demo', 'site.json'), 'utf8'));
  const checked = validateSite(bundle, loadBuilderTemplate(id).manifest, 'draft');
  if (!checked.ok) throw new Error(JSON.stringify(checked.problems.slice(0, 3)));
  return checked.value;
}

const text = (files: { path: string; content: string | Buffer }[], path: string) =>
  String(files.find((f) => f.path === path)?.content ?? '');

/** The builder's page without the builder's notes: must be the published page. */
const withoutNotes = (html: string) =>
  html
    .replace(/<div data-dsb-section="[^"]*" data-dsb-s="[^"]*" data-dsb-empty><\/div>/g, '')
    .replace(/<!--\/?dsb(?::[^>]*)?-->/g, '')
    .replace(/ data-dsb-(?:s|attr|section)="[^"]*"/g, '')
    .replace(/ motion-none/, '')
    .replace(/assets\/css\/site\.\w+\.css/, 'CSS');

describe.each(ids)('%s in the builder', (id) => {
  it('draws the same site as published, with a note on every section', async () => {
    const { config, content } = demo(id);
    const template = loadBuilderTemplate(id);
    const options = { config, content, year: 2026 };
    const original = await renderSite({ ...options, template: loadTemplate(id) });
    const published = await renderSite({ ...options, template });
    expect(published.files.map((f) => f.path)).toEqual(original.files.map((f) => f.path));
    for (const [index, file] of original.files.entries())
      expect(String(published.files[index]!.content) === String(file.content), file.path).toBe(true);

    const edited = await renderSite({ ...options, template, edit: true });
    for (const file of original.files.filter((f) => /^(en|ar)\/.*index\.html$/.test(f.path))) {
      const html = text(edited.files, file.path);
      const plain = String(file.content).replace(/ motion-(none|reduced)/, '');
      expect(withoutNotes(html) === plain.replace(/assets\/css\/site\.\w+\.css/, 'CSS'), file.path).toBe(true);
      expect(html).not.toMatch(/[\uE0F0-\uE0F2]/);
    }
    // Every section of every page can be found on it, and has at least its texts marked.
    const home = text(edited.files, 'en/index.html');
    for (const section of config.pages.home!.sections.filter((s) => s.enabled))
      expect(home, section.uid).toContain(`data-dsb-section="${section.uid}"`);
    expect(home.match(/<!--dsb:/g)!.length).toBeGreaterThan(5);
    expect(home).toMatch(/data-dsb-attr="[^"]*src=/);
  }, 60_000);

  it('draws every widget of the builder', async () => {
    const { config, content } = demo(id);
    const template = loadBuilderTemplate(id);
    const extra = template.manifest.sections.filter((s) => s.type in template.blocks!.css);
    expect(extra.length).toBeGreaterThan(8);
    const uids = extra.map((_, i) => `x-${i}`);
    const pages = {
      ...config.pages,
      home: {
        ...config.pages.home!,
        sections: extra.map((def, i) => ({
          uid: uids[i]!,
          type: def.type,
          enabled: true,
          data: { title: { en: 'Added', ar: 'مضاف' } },
        })),
      },
    };
    // Columns have no title of their own.
    pages.home.sections.find((s) => s.type === COLUMNS_TYPE)!.data = {
      columns: 'c2',
      items: [{ widget: 'heading', column: 2, icon: 'home', title: { en: 'Added', ar: 'مضاف' } }],
    } as never;
    const result = await renderSite({
      config: { ...config, pages } as SiteConfig,
      content,
      template,
      edit: true,
      only: { lang: 'en', path: '' },
    });
    const html = text(result.files, 'en/index.html');
    for (const uid of uids) expect(html).toContain(`data-dsb-section="${uid}"`);
    expect(html).not.toContain('{{');
    expect(result.files.some((f) => f.path.startsWith('ar/'))).toBe(false);
  });
});

describe('look settings', () => {
  const { config, content } = demo('agent-noir');
  const template = loadBuilderTemplate('agent-noir');
  const hero = config.pages.home!.sections[0]!;
  const styled = (extra: object): SiteConfig => ({
    ...config,
    pages: {
      ...config.pages,
      home: { ...config.pages.home!, sections: [{ ...hero, ...extra }, ...config.pages.home!.sections.slice(1)] },
    },
  });

  it('reach the published page as CSS on the element, without the builder’s notes', async () => {
    const { files } = await renderSite({
      config: styled({
        style: { padding: { top: 12 }, hide: ['mobile'] },
        elements: { title: { color: '#FF0000', size: 40, font: 'Manrope', className: 'my-title' } },
      }),
      content,
      template,
    });
    const html = text(files, 'en/index.html');
    expect(html).toContain(`[data-dsb-s~="${hero.uid}"]{padding-block-start:12px!important}`);
    expect(html).toContain(`@media (max-width:767px){[data-dsb-s~="${hero.uid}"]{display:none!important}}`);
    expect(html).toContain(`[data-dsb-s~="${hero.uid}/title"]{font-family:'Manrope',var(--font-body)!important`);
    expect(html).toMatch(new RegExp(`<h\\d[^>]*my-title[^>]*data-dsb-s="${hero.uid}/title"`));
    expect(html).not.toMatch(/<!--dsb|data-dsb-attr|data-dsb-section|[\uE0F0-\uE0F2]/);
    const css = String(files.find((f) => f.path.endsWith('.css'))!.content);
    expect(css).toContain("font-family:'Manrope'");
    expect(text(files, 'en/about/index.html')).not.toContain('data-dsb-s');
  });

  it('cannot break out of the page’s <style>', async () => {
    const image = 'https://a.example/x.jpg?</style><script>alert(1)</script>';
    const { files } = await renderSite({
      config: styled({ style: { background: { type: 'image', image, overlay: '#000000', strength: 40 } } }),
      content,
      template,
    });
    expect(text(files, 'en/index.html')).not.toContain('<script>alert(1)');
  });

  it('refuses values that are not numbers, colours or class names', () => {
    for (const style of [{ color: 'red;}' }, { size: '40px' }, { className: 'a"b' }, { font: "x';}" }, { extra: 1 }])
      expect(validateSite({ config: styled({ style }), content }, template.manifest).ok).toBe(false);
  });
});

describe('resolveMarkers', () => {
  it('keeps text, attributes and nesting apart', () => {
    const html = `<section id="a"><a href="${mark('cta', '/en/x/')}"><b>${mark('cta~label', 'Go &gt;')}</b></a><img alt="${mark('alt', 'x > y')}" src="${mark('image', '/m.jpg')}"></section>`;
    expect(resolveMarkers(html, { edit: true, section: { uid: 'a' } })).toBe(
      '<section id="a" data-dsb-section="a" data-dsb-s="a"><a href="/en/x/" data-dsb-s="a/cta" data-dsb-attr="href=cta"><b data-dsb-s="a/cta"><!--dsb:cta~label-->Go &gt;<!--/dsb--></b></a><img alt="x > y" src="/m.jpg" data-dsb-s="a/image" data-dsb-attr="alt=alt src=image"></section>',
    );
    expect(resolveMarkers(html, { edit: false, section: { uid: 'a' } })).toBe(
      '<section id="a"><a href="/en/x/"><b>Go &gt;</b></a><img alt="x > y" src="/m.jpg"></section>',
    );
  });
});
