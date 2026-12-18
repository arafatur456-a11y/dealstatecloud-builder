import Mustache from 'mustache';
import { describe, expect, it } from 'vitest';
import { inlinePartials, standaloneTagsPerLine, templatesForPhp } from '../src/theme';

describe('templates for mustache.php', () => {
  it('puts each tag of a tag-only line on its own line, indenting only the first', () => {
    expect(standaloneTagsPerLine('<a>\n    {{^x}}{{#y}}\n  <b>\n    {{/y}}{{/x}}\n</a>')).toBe(
      '<a>\n    {{^x}}\n{{#y}}\n  <b>\n    {{/y}}\n{{/x}}\n</a>',
    );
    expect(standaloneTagsPerLine('  {{#a}}{{> card}}{{/a}}')).toBe('  {{#a}}\n{{> card}}\n{{/a}}');
  });

  it('leaves lines with text or variables alone', () => {
    const source = '<p>{{#a}}x{{/a}}</p>\n  {{#a}}{{name}}{{/a}}\n  {{#one}}\n';
    expect(standaloneTagsPerLine(source)).toBe(source);
  });

  it('points an inline partial at a copy indented like mustache.js', () => {
    const extra: Record<string, string> = {};
    const out = inlinePartials('  <div>{{> form}}</div>', { form: '<form>\n  <input>\n</form>\n' }, extra);
    expect(out).toBe('  <div>{{> form~7}}</div>');
    expect(extra['form~7']).toBe('<form>\n         <input>\n       </form>\n');
    expect(inlinePartials('  {{> form}}', { form: 'x' }, {})).toBe('  {{> form}}');
  });

  it('splitting tag-only lines does not change what mustache.js renders', () => {
    // (Inline partials are checked against mustache.php by wordpress/dealstate-theme/tests/parity.php.)
    const source = '<section>\n  {{^t}}{{#e}}\n  <p>{{e}}</p>\n  {{/e}}{{/t}}\n  {{#l}}{{> item}}{{/l}}\n</section>\n';
    const partials = { item: '<i>{{.}}</i>\n' };
    for (const view of [
      { e: 'x', l: ['1', '2'] },
      { t: true, l: [] },
    ]) {
      expect(Mustache.render(standaloneTagsPerLine(source), view, partials)).toBe(
        Mustache.render(source, view, partials),
      );
    }
    expect(Object.keys(templatesForPhp({ s: '<a>{{> item}}</a>\n  <b>{{> item}}' }, partials).partials)).toEqual([
      'item',
      'item~3',
      'item~5',
    ]);
  });
});
