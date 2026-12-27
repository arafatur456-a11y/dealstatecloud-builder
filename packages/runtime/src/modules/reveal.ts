import { all, prefersReducedMotion } from '../core';

/**
 * Scroll reveal: [data-reveal] elements get .is-visible when they enter the viewport.
 * CSS hides them only under html.js, so content is never lost without JavaScript.
 * data-reveal-delay="120" staggers an item (milliseconds). A design can also stagger siblings that come into
 * view together by setting --reveal-stagger (e.g. 100ms) in its CSS: each one waits that much longer than the
 * one before it. The delay is removed once shown, so hover transitions are not held back.
 */
export function initReveal(win: Window = window): void {
  const items = all('[data-reveal]', win.document);
  if (!items.length) return;
  const show = (el: HTMLElement) => el.classList.add('is-visible');
  if (prefersReducedMotion(win) || !('IntersectionObserver' in win)) {
    items.forEach(show);
    return;
  }
  const stepOf = (parent: Element | null) =>
    parent ? Number.parseFloat(win.getComputedStyle(parent).getPropertyValue('--reveal-stagger')) || 0 : 0;
  const observer = new IntersectionObserver(
    (entries) => {
      const order = new Map<Element | null, number>();
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        const parent = el.parentElement;
        const index = order.get(parent) ?? 0;
        order.set(parent, index + 1);
        const delay = el.dataset.revealDelay !== undefined ? Number(el.dataset.revealDelay) : index * stepOf(parent);
        if (delay > 0) {
          el.style.transitionDelay = `${Math.min(delay, 1200)}ms`;
          el.addEventListener('transitionend', () => el.style.removeProperty('transition-delay'), { once: true });
        }
        show(el);
        observer.unobserve(el);
      }
    },
    // Any visible pixel above the bottom 8% of the screen counts: a ratio threshold could never be reached by an
    // element many screens tall, which would then stay hidden.
    { rootMargin: '0px 0px -8% 0px', threshold: 0 },
  );
  items.forEach((el) => observer.observe(el));
}
