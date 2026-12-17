import { describe, expect, it } from 'vitest';
import { checkPublishReadiness, findPartialTranslations } from '../src/index';
import { manifest, paths, sample } from './helpers';

describe('publish readiness', () => {
  it('needs the site address', () => {
    const bundle = sample('agent');
    bundle.config.site.domain = null;
    expect(paths(checkPublishReadiness(bundle, manifest('agent')))).toEqual(['site.domain']);
  });

  it('finds text translated in one language only, anywhere in the site', () => {
    const bundle = sample('developer');
    bundle.config.brand.tagline.en = '';
    bundle.content.properties[0].description.ar = '';
    expect(paths(checkPublishReadiness(bundle, manifest('developer')))).toEqual([
      'brand.tagline.en',
      'content.properties.0.description.ar',
    ]);
  });

  it('requires the brand name and site title in every enabled language', () => {
    const bundle = sample('developer');
    bundle.config.brand.name = { en: '', ar: '' };
    expect(paths(checkPublishReadiness(bundle, manifest('developer')))).toEqual(['brand.name.ar', 'brand.name.en']);
  });

  it('ignores optional text left empty in every language', () => {
    expect(findPartialTranslations({ hint: { en: '', ar: '' } }, ['en', 'ar'])).toEqual([]);
  });

  it('only checks enabled languages', () => {
    expect(findPartialTranslations({ hint: { en: 'Hello', ar: '' } }, ['en'])).toEqual([]);
  });
});
