import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { navLinks, plans, productBySlug, productCategories, products, templateCatalog } from '../lib/catalog';
import { listTemplates } from '../lib/templates';

vi.mock('server-only', () => ({}));
const marketing = () => import('../lib/marketing');
const publicDir = join(import.meta.dirname, '..', 'public');

describe('catalog', () => {
  it('lists every design exactly once, with a gallery picture', () => {
    const designs = listTemplates().map((t) => t.id);
    expect(designs).toHaveLength(18);
    expect([...templateCatalog.map((e) => e.id)].sort()).toEqual([...designs].sort());
    for (const id of designs) expect(existsSync(join(publicDir, 'thumbnails', `${id}.jpg`)), id).toBe(true);
  });

  it('puts the gallery in catalog order with tags and featured designs', async () => {
    const { galleryTemplates, matchesFilter } = await marketing();
    const gallery = galleryTemplates();
    expect(gallery.map((t) => t.id)).toEqual(templateCatalog.map((e) => e.id));
    expect(gallery.filter((t) => t.featured)).toHaveLength(13);
    expect(gallery.filter((t) => matchesFilter(t, 'bilingual'))).toHaveLength(18);
    const developers = gallery.filter((t) => matchesFilter(t, 'developer')).length;
    expect(developers + gallery.filter((t) => matchesFilter(t, 'agent')).length).toBe(18);
    expect(gallery.filter((t) => matchesFilter(t, 'luxury')).every((t) => t.tags.includes('luxury'))).toBe(true);
  });

  it('accepts only designs that exist as ?template=', async () => {
    const { knownTemplate, useTemplateHref } = await marketing();
    expect(knownTemplate('dev-skyline')).toBe('dev-skyline');
    for (const bad of ['nope', '../etc', 'DEV-SKYLINE', '', undefined, ['dev-skyline']])
      expect(knownTemplate(bad), String(bad)).toBeNull();
    expect(useTemplateHref('dev-oasis', false)).toBe('/sign-up?template=dev-oasis');
    expect(useTemplateHref('dev-oasis', true)).toBe('/onboarding?template=dev-oasis');
  });

  it('sends product buttons to the ERP when its address is known, else to sign-up', async () => {
    const { actionHref } = await marketing();
    const saved = process.env.DSB_ERP_URL;
    try {
      delete process.env.DSB_ERP_URL;
      expect(actionHref('erp', false)).toEqual({ href: '/sign-up', external: false });
      expect(actionHref('erp', true)).toEqual({ href: '/onboarding', external: false });
      process.env.DSB_ERP_URL = 'https://erp.example.com/';
      expect(actionHref('erp', false)).toEqual({ href: 'https://erp.example.com', external: true });
      expect(actionHref('/templates', false)).toEqual({ href: '/templates', external: false });
    } finally {
      if (saved === undefined) delete process.env.DSB_ERP_URL;
      else process.env.DSB_ERP_URL = saved;
    }
  });

  it('has unique, complete entries in both languages', () => {
    const bilingual = (value: { en: string; ar: string }) => value.en.trim() !== '' && value.ar.trim() !== '';
    expect(new Set(products.map((p) => p.slug)).size).toBe(products.length);
    expect(new Set(plans.map((p) => p.id)).size).toBe(plans.length);
    for (const product of products) {
      expect(productBySlug(product.slug)).toBe(product);
      for (const text of [
        product.name,
        product.tagline,
        product.description,
        product.action.label,
        ...product.features,
      ])
        expect(bilingual(text), `${product.slug}: ${text.en}`).toBe(true);
    }
    for (const plan of plans)
      for (const text of [plan.name, plan.summary, ...plan.features]) expect(bilingual(text)).toBe(true);
    for (const item of [...navLinks, ...productCategories]) expect(bilingual(item.label)).toBe(true);
    expect(navLinks.filter((l) => l.enabled).map((l) => l.href)).toEqual([
      '/products',
      '/templates',
      '/products/erp',
      '/pricing',
    ]);
  });
});
