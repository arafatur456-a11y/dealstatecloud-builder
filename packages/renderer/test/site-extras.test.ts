/** What a site adds from its dashboard shows on its pages, in every design, and a site without it is untouched. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateSite, type SiteConfig, type SiteContent } from '@dsb/schema';
import { loadTemplate, renderSite, templatesRoot } from '../src/index';

const load = (id: string) => {
  const template = loadTemplate(id);
  const mediaRoot = join(templatesRoot(), id, 'demo');
  const raw = JSON.parse(readFileSync(join(mediaRoot, 'site.json'), 'utf8')) as {
    config: SiteConfig;
    content: SiteContent;
  };
  return { template, mediaRoot, raw };
};
async function pages(id: string, change?: (site: { config: SiteConfig; content: SiteContent }) => void) {
  const { template, mediaRoot, raw } = load(id);
  change?.(raw);
  const checked = validateSite(raw, template.manifest, 'draft');
  if (!checked.ok) throw new Error(JSON.stringify(checked.problems));
  const result = await renderSite({ ...checked.value, template, mediaRoot, year: 2026 });
  return new Map(result.files.filter((f) => /\.(html|xml)$/.test(f.path)).map((f) => [f.path, String(f.content)]));
}
const designs = ['agent-houzez-crm-blue', 'agent-copper', 'agent-compass-door', 'dev-skyline'];

describe('site extras', () => {
  it('change nothing on a site that has only empty ones', async () => {
    const plain = await pages('agent-houzez-crm-blue');
    const empty = await pages('agent-houzez-crm-blue', (site) => {
      site.config.currencies = { enabled: false, rates: { USD: 0.2667 } };
      site.config.permalinks = {};
      site.content.taxonomies = {};
      site.content.agencies = [];
    });
    expect([...empty.keys()]).toEqual([...plain.keys()]);
    const differ = [...plain].filter(([path, html]) => {
      // A switcher the design brings itself goes when the owner switches currencies off.
      const strip = (x = '') => x.replace(/<div\b[^>]*\sdata-currency\s[^>]*>[\s\S]*?<\/div>/g, '');
      return strip(empty.get(path)) !== strip(html);
    });
    expect(differ.map(([path]) => path)).toEqual([]);
  }, 30_000);

  it.each(designs)(
    '%s offers the currencies and marks prices for the switcher',
    async (id) => {
      const out = await pages(id, ({ config }) => {
        config.currencies = { enabled: true, rates: { USD: 0.2667, AED: 0.9793 } };
      });
      const home = out.get('en/index.html')!;
      for (const code of ['SAR', 'USD', 'AED']) expect(home).toContain(`data-currency-set="${code}"`);
      expect(home).toContain('0.2667');
      const html = [...out.values()].join('');
      expect(html).toMatch(/data-price-sar="\d+/);
      // The marks used while drawing never reach a visitor.
      expect(html).not.toMatch(/[\uE100-\uE102]/);
    },
    30_000,
  );

  it('renames page folders everywhere: files, links and the sitemap', async () => {
    const out = await pages('agent-houzez-crm-blue', ({ config }) => {
      config.permalinks = { properties: 'listings', agents: 'team' };
    });
    expect(out.has('en/listings/index.html')).toBe(true);
    expect([...out.keys()].some((p) => /^(en|ar)\/(properties|agents)\//.test(p))).toBe(false);
    for (const [path, html] of out) expect(html, path).not.toMatch(/\/(en|ar)\/(properties|agents)["'/?#]/);
    expect(out.get('en/index.html')).toContain('/en/listings/');
  }, 30_000);

  it('shows own types, statuses, labels, places, agencies and custom fields on the property page', async () => {
    const out = await pages('agent-houzez-crm-blue', ({ content }) => {
      content.taxonomies = {
        types: [{ key: 'beach_house', base: 'villa', label: { en: 'Beach house', ar: 'بيت شاطئي' } }],
        statuses: [{ key: 'coming_soon', base: 'reserved', label: { en: 'Coming soon', ar: 'قريباً' } }],
        labels: [{ key: 'hot', label: { en: 'Hot offer', ar: 'عرض مميز' } }],
        fields: [
          {
            key: 'pool_size',
            label: { en: 'Pool size', ar: 'حجم المسبح' },
            kind: 'number',
            unit: { en: 'm²', ar: 'م²' },
            show: true,
          },
          { key: 'secret_note', label: { en: 'Owner note', ar: 'ملاحظة' }, kind: 'text', show: false },
        ],
      };
      content.agencies = [{ slug: 'north', name: { en: 'North Office', ar: 'مكتب الشمال' } }];
      Object.assign(content.properties[0]!, {
        subtype: 'beach_house',
        substatus: 'coming_soon',
        labels: ['hot'],
        agency: 'north',
        country: { en: 'Saudi Arabia', ar: 'السعودية' },
        custom: { pool_size: 32, secret_note: 'do not show' },
      });
    });
    const slug = load('agent-houzez-crm-blue').raw.content.properties[0]!.slug;
    const en = out.get(`en/properties/${slug}/index.html`)!;
    for (const text of [
      'Beach house',
      'Coming soon',
      'Hot offer',
      'North Office',
      'Saudi Arabia',
      'Pool size',
      '32 m²',
    ])
      expect(en).toContain(text);
    const ar = out.get(`ar/properties/${slug}/index.html`)!;
    for (const text of ['بيت شاطئي', 'قريباً', 'عرض مميز', 'حجم المسبح']) expect(ar).toContain(text);
    expect([...out.values()].join('')).not.toMatch(/do not show|Owner note/);
  }, 30_000);
});
