/**
 * Shared helpers for every runtime module. The page tells the runtime everything through attributes
 * rendered by the template (lang, dir, data-digits) and one JSON block of UI strings (#dsb-i18n).
 */

export type Lang = 'en' | 'ar';
export type Digits = 'latn' | 'arab';

export interface PageContext {
  lang: Lang;
  dir: 'ltr' | 'rtl';
  digits: Digits;
  strings: Record<string, string>;
}

export function pageContext(doc: Document = document): PageContext {
  const root = doc.documentElement;
  const lang: Lang = root.lang === 'ar' ? 'ar' : 'en';
  let strings: Record<string, string> = {};
  const block = doc.getElementById('dsb-i18n');
  if (block?.textContent) {
    try {
      strings = JSON.parse(block.textContent) as Record<string, string>;
    } catch {
      strings = {};
    }
  }
  return {
    lang,
    dir: root.dir === 'rtl' ? 'rtl' : 'ltr',
    digits: lang === 'ar' && root.dataset.digits === 'arab' ? 'arab' : 'latn',
    strings,
  };
}

/** A UI string with {placeholders} filled in; falls back to the key so a missing string is visible, not blank. */
export function t(ctx: PageContext, key: string, params: Record<string, string | number> = {}): string {
  const template = ctx.strings[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`));
}

function locale(ctx: Pick<PageContext, 'lang' | 'digits'>): string {
  return `${ctx.lang === 'ar' ? 'ar-SA' : 'en-SA'}-u-nu-${ctx.digits}`;
}

export function formatNumber(
  value: number,
  ctx: Pick<PageContext, 'lang' | 'digits'>,
  maximumFractionDigits = 0,
): string {
  return new Intl.NumberFormat(locale(ctx), { maximumFractionDigits }).format(value);
}

export function formatCurrency(value: number, ctx: Pick<PageContext, 'lang' | 'digits'>): string {
  return new Intl.NumberFormat(locale(ctx), { style: 'currency', currency: 'SAR', maximumFractionDigits: 0 }).format(
    value,
  );
}

/** Reads a number typed by a visitor, accepting Arabic-Indic digits and thousands separators. */
export function parseNumber(input: string): number {
  const normalized = input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u066B]/g, '.')
    .replace(/[^\d.-]/g, '');
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : 0;
}

/** Visitor asked for less motion, or the site owner chose reduced / no motion (class on <html>). */
export function prefersReducedMotion(win: Window = window): boolean {
  const classes = win.document?.documentElement.classList;
  if (classes?.contains('motion-reduced') || classes?.contains('motion-none')) return true;
  return win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/** Precise pointer that can hover (desktop mouse or trackpad): where tilt effects make sense. */
export function hasFinePointer(win: Window = window): boolean {
  return win.matchMedia?.('(hover: hover) and (pointer: fine)').matches ?? false;
}

export function all<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** Reads a JSON <script type="application/json"> inside an element. */
export function readJson<T>(root: Element, selector = 'script[type="application/json"]'): T | null {
  const block = root.querySelector(selector);
  if (!block?.textContent) return null;
  try {
    return JSON.parse(block.textContent) as T;
  } catch {
    return null;
  }
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
