import { all, clamp, hasFinePointer, prefersReducedMotion } from '../core';

/**
 * Magnetic buttons: [data-magnetic] leans a few pixels toward the pointer while it is over it. Sets --mag-x and
 * --mag-y; the CSS applies the translate. Only with a precise pointer and never with reduced motion.
 */
export function initMagnetic(root: ParentNode = document, win: Window = window): void {
  if (prefersReducedMotion(win) || !hasFinePointer(win)) return;
  for (const el of all('[data-magnetic]', root)) {
    if (el.dataset.magneticReady) continue;
    el.dataset.magneticReady = '1';
    const strength = clamp(Number(el.dataset.magnetic || 8), 2, 16);
    let frame = 0;
    el.addEventListener('pointermove', (event) => {
      const rect = el.getBoundingClientRect();
      const x = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
      const y = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        el.style.setProperty('--mag-x', `${(x * strength).toFixed(1)}px`);
        el.style.setProperty('--mag-y', `${(y * strength).toFixed(1)}px`);
      });
    });
    el.addEventListener('pointerleave', () => {
      win.cancelAnimationFrame(frame);
      el.style.setProperty('--mag-x', '0px');
      el.style.setProperty('--mag-y', '0px');
    });
  }
}
