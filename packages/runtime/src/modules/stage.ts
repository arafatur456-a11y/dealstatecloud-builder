import { all, clamp, prefersReducedMotion } from '../core';
import { inEditor } from './door';

/**
 * Scroll-linked scenes, driven by CSS variables so the stylesheet moves only transforms, opacity and clip-path
 * (composited, 60fps):
 *
 * - Stage: <section data-stage> taller than the screen, holding a sticky stage. While it scrolls past, --p goes
 *   0 … 1 on the section, and data-step names the scene (1, 2 or 3 by data-stage-steps="0.3,0.65"). With reduced
 *   motion the section gets .is-static and --p stays 0 (the stylesheet shows the scenes one after another, still).
 *   Inside a page editor, data-stage-preview="exterior|facade|interior" (or 1|2|3) holds that scene, with
 *   data-stage-held set so the stylesheet can fold the track to one screen, and its words can be edited
 *   ("play" plays it as on the site).
 * - Drift: <div data-drift> anywhere: --drift goes 0 (its top enters the screen) … 1 (its bottom leaves), for
 *   strips that slide sideways as the page scrolls. Nothing moves with reduced motion (--drift stays 0.5).
 */
export function stageProgress(top: number, height: number, viewport: number): number {
  const travel = height - viewport;
  if (travel <= 0) return 0;
  return clamp(-top / travel, 0, 1);
}

export function driftProgress(top: number, height: number, viewport: number): number {
  const span = viewport + height;
  if (span <= 0) return 0.5;
  return clamp((viewport - top) / span, 0, 1);
}

/** Scene 1, 2 or 3 at progress p, given the two boundaries. */
export function stageStep(p: number, steps: readonly number[] = [0.3, 0.65]): number {
  let step = 1;
  for (const edge of steps) if (p >= edge) step += 1;
  return step;
}

const PREVIEW_AT: Record<string, number> = {
  '1': 0,
  '2': 0.5,
  '3': 1,
  exterior: 0,
  facade: 0.5,
  interior: 1,
};

export function initStages(root: ParentNode = document, win: Window = window): void {
  const stages = all('[data-stage]', root).filter((el) => !el.dataset.stageReady);
  const drifts = all('[data-drift]', root).filter((el) => !el.dataset.driftReady);
  if (!stages.length && !drifts.length) return;
  const reduced = prefersReducedMotion(win);
  const editing = inEditor(win);
  const steps = (el: HTMLElement) =>
    (el.dataset.stageSteps ?? '0.3,0.65')
      .split(',')
      .map(Number)
      .filter((n) => Number.isFinite(n));
  const setStage = (el: HTMLElement, p: number) => {
    el.style.setProperty('--p', p.toFixed(4));
    const step = String(stageStep(p, steps(el)));
    if (el.dataset.step !== step) el.dataset.step = step;
  };
  const live: HTMLElement[] = [];
  for (const el of stages) {
    el.dataset.stageReady = '1';
    el.classList.add('is-live');
    const preview = el.dataset.stagePreview ?? '0';
    if (editing && preview in PREVIEW_AT) {
      el.dataset.stageHeld = '1';
      setStage(el, PREVIEW_AT[preview]!);
    } else if (reduced) {
      el.classList.add('is-static');
      setStage(el, 0);
    } else live.push(el);
  }
  const moving: HTMLElement[] = [];
  for (const el of drifts) {
    el.dataset.driftReady = '1';
    el.style.setProperty('--drift', '0.5');
    if (!reduced && !editing) moving.push(el);
  }
  if (!live.length && !moving.length) return;
  let frame = 0;
  const update = () => {
    frame = 0;
    const vh = win.innerHeight;
    for (const el of live) {
      const rect = el.getBoundingClientRect();
      setStage(el, stageProgress(rect.top, rect.height, vh));
    }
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
