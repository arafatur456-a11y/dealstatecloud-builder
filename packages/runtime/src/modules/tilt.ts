import { all, clamp, hasFinePointer, prefersReducedMotion } from '../core';

/**
 * 3D perspective tilt for cards: [data-tilt] (optional data-tilt-max in degrees, default 6).
 * Sets --tilt-x / --tilt-y / --glare-x / --glare-y; the CSS applies the transform so the effect
 * stays on the compositor. Only on devices with a precise pointer, never with reduced motion.
 */
export function initTilt(win: Window = window): void {
  if (prefersReducedMotion(win) || !hasFinePointer(win)) return;
  for (const card of all('[data-tilt]', win.document)) {
    const max = clamp(Number(card.dataset.tiltMax ?? 6), 1, 15);
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      const rect = card.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      win.cancelAnimationFrame(frame);
      frame = win.requestAnimationFrame(() => {
        card.style.setProperty('--tilt-x', `${(-y * max * 2).toFixed(2)}deg`);
        card.style.setProperty('--tilt-y', `${(x * max * 2).toFixed(2)}deg`);
        card.style.setProperty('--glare-x', `${((x + 0.5) * 100).toFixed(1)}%`);
        card.style.setProperty('--glare-y', `${((y + 0.5) * 100).toFixed(1)}%`);
      });
    };
    card.addEventListener('pointerenter', () => card.classList.add('is-tilting'));
    card.addEventListener('pointermove', onMove);
    card.addEventListener('pointerleave', () => {
      win.cancelAnimationFrame(frame);
      card.classList.remove('is-tilting');
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
    });
  }
}
