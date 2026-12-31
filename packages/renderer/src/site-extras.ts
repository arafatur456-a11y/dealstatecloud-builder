/**
 * What a site adds from its dashboard, drawn without touching the designs' templates: its own names for types and
 * statuses, labels and custom fields among a property's facts, a currency switcher, and renamed page addresses.
 * A site that uses none of it renders byte for byte as before.
 */
import type { Currency, Language, Property, SiteConfig, SiteContent } from '@dsb/schema';
import { escapeHtml } from './html';
import type { Locale } from './strings';

/* ------------------------------------------------------------------ names, labels and custom fields */

const WORDS = {
  en: { label: 'Label', country: 'Country', state: 'Province', agency: 'Agency', yes: 'Yes', no: 'No' },
  ar: { label: 'الوسم', country: 'الدولة', state: 'المنطقة', agency: 'الوكالة', yes: 'نعم', no: 'لا' },
} as const;

export interface PropertyExtras {
  typeKey(property: Property): string;
  typeLabelKey(property: Property): string;
  statusLabelKey(property: Property): string;
  facts(property: Property, locale: Locale): { label: string; value: string }[];
}

/** The site's names in place of the design's, for one language. The design's own strings when it has none. */
export function siteStrings(
  strings: Record<string, string>,
  content: SiteContent,
  lang: Language,
): Record<string, string> {
  const tax = content.taxonomies;
  if (!tax) return strings;
  const own: Record<string, string> = {};
  const add = (prefix: string, items: { key: string; label: { en: string; ar: string } }[] = []) => {
    for (const { key, label } of items) {
      const text = label[lang] || label[lang === 'ar' ? 'en' : 'ar'];
      if (text) own[`${prefix}${key}`] = text;
    }
  };
  add('type.', tax.types);
  add('unit.', tax.statuses);
  add('purpose.', tax.purposes);
  add('feature.', tax.features);
  return Object.keys(own).length ? { ...strings, ...own } : strings;
}

export function propertyExtras(content: SiteContent): PropertyExtras {
  const tax = content.taxonomies;
  const types = new Set(tax?.types?.map((t) => t.key));
  const statuses = new Set(tax?.statuses?.map((s) => s.key));
  const labels = new Map(tax?.labels?.map((l) => [l.key, l.label]));
  const agencies = new Map(content.agencies?.map((a) => [a.slug, a.name]));
  const typeKey = (p: Property) => (p.subtype && types.has(p.subtype) ? p.subtype : p.type);
  return {
    typeKey,
    typeLabelKey: (p) => `type.${typeKey(p)}`,
    statusLabelKey: (p) => `unit.${p.substatus && statuses.has(p.substatus) ? p.substatus : p.status}`,
    facts(p, locale) {
      const { lang } = locale;
      const words = WORDS[lang];
      const out: { label: string; value: string }[] = [];
      const push = (label: string, value: string | undefined) => value && out.push({ label, value });
      push(
        words.label,
        (p.labels ?? [])
          .map((key) => labels.get(key)?.[lang])
          .filter(Boolean)
          .join(lang === 'ar' ? '، ' : ', '),
      );
      push(words.country, p.country?.[lang]);
      push(words.state, p.state?.[lang]);
      push(words.agency, p.agency ? agencies.get(p.agency)?.[lang] : '');
      for (const field of tax?.fields ?? []) {
        const value = p.custom?.[field.key];
        if (!field.show || value === undefined || value === '') continue;
        const unit = field.unit?.[lang] ? ` ${field.unit[lang]}` : '';
        push(
          field.label[lang],
          field.kind === 'toggle'
            ? value === true
              ? words.yes
              : words.no
            : field.kind === 'number'
              ? `${locale.number(Number(value), 2)}${unit}`
              : field.kind === 'select'
                ? (field.options?.find((o) => o.value === value)?.label[lang] ?? String(value))
                : String(value),
        );
      }
      return out;
    },
  };
}

/* ------------------------------------------------------------------ currencies */

// Around a price while a page is drawn; taken out or turned into an element before anyone sees it.
const OPEN = '\uE100';
const MID = '\uE101';
const CLOSE = '\uE102';
const PRICE = /\uE100([^\uE101]*)\uE101([^\uE102]*)\uE102/g;

/** The locale with prices that remember their amount, when the site offers other currencies. */
export function pricedLocale(locale: Locale, config: SiteConfig): Locale {
  if (!offered(config).length) return locale;
  return { ...locale, price: (value) => `${OPEN}${value}${MID}${locale.price(value)}${CLOSE}` };
}

const offered = (config: SiteConfig): [Currency, number][] =>
  config.currencies?.enabled ? (Object.entries(config.currencies.rates) as [Currency, number][]) : [];

/** Text inside these is not page text: prices there stay plain. */
const PLAIN = new Set(['script', 'style', 'title', 'option', 'textarea', 'noscript']);

