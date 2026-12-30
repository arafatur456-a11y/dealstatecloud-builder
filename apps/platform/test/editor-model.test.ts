import { describe, expect, it } from 'vitest';
import type { SectionDef, SectionInstance, SiteConfig, SiteContent } from '@dsb/schema';
import { validateSite } from '@dsb/schema';
import { templateManifest } from '../lib/builder';
import {
  addWidget,
  dropSection,
  duplicateSection,
  editItems,
  setElement,
  setField,
  setStyle,
  styleOf,
  targetOf,
} from '../lib/editor-model';
import { sectionStarters } from '../lib/section-starters';
import { plainNames } from '../lib/section-names';
import { listTemplates, starterBundle } from '../lib/templates';
import { COLUMNS, resolveWidget, WIDGETS } from '../lib/widget-catalog';

const manifest = templateManifest('dev-skyline');
const { config, content } = starterBundle('dev-skyline') as unknown as { config: SiteConfig; content: SiteContent };
const starters = sectionStarters('dev-skyline', config);
const home = config.pages.home!.sections;
const defOf = (section: SectionInstance): SectionDef => manifest.sections.find((d) => d.type === section.type)!;
const widget = (id: string) => WIDGETS.find((w) => w.id === id)!;
const check = (sections: SectionInstance[], of = config, m = manifest, c = content) =>
  validateSite(
    { config: { ...of, pages: { ...of.pages, home: { ...of.pages.home, sections } } }, content: c },
    m,
    'draft',
  );
const add = (id: string, place: Parameters<typeof addWidget>[1], sections: SectionInstance[] = home) =>
  addWidget(widget(id), place, sections, 'home', manifest, config, starters)!;

describe('elements of the page', () => {
  const at = home.findIndex((s) => Object.values(defOf(s).fields).some((f) => f.kind === 'list' && 'title' in f.item));
  const section = home[at]!;
  const def = defOf(section);
  const list = Object.entries(def.fields).find(([, f]) => f.kind === 'list' && 'title' in f.item)![0];
  const items = (s: SectionInstance) => (s.data[list] ?? def.defaults[list]) as Record<string, unknown>[];

  it('finds the field an element shows', () => {
    const target = targetOf(config, ['pages', 'home', 'sections', at], section, def, `${list}.0.title`)!;
    expect(target.path).toEqual(['pages', 'home', 'sections', at, 'data', list, 0, 'title']);
    expect(target.def.kind).toBe('text');
    expect(target.value).toEqual(items(section)[0]!.title);
    expect(targetOf(config, [], section, def, `${list}.99.title`)).toBeNull();
    expect(targetOf(config, [], section, def, 'nothing')).toBeNull();
  });

  it('writes a default list out before changing one of its items', () => {
    const bare = { ...section, data: {} };
    const withDefaults = { ...def, defaults: { ...def.defaults, [list]: items(section) } } as SectionDef;
    const next = setElement(bare, withDefaults, `${list}.0.title.en`, 'New');
    expect(next.data[list]).toHaveLength(items(section).length);
    expect((next.data[list] as { title: { en: string } }[])[0]!.title.en).toBe('New');
    expect(bare.data).toEqual({});
  });

  it('keeps the look of an item with it when items move, are copied and are removed', () => {
    const styled = setStyle(section, `${list}.0.title`, { size: 30 });
    const down = editItems(styled, def, list, 0, 'down');
    expect(down.index).toBe(1);
    expect(Object.keys(down.section.elements!)).toEqual([`${list}.1.title`]);
    const typed = setElement(down.section, def, `${list}.1.title.en`, 'Typed');
    expect(Object.keys(typed.elements!)).toEqual([`${list}.1.title`]);
    const removed = editItems(down.section, def, list, 0, 'delete').section;
    expect(Object.keys(removed.elements!)).toEqual([`${list}.0.title`]);
    expect(editItems(removed, def, list, 0, 'delete').section.elements).toBeUndefined();
  });

  it('stores only settings that are set', () => {
    const styled = setStyle(section, undefined, { size: 20, color: undefined, hide: [], padding: {} });
    expect(styled.style).toEqual({ size: 20 });
    expect(setStyle(styled, undefined, {})).not.toHaveProperty('style');
    expect(setStyle(setStyle(section, 'title', { size: 20 }), 'title', {})).not.toHaveProperty('elements');
    expect(styleOf(styled)).toEqual({ size: 20 });
  });

  it('takes a cleared field out', () => {
    const name = Object.keys(section.data)[0]!;
    expect(setField(section, def, name, undefined).data).not.toHaveProperty(name);
  });
});

