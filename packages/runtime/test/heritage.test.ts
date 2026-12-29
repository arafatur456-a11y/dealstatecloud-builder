import { beforeEach, describe, expect, it } from 'vitest';
import { initAvoid, overlaps } from '../src/modules/avoid';
import { initListings } from '../src/modules/listings';
import { pageContext } from '../src/core';

const box = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect;

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('a floating button that keeps clear of forms', () => {
  it('knows when two boxes meet, with a margin', () => {
    expect(overlaps(box(0, 0, 50, 50), box(40, 40, 50, 50))).toBe(true);
    expect(overlaps(box(0, 0, 50, 50), box(55, 0, 50, 50))).toBe(true);
    expect(overlaps(box(0, 0, 50, 50), box(80, 0, 50, 50))).toBe(false);
  });

  it('steps aside over a form and comes back after it', async () => {
    document.body.innerHTML = '<form></form><a data-avoid="form" href="#">WhatsApp</a>';
    const form = document.querySelector('form')!;
    const button = document.querySelector<HTMLElement>('a')!;
    button.getBoundingClientRect = () => box(300, 700, 56, 56);
    form.getBoundingClientRect = () => box(0, 500, 390, 400);
    initAvoid();
    expect(button.classList.contains('is-avoiding')).toBe(true);
    expect(button.hasAttribute('inert')).toBe(true);
    form.getBoundingClientRect = () => box(0, -500, 390, 400);
    window.dispatchEvent(new Event('scroll'));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(button.classList.contains('is-avoiding')).toBe(false);
    expect(button.hasAttribute('inert')).toBe(false);
  });
});

describe('the bathrooms filter', () => {
  it('keeps homes with at least that many bathrooms', () => {
    document.body.innerHTML = `<div data-listings><form data-filters><select name="baths"><option value=""></option><option value="4">4+</option></select></form>
      <p data-results-count></p><ul data-results><li data-item data-baths="2" data-beds="2"></li><li data-item data-baths="5" data-beds="5"></li></ul><p data-empty hidden></p></div>`;
    initListings(pageContext());
    const select = document.querySelector('select')!;
    select.value = '4';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    select.dispatchEvent(new Event('input', { bubbles: true }));
    expect([...document.querySelectorAll<HTMLElement>('[data-item]')].map((li) => li.hidden)).toEqual([true, false]);
  });
});
