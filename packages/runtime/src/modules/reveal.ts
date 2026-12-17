import { all, prefersReducedMotion } from '../core';

/**
 * Scroll reveal: [data-reveal] elements get .is-visible when they enter the viewport.
 * CSS hides them only under html.js, so content is never lost without JavaScript.
 * data-reveal-delay="120" staggers items (milliseconds).
 */
export function initReveal(win: Window = window): void {
  const items = all('[data-reveal]', win.document);
  if (!items.length) return;
  const show = (el: HTMLElement) => el.classList.add('is-visible');
  if (prefersReducedMotion(win) || !('IntersectionObserver' in win)) {
    items.forEach(show);
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        const delay = Number(el.dataset.revealDelay ?? 0);
        if (delay > 0) el.style.transitionDelay = `${Math.min(delay, 1200)}ms`;
        show(el);
        observer.unobserve(el);
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
  );
  items.forEach((el) => observer.observe(el));
}
