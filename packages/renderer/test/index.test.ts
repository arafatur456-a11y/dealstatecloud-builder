import { describe, expect, it } from 'vitest';
import { htmlAttributes } from '../src/index';

describe('@dsb/renderer', () => {
  it('uses @dsb/schema across the workspace', () => {
    expect(htmlAttributes('ar')).toEqual({ lang: 'ar', dir: 'rtl' });
  });
});
