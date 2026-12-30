import { describe, expect, it } from 'vitest';
import { buildStarterSite, onboardingSchema } from '../lib/sites';
import { listTemplates, starterBundle } from '../lib/templates';

/** A new customer can start from every design: the demo becomes a valid site under their brand. */
describe('starter sites', () => {
  const templates = listTemplates();

  it('offers seven developer and eleven agent designs', () => {
    expect(templates.filter((t) => t.category === 'developer')).toHaveLength(7);
    expect(templates.filter((t) => t.category === 'agent')).toHaveLength(11);
  });

  it.each(templates.map((t) => [t.id, t.category] as const))('%s builds a valid starter', (id, category) => {
    const input = onboardingSchema.parse({
      category,
      templateId: id,
      nameEn: 'Test Homes',
      nameAr: 'منازل التجربة',
      phone: '0500000001',
      email: 'owner@test.example',
      fal: category === 'agent' ? '1200000001' : undefined,
    });
    const built = buildStarterSite(input, 'site-test');
    if (!built.ok) throw new Error(JSON.stringify(built.problems, null, 2));
    const { config, content } = built.site;
    expect(config.site.template.id).toBe(id);
    expect(config.brand.name).toEqual({ en: 'Test Homes', ar: 'منازل التجربة' });
    expect(content.projects.length + content.properties.length).toBeGreaterThan(0);
    // The demo brand is replaced everywhere, but only as whole words: "دار" must not touch "مدار".
    const demoName = starterBundle(id).config.brand.name as { en: string; ar: string };
    const text = JSON.stringify({ config, content });
    expect(text).not.toContain(demoName.en);
    expect(text).not.toContain(demoName.ar);
    expect(text).not.toMatch(/\p{L}منازل التجربة|منازل التجربة\p{L}/u);
    if (id === 'agent-atelier') expect(text).toContain('على مدار الساعة');
  });

  it.each(templates.map((t) => [t.id, t.category] as const))('%s fits a long company name', (id, category) => {
    const input = onboardingSchema.parse({
      category,
      templateId: id,
      nameEn: 'Al Rajhi & Partners Real Estate Developments',
      nameAr: 'شركة الراجحي وشركاه للتطوير والاستثمار العقاري',
      phone: '0500000001',
      email: 'owner@test.example',
      fal: category === 'agent' ? '1200000001' : undefined,
    });
    const built = buildStarterSite(input, 'site-test');
    if (!built.ok) throw new Error(JSON.stringify(built.problems, null, 2));
    expect(built.site.config.seo.title.en).toMatch(/^Al Rajhi & Partners.*[\p{L}\p{N}.]$/u);
  });
});
