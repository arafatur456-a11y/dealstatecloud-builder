import { all, formatNumber, prefersReducedMotion, type PageContext } from '../core';

/**
 * Count-up figures: <span data-count-to="3400">3,400</span> (decimals count too: data-count-to="4.9"). The final value is rendered in the HTML
 * (for no-JS and SEO); the animation starts from zero when the figure comes into view.
 */
export function initCounters(ctx: PageContext, win: Window = window): void {
  const figures = all('[data-count-to]', win.document);
  if (!figures.length || prefersReducedMotion(win) || !('IntersectionObserver' in win)) return;
  const run = (el: HTMLElement) => {
    const raw = el.dataset.countTo ?? '';
    const target = Number(raw);
    if (!Number.isFinite(target)) return;
    // 3.2 counts in tenths; 480 in whole numbers.
    const decimals = Math.min(2, raw.split('.')[1]?.length ?? 0);
    const scale = 10 ** decimals;
    const duration = 1400;
    const start = win.performance.now();
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = formatNumber(Math.round(target * eased * scale) / scale, ctx, decimals);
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
