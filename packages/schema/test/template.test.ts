import { describe, expect, it } from 'vitest';
import { describeIssue, templateManifestSchema, validateSite } from '../src/index';
import { codes, manifest, paths, rawManifest, sample } from './helpers';

const manifestProblems = (input: unknown) => {
  const result = templateManifestSchema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => describeIssue(issue));
};

describe('template manifest', () => {
  it('requires the id prefix to match the category', () => {
    const input = rawManifest('developer');
    input.id = 'agent-skyline';
    expect(codes(manifestProblems(input))).toEqual(['dsb.templateIdCategory']);
  });

  it('rejects duplicate section types and pages the template does not have', () => {
    const input = rawManifest('developer');
    input.sections[1].type = 'hero-parallax';
    input.sections[0].pages = ['listings'];
    expect(paths(manifestProblems(input))).toEqual(['sections.0.pages.0', 'sections.1.type']);
  });

  it('requires defaults in both languages', () => {
    const input = rawManifest('developer');
    input.sections[0].defaults.headline.ar = '';
    const [first] = manifestProblems(input);
    expect(first).toMatchObject({ path: 'sections.0.defaults.headline.ar', code: 'dsb.nested' });
    expect(first!.message.en).toBe('Missing Arabic text.');
  });

  it('rejects field names that are not usable in templates', () => {
    const input = rawManifest('developer');
    input.sections[0].fields['head-line'] = input.sections[0].fields.headline;
    expect(manifestProblems(input)[0]).toMatchObject({ code: 'dsb.fieldKey' });
  });
});

describe('site against its template', () => {
  const developer = () => sample('developer');

  it('reports sections the template does not have, or not on that page', () => {
    const bundle = developer();
    bundle.config.pages.home.sections[0].type = 'video-hero';
    bundle.config.pages.contact.sections.push({ uid: 'stats-2', type: 'stats', data: { items: [] } });
    expect(codes(validateSite(bundle, manifest('developer')).problems)).toEqual([
      'dsb.unknownSection',
      'dsb.sectionNotOnPage',
    ]);
  });

  it('allows repeatable sections only to repeat', () => {
    const bundle = developer();
    bundle.config.pages.home.sections.push({ uid: 'stats-2', type: 'stats', data: { items: [] } });
    bundle.config.pages.home.sections.push({ uid: 'text-1', type: 'rich-text', data: { body: { en: 'a', ar: 'أ' } } });
    bundle.config.pages.home.sections.push({ uid: 'text-2', type: 'rich-text', data: { body: { en: 'b', ar: 'ب' } } });
    expect(paths(validateSite(bundle, manifest('developer')).problems)).toEqual(['pages.home.sections.4.type']);
  });

  it('checks section data against the field definitions', () => {
    const bundle = developer();
    bundle.config.pages.home.sections[0].data.layers = ['media/a.jpg', 'media/b.jpg', 'media/c.jpg', 'media/d.jpg'];
    bundle.config.pages.home.sections[0].data.colour = 'red';
    expect(paths(validateSite(bundle, manifest('developer')).problems)).toEqual([
      'pages.home.sections.0.data.layers',
      'pages.home.sections.0.data',
    ]);
  });

  it('lets drafts have empty text but requires it for publishing, in every enabled language', () => {
    const bundle = developer();
    bundle.config.pages.home.sections[0].data.headline.ar = '';
    expect(validateSite(bundle, manifest('developer'), 'draft').ok).toBe(true);
    const problems = validateSite(bundle, manifest('developer'), 'publish').problems;
    expect(problems).toEqual([
      {
        path: 'pages.home.sections.0.data.headline.ar',
        code: 'dsb.missingTranslation',
        message: { en: 'Missing Arabic text.', ar: 'النص العربي مفقود.' },
      },
    ]);
    // An English-only site does not need the Arabic text.
    bundle.config.site.languages = { default: 'en', enabled: ['en'] };
    expect(validateSite(bundle, manifest('developer'), 'publish').ok).toBe(true);
  });

  it('does not hold publishing back for a disabled section', () => {
    const bundle = developer();
    bundle.config.pages.home.sections[0].data.headline.ar = '';
    bundle.config.pages.home.sections[0].enabled = false;
    expect(validateSite(bundle, manifest('developer'), 'publish').ok).toBe(true);
  });

  it('checks that forms and referenced items exist', () => {
    const bundle = developer();
    bundle.config.pages.home.sections[3].data.form = 'newsletter';
    bundle.config.pages.home.sections[1].data.source = { ids: ['noor-heights', 'sky-gardens'] };
    expect(validateSite(bundle, manifest('developer')).problems.map((p) => [p.code, p.path])).toEqual([
      ['dsb.unknownRef', 'pages.home.sections.1.data.source.ids.1'],
      ['dsb.unknownForm', 'pages.home.sections.3.data.form'],
    ]);
  });

  it('checks links inside list items', () => {
    const bundle = sample('agent');
    const agentManifest = manifest('agent');
    agentManifest.sections[4]!.fields.items = {
      ...agentManifest.sections[4]!.fields.items!,
      kind: 'list',
      item: { form: { kind: 'form', label: { en: 'Form', ar: 'نموذج' }, required: false } },
    } as never;
    bundle.config.pages.home.sections[3].data = { items: [{ form: 'missing-form' }] };
    expect(paths(validateSite(bundle, agentManifest).problems)).toEqual(['pages.home.sections.3.data.items.0.form']);
  });

  it('refuses a manifest for another template or category', () => {
    expect(codes(validateSite(sample('agent'), manifest('developer')).problems)).toEqual(['dsb.templateMismatch']);
    const bundle = developer();
    bundle.config.site.category = 'agent';
    expect(codes(validateSite(bundle, manifest('developer')).problems)).toEqual(['dsb.categoryMismatch']);
  });
});
