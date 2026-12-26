import { afterEach, describe, expect, it, vi } from 'vitest';
import { initCarousels } from '../src/modules/carousel';
import { initLanguage } from '../src/modules/language';
import { initMenus } from '../src/modules/menu';

describe('disclosure menu (language picker)', () => {
  const html = `
    <div data-menu>
      <button data-menu-trigger aria-expanded="false" aria-controls="langs" aria-label="Language">flag</button>
      <ul id="langs" hidden>
        <li><a href="/ar/" aria-current="true">AR</a></li>
        <li><a href="/en/" data-lang-switch hreflang="en">EN</a></li>
      </ul>
    </div>
    <p id="outside">outside</p>`;

  it('opens on click and closes on a click outside', () => {
    document.body.innerHTML = html;
    initMenus();
    const trigger = document.querySelector<HTMLButtonElement>('[data-menu-trigger]')!;
    const panel = document.getElementById('langs')!;
    trigger.click();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(panel.hidden).toBe(false);
    document.getElementById('outside')!.click();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBe(true);
  });

  it('opens with ArrowDown on the first item, and Escape returns focus to the button', () => {
    document.body.innerHTML = html;
    initMenus();
    const trigger = document.querySelector<HTMLButtonElement>('[data-menu-trigger]')!;
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('AR');
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement?.textContent).toBe('EN');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('closes when an item is chosen, and the choice is remembered in storage and a cookie', () => {
    document.body.innerHTML = html;
    initMenus();
    initLanguage();
    const trigger = document.querySelector<HTMLButtonElement>('[data-menu-trigger]')!;
    trigger.click();
    const en = document.querySelector<HTMLAnchorElement>('[hreflang="en"]')!;
    en.addEventListener('click', (event) => event.preventDefault());
    en.click();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(localStorage.getItem('dsb:lang')).toBe('en');
    expect(document.cookie).toContain('NEXT_LOCALE=en');
  });
});

describe('carousel', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const html = (autoplay = '') => `
    <div data-carousel${autoplay}>
      <div data-carousel-track><article data-slide>1</article><article data-slide>2</article><article data-slide>3</article></div>
      <button data-carousel-prev>prev</button><button data-carousel-next>next</button>
      <button data-carousel-toggle aria-pressed="false">pause</button>
      <div data-carousel-dots data-label="Review"></div>
    </div>`;

  it('adds one labelled dot per slide and marks the current one', () => {
    document.body.innerHTML = html();
    initCarousels();
    const dots = Array.from(document.querySelectorAll('.carousel-dot'));
    expect(dots.map((d) => d.getAttribute('aria-label'))).toEqual(['Review 1', 'Review 2', 'Review 3']);
    expect(dots[0]!.getAttribute('aria-current')).toBe('true');
    expect(document.querySelector('[data-slide]')!.classList.contains('is-current')).toBe(true);
  });

  it('scrolls the track when the arrows are used', () => {
    document.body.innerHTML = html();
    const track = document.querySelector<HTMLElement>('[data-carousel-track]')!;
    const scrollBy = vi.fn();
    track.scrollBy = scrollBy as unknown as typeof track.scrollBy;
    initCarousels();
    document.querySelector<HTMLButtonElement>('[data-carousel-next]')!.click();
    expect(scrollBy).toHaveBeenCalledOnce();
  });

  it('hides the pause button when there is no autoplay', () => {
    document.body.innerHTML = html();
    initCarousels();
    expect(document.querySelector<HTMLButtonElement>('[data-carousel-toggle]')!.hidden).toBe(true);
  });

  it('autoplays only while not paused, and the toggle stops it', () => {
    vi.useFakeTimers();
    document.body.innerHTML = html(' data-autoplay="1000"');
    const track = document.querySelector<HTMLElement>('[data-carousel-track]')!;
    const scrollBy = vi.fn();
    track.scrollBy = scrollBy as unknown as typeof track.scrollBy;
    // On screen at once.
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private cb: (entries: { isIntersecting: boolean }[]) => void) {}
        observe() {
          this.cb([{ isIntersecting: true }]);
        }
      },
    );
    initCarousels();
    vi.advanceTimersByTime(1000);
    expect(scrollBy).toHaveBeenCalledTimes(1);
    const toggle = document.querySelector<HTMLButtonElement>('[data-carousel-toggle]')!;
    toggle.click();
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    vi.advanceTimersByTime(3000);
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it('does not set up twice when sections are refreshed', () => {
    document.body.innerHTML = html();
    initCarousels();
    initCarousels();
    expect(document.querySelectorAll('.carousel-dot')).toHaveLength(3);
  });
});
