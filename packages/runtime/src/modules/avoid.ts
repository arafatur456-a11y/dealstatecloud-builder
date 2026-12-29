import { all } from '../core';

/**
 * A floating button that never covers what it should not: <a data-avoid="form, [data-keep-clear]">. While its
 * place on the screen meets a visible element that matches the selector (with a small margin), it steps aside:
 * class "is-avoiding" (the design fades it out) and `inert`, so it can't be clicked or focused by accident.
 */
const MARGIN = 12;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function overlaps(a: Box, b: Box, margin = MARGIN): boolean {
  return (
    a.left - margin < b.right && a.right + margin > b.left && a.top - margin < b.bottom && a.bottom + margin > b.top
  );
}

export function initAvoid(root: ParentNode = document, win: Window = window): void {
  for (const el of all('[data-avoid]', root)) {
    if (el.dataset.avoidReady || !el.dataset.avoid) continue;
    el.dataset.avoidReady = '1';
    const selector = el.dataset.avoid;
    let frame = 0;
    const check = () => {
      frame = 0;
      const own = el.getBoundingClientRect();
      const hit = all(selector, win.document).some((other) => {
        if (other.contains(el) || el.contains(other)) return false;
        const box = other.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && overlaps(own, box);
      });
      el.classList.toggle('is-avoiding', hit);
      el.toggleAttribute('inert', hit);
    };
    const queue = () => {
      if (!frame) frame = win.requestAnimationFrame(check);
    };
    win.addEventListener('scroll', queue, { passive: true });
    win.addEventListener('resize', queue, { passive: true });
    // Content that grows or shrinks (an opened answer, a filtered list) moves forms without a scroll.
    if ('ResizeObserver' in win) new ResizeObserver(queue).observe(win.document.body);
    check();
  }
}
