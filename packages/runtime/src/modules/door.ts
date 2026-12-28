import { all, clamp, prefersReducedMotion } from '../core';

/**
 * Scroll door reveal: <section data-door data-door-speed="1"> taller than the screen, holding a sticky stage.
 * While the section scrolls past, the runtime writes its progress (0 closed … 1 open) to the CSS variable
 * --door on the section; the stylesheet moves the panels outward with it (mirrored by the page direction) and
 * fades the closing words in near the end. data-door-speed > 1 opens the door sooner. The section gets
 * .is-open from 75%. With reduced motion, or data-door-open, it is open from the start; with data-door-preview it is
 * open only inside a page editor (Elementor's preview, or the builder's preview frame) so its words can be edited.
 * Without the runtime the stylesheet shows it open too, so nothing is hidden behind it.
 */
export function doorProgress(top: number, height: number, viewport: number, speed = 1): number {
  const travel = height - viewport;
  if (travel <= 0) return 1;
  return clamp((-top / travel) * speed, 0, 1);
}

/** In a page editor: Elementor's preview, or any page shown inside a frame (the builder's live preview). */
export function inEditor(win: Window): boolean {
  if (win.document.body?.classList.contains('elementor-editor-active')) return true;
  if (/[?&]elementor-preview=/.test(win.location.search)) return true;
  try {
    return win.self !== win.top;
  } catch {
    return true;
  }
}

export function initDoors(root: ParentNode = document, win: Window = window): void {
  const doors = all('[data-door]', root).filter((el) => !el.dataset.doorReady);
  if (!doors.length) return;
  const set = (door: HTMLElement, progress: number) => {
    door.style.setProperty('--door', progress.toFixed(4));
    door.classList.toggle('is-open', progress >= 0.75);
  };
  const live: HTMLElement[] = [];
  for (const door of doors) {
    door.dataset.doorReady = '1';
    door.classList.add('is-live');
    const preview = door.hasAttribute('data-door-preview') && inEditor(win);
    if (prefersReducedMotion(win) || door.hasAttribute('data-door-open') || preview) set(door, 1);
    else live.push(door);
  }
  if (!live.length) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    for (const door of live) {
      const rect = door.getBoundingClientRect();
      const speed = Number(door.dataset.doorSpeed) || 1;
      set(door, doorProgress(rect.top, rect.height, win.innerHeight, speed));
    }
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule);
  update();
}
