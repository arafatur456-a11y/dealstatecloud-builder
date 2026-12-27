import { afterEach, describe, expect, it, vi } from 'vitest';
import { initReveal } from '../src/modules/reveal';

/** An IntersectionObserver that reports every observed element as on screen, in one batch. */
function observeAllAtOnce() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private targets: Element[] = [];
      constructor(private cb: (entries: { isIntersecting: boolean; target: Element }[]) => void) {
        queueMicrotask(() => this.cb(this.targets.map((target) => ({ isIntersecting: true, target }))));
      }
      observe(el: Element) {
        this.targets.push(el);
      }
      unobserve() {}
    },
  );
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('scroll reveal', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
  });

  it('staggers siblings that come into view together by the design’s --reveal-stagger', async () => {
    observeAllAtOnce();
    document.body.innerHTML = `
      <ul id="grid" style="--reveal-stagger: 100ms">
        <li data-reveal>a</li><li data-reveal>b</li><li data-reveal>c</li>
      </ul>
      <h2 data-reveal>alone</h2>`;
    initReveal();
    await flush();
    const items = [...document.querySelectorAll<HTMLElement>('#grid [data-reveal]')];
    expect(items.every((el) => el.classList.contains('is-visible'))).toBe(true);
    expect(items.map((el) => el.style.transitionDelay)).toEqual(['', '100ms', '200ms']);
    expect(document.querySelector<HTMLElement>('h2')!.style.transitionDelay).toBe('');
  });

  it('keeps an explicit data-reveal-delay, and drops the delay once shown so hovers are not held back', async () => {
    observeAllAtOnce();
    document.body.innerHTML = `<div style="--reveal-stagger: 100ms"><p data-reveal>a</p><p data-reveal data-reveal-delay="350">b</p></div>`;
    initReveal();
    await flush();
    const b = document.querySelectorAll<HTMLElement>('[data-reveal]')[1]!;
    expect(b.style.transitionDelay).toBe('350ms');
    b.dispatchEvent(new Event('transitionend'));
    expect(b.style.transitionDelay).toBe('');
  });

  it('has no stagger where the design sets none', async () => {
    observeAllAtOnce();
    document.body.innerHTML = `<ul><li data-reveal>a</li><li data-reveal>b</li></ul>`;
    initReveal();
    await flush();
    expect([...document.querySelectorAll<HTMLElement>('[data-reveal]')].map((el) => el.style.transitionDelay)).toEqual([
      '',
      '',
    ]);
  });

  it('shows everything at once with reduced motion', () => {
    observeAllAtOnce();
    document.documentElement.classList.add('motion-reduced');
    document.body.innerHTML = `<div style="--reveal-stagger: 100ms"><p data-reveal>a</p><p data-reveal>b</p></div>`;
    initReveal();
    document.documentElement.classList.remove('motion-reduced');
    const els = [...document.querySelectorAll<HTMLElement>('[data-reveal]')];
    expect(els.every((el) => el.classList.contains('is-visible') && !el.style.transitionDelay)).toBe(true);
  });
});

describe('scroll reveal threshold', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reveals on the first visible pixel, so an element many screens tall is not left hidden', () => {
    let options: IntersectionObserverInit | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(_cb: unknown, opts: IntersectionObserverInit) {
          options = opts;
        }
        observe() {}
        unobserve() {}
      },
    );
    document.body.innerHTML = '<div data-reveal>tall</div>';
    initReveal();
    expect(options?.threshold).toBe(0);
    document.body.innerHTML = '';
  });
});
