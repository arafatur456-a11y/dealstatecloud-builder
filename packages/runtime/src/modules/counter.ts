import { all, formatNumber, prefersReducedMotion, type PageContext } from '../core';

/**
 * Count-up figures: <span data-count-to="3400">3,400</span>. The final value is rendered in the HTML
 * (for no-JS and SEO); the animation starts from zero when the figure comes into view.
 */
export function initCounters(ctx: PageContext, win: Window = window): void {
  const figures = all('[data-count-to]', win.document);
  if (!figures.length || prefersReducedMotion(win) || !('IntersectionObserver' in win)) return;
  const run = (el: HTMLElement) => {
    const target = Number(el.dataset.countTo);
    if (!Number.isFinite(target)) return;
    const duration = 1400;
    const start = win.performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatNumber(Math.round(target * eased), ctx);
      if (progress < 1) win.requestAnimationFrame(step);
    };
    el.textContent = formatNumber(0, ctx);
    win.requestAnimationFrame(step);
  };
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          run(entry.target as HTMLElement);
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.4 },
  );
  figures.forEach((el) => observer.observe(el));
}
