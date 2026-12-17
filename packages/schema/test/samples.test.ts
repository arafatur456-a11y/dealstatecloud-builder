import { describe, expect, it } from 'vitest';
import { checkPublishReadiness, validateSite } from '../src/index';
import { manifest, sample } from './helpers';

describe.each(['developer', 'agent'] as const)('%s sample site', (kind) => {
  it('is valid as a draft and for publishing', () => {
    expect(validateSite(sample(kind), manifest(kind), 'draft').problems).toEqual([]);
    expect(validateSite(sample(kind), manifest(kind), 'publish').problems).toEqual([]);
  });

  it('is ready to publish', () => {
    expect(checkPublishReadiness(sample(kind), manifest(kind))).toEqual([]);
  });

  it('applies defaults', () => {
    const result = validateSite(sample(kind), manifest(kind));
    if (!result.ok) throw new Error('expected valid');
    const { config } = result.value;
    expect(config.erp).toEqual({ connected: false, verifiedAt: null });
    expect(
      Object.values(config.pages)
        .flatMap((page) => page!.sections)
        .every((s) => s.enabled),
    ).toBe(true);
  });
});
