import { beforeEach, describe, expect, it } from 'vitest';
import { convert, formatIn, initCurrency } from '../src/modules/currency';
import { doorProgress, inEditor, initDoors } from '../src/modules/door';
import { initFavourites, toggled } from '../src/modules/favourites';
import { initRoutes, initToggles, routePath } from '../src/modules/toggle';

const ctx = { lang: 'en' as const, dir: 'ltr' as const, digits: 'latn' as const, strings: {} };

beforeEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  document.documentElement.className = '';
});

describe('door', () => {
  it('opens with scroll progress, faster with a higher speed', () => {
    expect(doorProgress(0, 2200, 1000)).toBe(0);
    expect(doorProgress(-600, 2200, 1000)).toBe(0.5);
    expect(doorProgress(-1200, 2200, 1000)).toBe(1);
    expect(doorProgress(-5000, 2200, 1000)).toBe(1);
    expect(doorProgress(200, 2200, 1000)).toBe(0);
    expect(doorProgress(-300, 2200, 1000, 2)).toBe(0.5);
    expect(doorProgress(0, 800, 1000)).toBe(1);
  });
  it('is open at once for a page editor preview', () => {
    document.body.innerHTML = '<section data-door data-door-open></section>';
    initDoors();
    const door = document.querySelector<HTMLElement>('[data-door]')!;
    expect(door.style.getPropertyValue('--door')).toBe('1.0000');
    expect(door.classList.contains('is-open')).toBe(true);
  });
  it('is open at once with reduced motion', () => {
    document.documentElement.classList.add('motion-reduced');
    document.body.innerHTML = '<section data-door></section>';
    initDoors();
    expect(document.querySelector<HTMLElement>('[data-door]')!.classList.contains('is-open')).toBe(true);
  });
});

describe('currency', () => {
  it('converts at fixed rates and refuses unknown ones', () => {
    expect(convert(1000, 'SAR', {})).toBe(1000);
    expect(convert(1000, 'USD', { USD: 0.25 })).toBe(250);
    expect(convert(1000, 'GBP', { USD: 0.25 })).toBeNull();
    expect(formatIn(1_234_567, 'USD', ctx)).toBe('$1,235,000');
  });
  it('switches prices, keeps the choice and brings SAR text back', () => {
    document.body.innerHTML = `<div data-currency data-rates='{"USD":0.25,"EUR":0.2}'>
      <button data-currency-set="SAR"></button><button data-currency-set="USD"></button></div>
      <bdi data-price-sar="4000000">SAR 4,000,000</bdi>`;
    initCurrency(ctx);
    const price = document.querySelector('bdi')!;
    document.querySelector<HTMLButtonElement>('[data-currency-set="USD"]')!.click();
    expect(price.textContent).toBe('≈ $1,000,000');
    expect(localStorage.getItem('dsb:currency')).toBe('USD');
    expect(document.querySelector('[data-currency-set="USD"]')!.getAttribute('aria-pressed')).toBe('true');
    document.querySelector<HTMLButtonElement>('[data-currency-set="SAR"]')!.click();
    expect(price.textContent).toBe('SAR 4,000,000');
  });
});

describe('favourites', () => {
  it('toggles a slug', () => {
    expect(toggled(['a'], 'b')).toEqual(['a', 'b']);
    expect(toggled(['a', 'b'], 'a')).toEqual(['b']);
  });
  it('saves hearts and shows only saved homes in the list', () => {
    document.body.innerHTML = `<button data-fav="villa" aria-pressed="false"></button><span data-fav-count hidden></span>
      <div><ul data-fav-list><li data-fav-item="villa"></li><li data-fav-item="flat"></li></ul><p data-fav-empty></p></div>`;
    initFavourites();
    const [villa, flat] = [...document.querySelectorAll<HTMLElement>('[data-fav-item]')];
    expect(villa!.hidden && flat!.hidden).toBe(true);
    expect(document.querySelector<HTMLElement>('[data-fav-empty]')!.hidden).toBe(false);
    document.querySelector<HTMLButtonElement>('[data-fav]')!.click();
    expect(JSON.parse(localStorage.getItem('dsb:favourites')!)).toEqual(['villa']);
    expect(villa!.hidden).toBe(false);
    expect(flat!.hidden).toBe(true);
    expect(document.querySelector('[data-fav-count]')!.textContent).toBe('1');
    expect(document.querySelector<HTMLElement>('[data-fav-empty]')!.hidden).toBe(true);
  });
  it('ignores broken storage', () => {
    localStorage.setItem('dsb:favourites', '{oops');
    document.body.innerHTML = '<button data-fav="x"></button>';
    initFavourites();
    expect(document.querySelector('[data-fav]')!.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('toggles', () => {
  it('sets the active side', () => {
    document.body.innerHTML =
      '<div data-toggle-group data-active="a"><button data-toggle="a"></button><button data-toggle="b"></button></div>';
    initToggles();
    document.querySelector<HTMLButtonElement>('[data-toggle="b"]')!.click();
    expect(document.querySelector<HTMLElement>('[data-toggle-group]')!.dataset.active).toBe('b');
    expect(document.querySelector('[data-toggle="b"]')!.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('toggle panels and map routes', () => {
  it('shows the first panel, then the chosen one', () => {
    document.body.innerHTML = `<div data-toggle-group data-active=""><button data-toggle="sa"></button><button data-toggle="es"></button>
      <article data-toggle-panel="sa"></article><article data-toggle-panel="es"></article></div>`;
    initToggles();
    const [sa, es] = [...document.querySelectorAll<HTMLElement>('[data-toggle-panel]')];
    expect([sa!.hidden, es!.hidden]).toEqual([false, true]);
    document.querySelector<HTMLButtonElement>('[data-toggle="es"]')!.click();
    expect([sa!.hidden, es!.hidden]).toEqual([true, false]);
  });
  it('draws a curve from the first pin to each other pin', () => {
    expect(routePath({ x: 0, y: 50 }, { x: 50, y: 50 })).toBe('M0 70 Q90 30 180 70');
    document.body.innerHTML = `<div><svg data-routes></svg><b data-pin-x="62" data-pin-y="40"></b>
      <b data-pin-x="49" data-pin-y="29"></b><b data-pin-x="78" data-pin-y="47"></b></div>`;
    initRoutes();
    expect(document.querySelectorAll('svg[data-routes] path').length).toBe(2);
  });
  it('knows when the page is in an editor', () => {
    expect(inEditor(window)).toBe(false);
    document.body.classList.add('elementor-editor-active');
    expect(inEditor(window)).toBe(true);
    document.body.classList.remove('elementor-editor-active');
  });
});
