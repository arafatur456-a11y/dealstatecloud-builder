import type { Language } from '@dsb/schema';
import type { PropertyExtras } from './site-extras';
import { formatCurrency, formatNumber, type Digits } from '@dsb/runtime';

/**
 * Everything language-specific the view models need: UI strings, plurals, numbers, prices, dates.
 * Numbers use the same Intl settings as the browser runtime, so a price rendered here and one
 * recalculated in the page look identical.
 */
export interface Locale {
  lang: Language;
  digits: Digits;
  strings: Record<string, string>;
  /** The site's own names, labels and custom fields (site-extras.ts), when it has any. */
  extras?: PropertyExtras;
  t(key: string, params?: Record<string, string | number>): string;
  plural(key: string, count: number, params?: Record<string, string | number>): string;
  number(value: number, fractionDigits?: number): string;
  price(value: number): string;
  /** "2026-09" → "Sep 2026"; "2028-Q4" → "Q4 2028" (localised). */
  period(value: string): string;
  /** "2026-11-04" → "4 Nov 2026" (localised). */
  date(value: string): string;
}

export function createLocale(lang: Language, digits: Digits, strings: Record<string, string>): Locale {
  const fmt = { lang, digits } as const;
  const fill = (template: string, params: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
  const t = (key: string, params: Record<string, string | number> = {}) => fill(strings[key] ?? key, params);
  const rules = new Intl.PluralRules(lang === 'ar' ? 'ar' : 'en');
  const number = (value: number, fractionDigits = 0) => formatNumber(value, fmt, fractionDigits);
  const intlLocale = `${lang === 'ar' ? 'ar-SA' : 'en-GB'}-u-nu-${digits}-ca-gregory`;
  return {
    lang,
    digits,
    strings,
    t,
    plural(key, count, params = {}) {
      const category = rules.select(count);
      const template = strings[`${key}.${category}`] ?? strings[`${key}.other`] ?? key;
      return fill(template, { count: number(count), ...params });
    },
    number,
    price: (value) => formatCurrency(value, fmt),
    period(value) {
      const quarter = /^(\d{4})-Q([1-4])$/.exec(value);
      if (quarter)
        return t('quarter', { q: number(Number(quarter[2])), year: number(Number(quarter[1])).replace(/[,٬]/g, '') });
      const [year, month] = value.split('-').map(Number);
      return new Intl.DateTimeFormat(intlLocale, { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(Date.UTC(year!, (month ?? 1) - 1, 1)),
      );
    },
    date(value) {
      const [year, month, day] = value.split('-').map(Number);
      return new Intl.DateTimeFormat(intlLocale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)));
    },
  };
}
