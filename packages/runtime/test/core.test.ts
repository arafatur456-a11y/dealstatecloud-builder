import { describe, expect, it } from 'vitest';
import { formatCurrency, formatNumber, pageContext, parseNumber, t } from '../src/index';

const en = { lang: 'en', digits: 'latn' } as const;
const ar = { lang: 'ar', digits: 'latn' } as const;
const arArab = { lang: 'ar', digits: 'arab' } as const;

describe('page context', () => {
  it('reads language, direction, digits and strings from the page', () => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    document.documentElement.dataset.digits = 'arab';
    document.body.innerHTML = '<script type="application/json" id="dsb-i18n">{"hello":"مرحباً {name}"}</script>';
    const ctx = pageContext();
    expect(ctx).toMatchObject({ lang: 'ar', dir: 'rtl', digits: 'arab' });
    expect(t(ctx, 'hello', { name: 'سارة' })).toBe('مرحباً سارة');
    expect(t(ctx, 'missing.key')).toBe('missing.key');
  });

  it('only uses Arabic-Indic digits on Arabic pages', () => {
    document.documentElement.lang = 'en';
    document.documentElement.dataset.digits = 'arab';
    expect(pageContext().digits).toBe('latn');
  });
});

describe('number formatting', () => {
  it('formats numbers and SAR prices per language and digit style', () => {
    expect(formatNumber(3400, en)).toBe('3,400');
    expect(formatNumber(3400, arArab)).toMatch(/٣٬?٤٠٠/);
    expect(formatCurrency(980000, en)).toMatch(/SAR\s?980,000/);
    expect(formatCurrency(980000, ar)).toMatch(/980,000/);
    expect(formatCurrency(980000, ar)).toMatch(/ر\.س|SAR/);
  });

  it('reads numbers typed with Arabic-Indic digits or separators', () => {
    expect(parseNumber('٩٨٠٬٠٠٠')).toBe(980000);
    expect(parseNumber('1,250,000')).toBe(1250000);
    expect(parseNumber('5.5')).toBe(5.5);
    expect(parseNumber('٥٫٥')).toBe(5.5);
    expect(parseNumber('')).toBe(0);
  });
});
