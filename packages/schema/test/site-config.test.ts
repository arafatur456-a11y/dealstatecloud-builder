import { describe, expect, it } from 'vitest';
import { parseSiteConfig } from '../src/index';
import { codes, paths, sample } from './helpers';

const config = () => sample('developer').config;

describe('site config', () => {
  it('rejects a site id the ERP would refuse, with an English and an Arabic message', () => {
    const input = config();
    input.site.id = 'Al Noor';
    const result = parseSiteConfig(input);
    expect(result.ok).toBe(false);
    const [first] = result.problems;
    expect(first).toMatchObject({ path: 'site.id', code: 'dsb.siteId' });
    expect(first!.message.en).toMatch(/lowercase/);
    expect(first!.message.ar).toMatch(/[\u0600-\u06FF]/);
  });

  it('requires the default language to be enabled', () => {
    const input = config();
    input.site.languages = { default: 'en', enabled: ['ar'] };
    expect(codes(parseSiteConfig(input).problems)).toContain('dsb.defaultLanguageNotEnabled');
  });

  it('rejects duplicate section ids within a page, but allows the same anchor on different pages', () => {
    const input = config();
    input.pages.home.sections[1].uid = 'hero';
    expect(paths(parseSiteConfig(input).problems)).toEqual(['pages.home.sections.1.uid']);
    const shared = config();
    shared.pages.contact.sections[0].uid = 'register';
    expect(parseSiteConfig(shared).ok).toBe(true);
  });

  it('accepts font family names only, so a name cannot break out of the page CSS', () => {
    const input = config();
    input.brand.fonts = { en: { heading: 'x</style><script>alert(1)</script>', body: 'Inter' } };
    expect(parseSiteConfig(input).problems[0]).toMatchObject({ path: 'brand.fonts.en.heading', code: 'dsb.fontName' });
    input.brand.fonts = { en: { heading: 'Noto Kufi Arabic', body: 'IBM Plex Sans Arabic' } };
    expect(parseSiteConfig(input).ok).toBe(true);
  });

  it('rejects unknown fields (typos)', () => {
    const input = config();
    input.brand.colour = '#000000';
    expect(parseSiteConfig(input).problems[0]).toMatchObject({ path: 'brand', code: 'unrecognized_keys' });
  });

  it('requires a name and a phone or email on every lead form', () => {
    const input = config();
    input.forms.contact.fields = [{ name: 'message', kind: 'textarea', label: { en: 'Message', ar: 'الرسالة' } }];
    expect(codes(parseSiteConfig(input).problems)).toEqual(['dsb.formNeedsName', 'dsb.formNeedsContact']);
  });

  it('requires options on a select field', () => {
    const input = config();
    delete input.forms['register-interest'].fields[2].optionsFrom;
    expect(codes(parseSiteConfig(input).problems)).toEqual(['dsb.selectNeedsOptions']);
  });

  it('only accepts ERP contact categories and stages', () => {
    const input = config();
    input.forms.contact.erp = { category: 'investor', opportunity_stage: 'won' };
    expect(paths(parseSiteConfig(input).problems)).toEqual([
      'forms.contact.erp.category',
      'forms.contact.erp.opportunity_stage',
    ]);
  });

  it('validates phones, emails, media paths and licences', () => {
    const input = config();
    input.brand.contact.phone = '0500000000';
    input.brand.contact.email = 'not-an-email';
    input.brand.logo.light = '../../etc/passwd';
    input.brand.licenses = { fal: '123' };
    expect(codes(parseSiteConfig(input).problems)).toEqual(
      expect.arrayContaining(['dsb.phone', 'dsb.email', 'dsb.falLicense']),
    );
    expect(paths(parseSiteConfig(input).problems)).toContain('brand.logo.light');
  });

  it('never accepts a secret in the config', () => {
    const input = config();
    input.erp = { connected: true, verifiedAt: null, secret: 'x'.repeat(48) };
    expect(parseSiteConfig(input).problems[0]).toMatchObject({ path: 'erp', code: 'unrecognized_keys' });
  });
});