/** Prices as <span data-price-sar>, which the site's currency switcher converts; plain text inside attributes. */
export function dressPrices(html: string): string {
  if (!html.includes(OPEN)) return html;
  let plain = '';
  let own = false;
  return html.replace(/<\/?([a-zA-Z][\w-]*)(?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</g, (token, tag?: string) => {
    if (tag) {
      const name = tag.toLowerCase();
      if (token[1] === '/') {
        if (name === plain) plain = '';
      } else if (!plain && PLAIN.has(name)) plain = name;
      // An element that shows a price itself already converts its text.
      own = token.includes('data-price-sar=');
      return token.replace(PRICE, '$2');
    }
    return token.replace(PRICE, plain || own ? '$2' : '<span data-price-sar="$1">$2</span>');
  });
}

const CURRENCY_WORDS = { en: 'Currency', ar: 'العملة' };

/** Sets a design's own switcher to the site's currencies, or adds one to a design without. */
export function currencySwitcher(html: string, config: SiteConfig, lang: Language): string {
  const settings = config.currencies;
  if (!settings) return html;
  const list = offered(config);
  const rates = escapeHtml(JSON.stringify(Object.fromEntries(list)));
  const button = (code: string, className = '') =>
    `<button${className} type="button" data-currency-set="${code}" aria-pressed="${code === 'SAR'}">${code}</button>`;
  let found = false;
  const out = html.replace(
    /(<div\b[^>]*\sdata-currency\s[^>]*>)([\s\S]*?)(<\/div>)/g,
    (_, start: string, inner: string, end: string) => {
      found = true;
      if (!list.length) return '';
      const className = /<button[^>]*(\sclass="[^"]*")/.exec(inner)?.[1] ?? '';
      const buttons = ['SAR', ...list.map(([code]) => code)].map((code) => button(code, className)).join('\n  ');
      return `${start.replace(/data-rates=("[^"]*"|'[^']*')/, `data-rates="${rates}"`)}\n  ${buttons}\n${end}`;
    },
  );
  if (found || !list.length) return out;
  const added = `<div class="dsb-currency" data-currency data-rates="${rates}" role="group" aria-label="${CURRENCY_WORDS[lang]}">${[
    'SAR',
    ...list.map(([code]) => code),
  ]
    .map((code) => button(code))
    .join('')}</div>`;
  return out.replace('</body>', `${added}</body>`);
}

export const currencyCss = (config: SiteConfig): string =>
  offered(config).length
    ? `.dsb-currency{position:fixed;inset-block-end:1rem;inset-inline-start:1rem;z-index:40;display:flex;gap:2px;padding:4px;border-radius:999px;background:#14171d;box-shadow:0 6px 24px rgb(0 0 0/.25);max-width:calc(100vw - 7rem);overflow-x:auto}
.dsb-currency button{border:0;border-radius:999px;background:none;color:#fff;font:600 12px/1 system-ui,sans-serif;padding:8px 10px;cursor:pointer}
.dsb-currency button[aria-pressed=true]{background:#fff;color:#14171d}
.dsb-currency button:focus-visible{outline:2px solid #fff;outline-offset:-3px}
@media print{.dsb-currency{display:none}}`
    : '';

/* ------------------------------------------------------------------ page addresses */

const renamed = (config: SiteConfig): [string, string][] =>
  Object.entries(config.permalinks ?? {}).filter(([base, slug]) => base !== slug) as [string, string][];

/** A page's address on the site ("properties/x/" → "listings/x/"). */
export function publicPath(config: SiteConfig, path: string): string {
  const [first = '', ...rest] = path.split('/');
  const to = renamed(config).find(([base]) => base === first)?.[1];
  return to ? [to, ...rest].join('/') : path;
}

/** Page files under their new folders, with every link, sitemap entry and data block that names them. */
export function applyPermalinks<T extends { path: string; content: string | Buffer }>(
  files: T[],
  config: SiteConfig,
): T[] {
  const map = new Map(renamed(config));
  if (!map.size) return files;
  const link = new RegExp(`/(en|ar)/(${[...map.keys()].join('|')})(?=["'/?#&<\\s]|$)`, 'g');
  return files.map((file) => {
    if (!/\.(html|xml)$/.test(file.path)) return file;
    const [lang, ...rest] = file.path.split('/');
    const path = lang === 'en' || lang === 'ar' ? `${lang}/${publicPath(config, rest.join('/'))}` : file.path;
    const content = String(file.content).replace(link, (_, l: string, base: string) => `/${l}/${map.get(base)}`);
    return { ...file, path, content };
  });
}

/** Old folder → new folder, for the host's redirects. */
export const permalinkRedirects = (config: SiteConfig): { from: string; to: string }[] =>
  renamed(config).map(([from, to]) => ({ from, to }));
