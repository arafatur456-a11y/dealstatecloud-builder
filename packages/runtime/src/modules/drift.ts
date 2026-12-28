import { all, clamp, prefersReducedMotion } from '../core';
import { inEditor } from './door';

/**
 * Drift: <div data-drift> anywhere gets --drift from 0 (its top enters the screen) to 1 (its bottom leaves), for
 * strips that slide sideways as the page scrolls. The stylesheet moves only transforms (composited, 60fps).
 * Nothing moves with reduced motion or inside a page editor (--drift stays 0.5).
 */
export function driftProgress(top: number, height: number, viewport: number): number {
  const span = viewport + height;
  if (span <= 0) return 0.5;
  return clamp((viewport - top) / span, 0, 1);
}

export function initDrifts(root: ParentNode = document, win: Window = window): void {
  const drifts = all('[data-drift]', root).filter((el) => !el.dataset.driftReady);
  if (!drifts.length) return;
  const still = prefersReducedMotion(win) || inEditor(win);
  const moving: HTMLElement[] = [];
  for (const el of drifts) {
    el.dataset.driftReady = '1';
    el.style.setProperty('--drift', '0.5');
    if (!still) moving.push(el);
  }
  if (!moving.length) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    const vh = win.innerHeight;
    for (const el of moving) {
      const rect = el.getBoundingClientRect();
      // Off screen: leave it where it is.
      if (rect.bottom < -vh || rect.top > vh * 2) continue;
      el.style.setProperty('--drift', driftProgress(rect.top, rect.height, vh).toFixed(4));
    }
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule);
  update();
}
