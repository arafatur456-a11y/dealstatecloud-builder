import { describe, expect, it } from 'vitest';
import { initHeader } from '../src/modules/header';
import { initLightbox } from '../src/modules/lightbox';
import { initMasterplans } from '../src/modules/masterplan';

describe('masterplan', () => {
  const html = `
    <div data-masterplan>
      <button data-mp-filter="all" aria-pressed="true"></button><button data-mp-filter="available"></button>
      <svg><polygon data-unit="A-101" data-status="available" data-label="A-101 · 2BR"></polygon>
           <polygon data-unit="T-01" data-status="sold" data-label="T-01 · Sold"></polygon></svg>
      <div data-mp-panel><p data-mp-label></p><a data-mp-action href="#register">Register</a></div>
    </div>`;

  it('makes units keyboard accessible and shows their details', () => {
    document.body.innerHTML = html;
    initMasterplans();
    const [available, sold] = Array.from(document.querySelectorAll<SVGElement>('[data-unit]'));
    expect(available!.getAttribute('tabindex')).toBe('0');
    expect(available!.getAttribute('aria-label')).toBe('A-101 · 2BR');
    available!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(document.querySelector('[data-mp-label]')!.textContent).toBe('A-101 · 2BR');
    const action = document.querySelector<HTMLAnchorElement>('[data-mp-action]')!;
    expect(JSON.parse(action.dataset.prefill!)).toEqual({ unit: 'A-101' });
    sold!.dispatchEvent(new Event('click'));
    expect(action.hidden).toBe(true);
  });

  it('dims units that do not match the legend filter', () => {
    document.body.innerHTML = html;
    initMasterplans();
    document.querySelector<HTMLButtonElement>('[data-mp-filter="available"]')!.click();
    const [available, sold] = Array.from(document.querySelectorAll('[data-unit]'));
    expect(available!.classList.contains('is-dimmed')).toBe(false);
    expect(sold!.classList.contains('is-dimmed')).toBe(true);
  });
});

describe('mobile menu', () => {
  it('opens, closes on Escape and returns focus', () => {
    document.body.innerHTML = `<header data-header><button data-nav-toggle aria-controls="nav" aria-expanded="false"></button>
      <nav id="nav"><a href="#a">A</a></nav></header>`;
    initHeader();
    const toggle = document.querySelector<HTMLButtonElement>('[data-nav-toggle]')!;
    toggle.click();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('nav')!.classList.contains('is-open')).toBe(true);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('lightbox', () => {
  it('opens the clicked image and moves in reading direction (RTL: ← is next)', () => {
    document.body.innerHTML = `
      <a data-lightbox="g" href="https://x.example/1.jpg" data-caption="One"><img alt="1"></a>
      <a data-lightbox="g" href="https://x.example/2.jpg" data-caption="Two"><img alt="2"></a>`;
    initLightbox({ lang: 'ar', dir: 'rtl', digits: 'latn', strings: {} });
    document.querySelector<HTMLAnchorElement>('a')!.click();
    const dialog = document.querySelector('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('figcaption')!.textContent).toBe('One');
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(dialog.querySelector('figcaption')!.textContent).toBe('Two');
    expect(dialog.querySelector('.lightbox__count')!.textContent).toBe('2 / 2');
  });
});

describe('listings', () => {
  const html = `
    <div data-listings>
      <form data-filters>
        <select name="purpose"><option value=""></option><option value="sale"></option><option value="rent"></option></select>
        <select name="beds"><option value=""></option><option value="3"></option></select>
        <select name="sort"><option value=""></option><option value="price_asc"></option></select>
      </form>
      <p data-results-count></p>
      <ul data-results>
        <li data-item data-purpose="sale" data-beds="4" data-price="3000000" id="a">Villa</li>
        <li data-item data-purpose="rent" data-beds="2" data-price="90000" id="b">Flat</li>
        <li data-item data-purpose="sale" data-beds="3" data-price="1200000" id="c">Duplex</li>
      </ul>
      <p data-empty hidden></p>
    </div>`;
  const ctx = {
    lang: 'en' as const,
    dir: 'ltr' as const,
    digits: 'latn' as const,
    strings: { 'listings.count': '{count} properties', 'listings.one': '1 property' },
  };
  const visible = () =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-item]'))
      .filter((el) => !el.hidden)
      .map((el) => el.id);

  it('starts from the address, filters, sorts and writes the filters back', async () => {
    const { initListings } = await import('../src/modules/listings');
    document.body.innerHTML = html;
    window.history.replaceState(null, '', '/en/properties/?purpose=sale');
    initListings(ctx);
    expect(visible()).toEqual(['a', 'c']);
    expect(document.querySelector('[data-results-count]')!.textContent).toBe('2 properties');
    const form = document.querySelector('form')!;
    (form.elements.namedItem('sort') as HTMLSelectElement).value = 'price_asc';
    (form.elements.namedItem('beds') as HTMLSelectElement).value = '3';
    form.dispatchEvent(new Event('change'));
    expect(visible()).toEqual(['c', 'a']);
    expect(window.location.search).toBe('?purpose=sale&beds=3&sort=price_asc');
    (form.elements.namedItem('purpose') as HTMLSelectElement).value = 'rent';
    form.dispatchEvent(new Event('change'));
    expect(visible()).toEqual([]);
    expect(document.querySelector<HTMLElement>('[data-empty]')!.hidden).toBe(false);
  });

  it('loads a map only when asked', async () => {
    const { initMaps } = await import('../src/modules/listings');
    document.body.innerHTML =
      '<div data-map data-src="https://maps.example/embed" data-title="Map"><div class="actions"><button data-map-load></button></div></div>';
    initMaps();
    expect(document.querySelector('iframe')).toBeNull();
    document.querySelector('button')!.click();
    const frame = document.querySelector('iframe')!;
    expect(frame.getAttribute('src')).toBe('https://maps.example/embed');
    // The frame sits on the map box, not inside the button's wrapper (which is hidden once loaded).
    expect(frame.parentElement).toBe(document.querySelector('[data-map]'));
    expect(document.querySelector('[data-map]')!.classList.contains('is-loaded')).toBe(true);
  });
});

describe('listings matches: area and feature', () => {
  it('keeps listings at least the floor area and with the feature', async () => {
    const { matches } = await import('../src/modules/listings');
    const item = {
      purpose: 'sale',
      type: 'villa',
      city: 'Jeddah',
      beds: 4,
      price: 3_000_000,
      area: 420,
      features: ['sea_view', 'pool'],
      order: 0,
      text: 'villa',
    };
    const base = { purpose: '', type: '', city: '', beds: 0, price: 0, q: '' };
    expect(matches(item, { ...base, area: 400 })).toBe(true);
    expect(matches(item, { ...base, area: 500 })).toBe(false);
    expect(matches(item, { ...base, feature: 'sea_view' })).toBe(true);
    expect(matches(item, { ...base, feature: 'garden' })).toBe(false);
    expect(matches({ ...item, features: undefined }, { ...base, feature: 'pool' })).toBe(false);
  });
});
