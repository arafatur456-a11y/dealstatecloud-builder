import { afterEach, describe, expect, it } from 'vitest';
import { initValuator, valuation } from '../src/modules/calculators';
import { initHeader } from '../src/modules/header';
import { initLanguage } from '../src/modules/language';

const ctx = { lang: 'en', dir: 'ltr', digits: 'latn', strings: {} } as const;

describe('valuation estimate', () => {
  it('adjusts the district rate for type and finish and rounds the range', () => {
    // 10,000 SAR/m² × villa 1 × luxury 1.2 × 450 m² = 5.4 M, ± 8%
    expect(valuation({ rate: 10000, type: 'villa', finish: 'luxury', area: 450, spread: 8, purpose: 'sale' })).toEqual({
      min: 4_970_000,
      max: 5_830_000,
      perM2: 12000,
      confident: true,
    });
  });

  it('ignores the finish for land, rounds rent to 1,000 and widens the range for unusual sizes', () => {
    const land = valuation({ rate: 8000, type: 'land', finish: 'luxury', area: 600, spread: 10, purpose: 'sale' })!;
    expect(land.perM2).toBe(4400);
    const rent = valuation({
      rate: 550,
      type: 'apartment',
      finish: 'standard',
      area: 900,
      spread: 10,
      purpose: 'rent',
    })!;
    expect(rent.confident).toBe(false);
    expect(rent.min % 1000).toBe(0);
    // 550 × 0.92 × 900 = 455,400; ±16% → 383,000 – 528,000
    expect([rent.min, rent.max]).toEqual([383_000, 528_000]);
  });

  it('gives nothing without a rate or an area', () => {
    expect(valuation({ rate: 0, type: 'villa', finish: 'standard', area: 300, spread: 8, purpose: 'sale' })).toBeNull();
    expect(
      valuation({ rate: 9000, type: 'villa', finish: 'standard', area: 0, spread: 8, purpose: 'sale' }),
    ).toBeNull();
  });
});

describe('valuation calculator', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('builds cities from the districts, filters them, shows the range and writes it into the lead', () => {
    document.body.innerHTML = `
      <div data-valuator data-spread="8">
        <select data-calc="city"></select>
        <select data-calc="district">
          <option value="Hittin" data-city="Riyadh" data-sale="10000" data-rent="600">Hittin</option>
          <option value="Obhur" data-city="Jeddah" data-sale="7000" data-rent="450">Obhur</option>
        </select>
        <select data-calc="type"><option value="villa">Villa</option><option value="land">Land</option></select>
        <label data-area-label data-built="Built area" data-plot="Plot area">Built area</label>
        <input data-calc="area" value="450">
        <select data-calc="finish"><option value="standard">Standard</option><option value="luxury">Luxury</option></select>
        <label><input type="radio" name="p" value="sale" data-calc="purpose" checked> Sale</label>
        <label><input type="radio" name="p" value="rent" data-calc="purpose"> Annual rent</label>
        <p data-out="label" data-sale="Estimated value" data-rent="Estimated annual rent"></p>
        <bdi data-out="min"></bdi><bdi data-out="max"></bdi><bdi data-out="rate"></bdi>
        <dd data-out="confidence" data-high="Good" data-low="Indicative"></dd>
        <form><div class="field"><textarea name="details"></textarea></div></form>
      </div>`;
    initValuator(ctx);
    const $ = <T extends Element>(s: string) => document.querySelector<T>(s)!;
    const city = $<HTMLSelectElement>('[data-calc="city"]');
    expect(Array.from(city.options).map((o) => o.value)).toEqual(['Riyadh', 'Jeddah']);
    expect(Array.from($<HTMLSelectElement>('[data-calc="district"]').options).map((o) => o.value)).toEqual(['Hittin']);
    expect($('[data-out="min"]').textContent).toMatch(/4,140,000/);
    expect($('[data-out="max"]').textContent).toMatch(/4,860,000/);
    expect($('[data-out="confidence"]').textContent).toBe('Good');
    expect($<HTMLElement>('.field').hidden).toBe(true);
    expect($<HTMLTextAreaElement>('textarea').value).toMatch(
      /Riyadh · Hittin · Villa · 450 m² · Standard · Sale\n.*4,140,000/,
    );

    city.value = 'Jeddah';
    city.dispatchEvent(new Event('change', { bubbles: true }));
    const type = $<HTMLSelectElement>('[data-calc="type"]');
    type.value = 'land';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    const rent = $<HTMLInputElement>('[value="rent"]');
    rent.click();
    expect($('[data-area-label]').textContent).toBe('Plot area');
    expect($<HTMLSelectElement>('[data-calc="finish"]').disabled).toBe(true);
    expect($('[data-out="label"]').textContent).toBe('Estimated annual rent');
    expect($<HTMLTextAreaElement>('textarea').value).toMatch(/^Jeddah · Obhur · Land · 450 m² · Annual rent/);
  });
});

describe('menu and language links', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
  });

  it('marks Buy or Rent as current from the listings filter, and the language switch keeps it', () => {
    history.replaceState(null, '', '/en/properties/?purpose=rent');
    document.body.innerHTML = `
      <a href="/en/properties/?purpose=sale" data-nav-query="purpose=sale">Buy</a>
      <a href="/en/properties/?purpose=rent" data-nav-query="purpose=rent">Rent</a>
      <a data-lang-switch hreflang="ar" href="/ar/properties/">AR</a>`;
    initHeader();
    initLanguage();
    const [buy, rent, ar] = Array.from(document.querySelectorAll('a'));
    expect(buy!.hasAttribute('aria-current')).toBe(false);
    expect(rent!.getAttribute('aria-current')).toBe('page');
    ar!.addEventListener('click', (e) => e.preventDefault());
    ar!.click();
    expect(new URL(ar!.href).pathname + new URL(ar!.href).search).toBe('/ar/properties/?purpose=rent');
  });
});
