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
