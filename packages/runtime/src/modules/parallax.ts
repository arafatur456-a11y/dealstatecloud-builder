import { all, clamp, hasFinePointer, prefersReducedMotion } from '../core';

/**
 * Layered parallax: inside a [data-parallax] scene, each [data-depth="0.3"] layer moves at that
 * fraction of the scroll. Only scenes on screen are updated, once per animation frame, with
 * translate3d (no layout work). On touch screens the movement is gentler (40%), so phones stay calm.
 */
export function initParallax(win: Window = window): void {
  if (prefersReducedMotion(win)) return;
  const scenes = all('[data-parallax]', win.document);
  if (!scenes.length) return;
  const active = new Set<HTMLElement>();
  const layers = new Map(scenes.map((scene) => [scene, all('[data-depth]', scene)]));
  const range = hasFinePointer(win) ? 120 : 48;

  const update = () => {
    const viewport = win.innerHeight;
    for (const scene of active) {
      const rect = scene.getBoundingClientRect();
      // -1 when the scene's centre is a screen above the viewport centre, +1 a screen below.
      const progress = clamp((rect.top + rect.height / 2 - viewport / 2) / viewport, -1.5, 1.5);
      for (const layer of layers.get(scene) ?? []) {
        const depth = clamp(Number(layer.dataset.depth ?? 0), -1, 1);
        layer.style.transform = `translate3d(0, ${(progress * depth * range).toFixed(1)}px, 0)`;
      }
    }
  };

  let ticking = false;
  const request = () => {
    if (ticking) return;
    ticking = true;
    win.requestAnimationFrame(() => {
      update();
      ticking = false;
    });
  };

  if ('IntersectionObserver' in win) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) active.add(entry.target as HTMLElement);
        else active.delete(entry.target as HTMLElement);
      }
      request();
    });
    scenes.forEach((scene) => observer.observe(scene));
  } else {
    scenes.forEach((scene) => active.add(scene));
  }
  win.addEventListener('scroll', request, { passive: true });
  win.addEventListener('resize', request, { passive: true });
  request();
}