describe('sections and widgets', () => {
  it('drops a section where the line was drawn', () => {
    const ids = (s: SectionInstance[]) => s.map((x) => x.uid);
    const [a, b, c] = ids(home);
    expect(ids(dropSection(home, a!, 2)).slice(0, 3)).toEqual([b, a, c]);
    expect(ids(dropSection(home, c!, 0)).slice(0, 3)).toEqual([c, a, b]);
    expect(ids(dropSection(home, a!, 0))).toEqual(ids(home));
    expect(ids(dropSection(home, a!, home.length)).at(-1)).toBe(a);
  });

  it('copies a section under a name of its own, with nothing shared', () => {
    const next = duplicateSection(home, 1);
    expect(next).toHaveLength(home.length + 1);
    expect(new Set(next.map((s) => s.uid)).size).toBe(next.length);
    expect(next[2]!.data).toEqual(home[1]!.data);
    expect(next[2]!.data).not.toBe(home[1]!.data);
  });

  it('puts an element between sections, into a column, and before another element', () => {
    const one = add('heading', { kind: 'section', index: 1 });
    const block = one.sections[1]!;
    expect(block.type).toBe(COLUMNS);
    expect(one.selection).toEqual({ uid: block.uid, key: 'items.0.title' });
    const two = add('button', { kind: 'column', uid: block.uid, column: 1, before: null }, one.sections);
    expect(two.selection.key).toBe('items.1.link');
    const three = add('image', { kind: 'column', uid: block.uid, column: 1, before: 0 }, two.sections);
    const kinds = (three.sections[1]!.data.items as { widget: string }[]).map((i) => i.widget);
    expect(kinds).toEqual(['image', 'heading', 'button']);
    expect(check(three.sections).ok).toBe(true);
  });

  it('moves elements within their column only', () => {
    const { sections } = add('columns-2', { kind: 'section', index: 0 });
    const [block] = sections;
    const def = defOf(block!);
    // Column 1 has the items 0 and 1, column 2 the items 2 and 3.
    expect(editItems(block!, def, 'items', 1, 'down').index).toBe(1);
    expect(editItems(block!, def, 'items', 2, 'down').index).toBe(3);
  });
});

/** Every widget offered on any page of any design gives a site that can be saved. */
describe.each(listTemplates().map((t) => t.id))('%s takes every widget', (id) => {
  const m = plainNames(templateManifest(id));
  const start = starterBundle(id) as unknown as { config: SiteConfig; content: SiteContent };
  const own = sectionStarters(id, start.config);

  it('and stays valid', () => {
    let offered = 0;
    const pages = { ...start.config.pages };
    for (const page of m.pages) {
      let sections: SectionInstance[] = pages[page]?.sections ?? [];
      if (!sections.length) continue;
      // All of them on one page, one above the other.
      for (const w of WIDGETS) {
        if (!resolveWidget(w, m, page, sections)) continue;
        offered += 1;
        const added = addWidget(w, { kind: 'section', index: 0 }, sections, page, m, start.config, own)!;
        expect(added.sections[0]!.uid).toBe(added.selection.uid);
        sections = added.sections.slice(0, 40);
      }
      pages[page] = { ...pages[page], sections };
    }
    const result = validateSite({ config: { ...start.config, pages }, content: start.content }, m, 'draft');
    expect(result.ok ? [] : result.problems).toEqual([]);
    expect(offered).toBeGreaterThan(20);
  });

  it('names its sections in everyday words', () => {
    for (const { label } of m.sections) {
      expect(label.en).not.toMatch(/parallax|signature\)/i);
      expect(label.ar.length).toBeGreaterThan(1);
    }
  });
});
