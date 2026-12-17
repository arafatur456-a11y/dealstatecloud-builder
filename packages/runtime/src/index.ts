/**
 * @dsb/runtime: the browser code included in every published site (language switch, 3D tilt,
 * parallax, scroll reveal, calculators, search/filters, lead forms). Built in M2; budget
 * ≤ 25 KB gzipped per page (docs/ARCHITECTURE.md §4).
 */
export const RUNTIME_VERSION = '0.0.0';

/** True when the visitor asked for reduced motion: every effect checks this first. */
export function prefersReducedMotion(win: Window = window): boolean {
  return win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}
