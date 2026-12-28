import { all, type PageContext } from '../core';

/**
 * Currency switch. Prices are kept in SAR; elements <… data-price-sar="1500000"> show them. A switch
 * <div data-currency data-rates='{"USD":0.2667,"EUR":0.2450}'> holds buttons <button data-currency-set="USD">.
 * Another currency is shown converted at those fixed rates, marked approximate (≈); SAR brings the page's own
 * text back. The choice is kept (localStorage) and applied on every page; buttons show it with aria-pressed.
 */
export const CURRENCY_KEY = 'dsb:currency';

export function convert(sar: number, currency: string, rates: Record<string, number>): number | null {
  if (currency === 'SAR') return sar;
  const rate = rates[currency];
  return rate && Number.isFinite(rate) && rate > 0 ? sar * rate : null;
}

export function formatIn(value: number, currency: string, ctx: Pick<PageContext, 'lang' | 'digits'>): string {
  const locale = `${ctx.lang === 'ar' ? 'ar-SA' : 'en-SA'}-u-nu-${ctx.digits}`;
  const round = value >= 100000 ? 1000 : value >= 1000 ? 10 : 1;
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(
    Math.round(value / round) * round,
  );
}

export function initCurrency(ctx: PageContext, root: ParentNode = document, win: Window = window): void {
  const switches = all('[data-currency]', win.document);
  if (!switches.length) return;
  let rates: Record<string, number> = {};
  try {
    rates = JSON.parse(switches[0]!.dataset.rates ?? '{}') as Record<string, number>;
  } catch {
    rates = {};
  }
  const read = () => {
    try {
      return win.localStorage.getItem(CURRENCY_KEY) ?? 'SAR';
    } catch {
      return 'SAR';
    }
  };
  const apply = (currency: string) => {
    const code = currency === 'SAR' || rates[currency] ? currency : 'SAR';
    for (const button of all<HTMLButtonElement>('[data-currency-set]', win.document))
      button.setAttribute('aria-pressed', String(button.dataset.currencySet === code));
    for (const el of all('[data-price-sar]', root)) {
      if (el.dataset.priceText === undefined) el.dataset.priceText = el.textContent ?? '';
      const value = convert(Number(el.dataset.priceSar), code, rates);
      if (code === 'SAR' || value === null) el.textContent = el.dataset.priceText;
      else el.textContent = `≈ ${formatIn(value, code, ctx)}`;
    }
    win.document.documentElement.dataset.currency = code;
  };
  for (const button of all<HTMLButtonElement>('[data-currency-set]', win.document)) {
    if (button.dataset.currencyReady) continue;
    button.dataset.currencyReady = '1';
    button.addEventListener('click', () => {
      const code = button.dataset.currencySet ?? 'SAR';
      try {
        win.localStorage.setItem(CURRENCY_KEY, code);
      } catch {
        // Storage blocked: the page still switches.
      }
      apply(code);
    });
  }
  apply(read());
}
