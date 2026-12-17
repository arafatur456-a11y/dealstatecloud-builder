import { describe, expect, it } from 'vitest';
import { directionOf, LANGUAGES, SCHEMA_VERSION } from '../src/index';

describe('@dsb/schema', () => {
  it('exposes the schema version and languages', () => {
    expect(SCHEMA_VERSION).toBe(1);
    expect(LANGUAGES).toEqual(['en', 'ar']);
  });

  it('derives direction from language', () => {
    expect(directionOf('ar')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });
});
