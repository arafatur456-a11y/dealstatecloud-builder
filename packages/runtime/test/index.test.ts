import { describe, expect, it } from 'vitest';
import { prefersReducedMotion } from '../src/index';

describe('@dsb/runtime', () => {
  it('reads the reduced-motion preference from the browser', () => {
    expect(typeof prefersReducedMotion(window)).toBe('boolean');
  });
});
