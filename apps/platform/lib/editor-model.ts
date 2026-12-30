/**
 * What can be selected on the builder's page, and what editing it changes. The page names an element by the
 * field it shows ("title", "items.0.title", "@forms.contact.title"; see packages/renderer/src/edit-markers.ts);
 * these pure helpers turn such a key into the field, its value and its place in the site's config.
 */
import type {
  ElementStyle,
  FieldDef,
  LeafFieldDef,
  PageKey,
  SectionDef,
  SectionInstance,
  SiteConfig,
  TemplateManifest,
} from '@dsb/schema';
import { getAt, moveItem, newSection, newUid, setAt, textDef, type Path } from './builder-model';
import { COLUMNS, resolveWidget, type ColumnWidget, type Widget } from './widget-catalog';

export interface Selection {
  uid: string;
  /** The element inside the section; without it, the section itself. */
  key?: string;
}

const isIndex = (part: string) => /^\d+$/.test(part);
const parts = (key: string): (string | number)[] => key.split('.').map((p) => (isIndex(p) ? Number(p) : p));

export interface Target {
  /** Where the field is in the config. */
  path: Path;
  def: FieldDef | LeafFieldDef;
  value: unknown;
  /** The list item it belongs to. */
  item?: { list: string; index: number; def: Extract<FieldDef, { kind: 'list' }> };
}

/** The value of a section's own field: what is stored, else the design's default (as the page shows it). */
export const fieldValue = (section: SectionInstance, def: SectionDef, name: string): unknown =>
  name in section.data ? section.data[name] : def.defaults[name];

/** A form's own texts are part of the site, shared by every section that shows the form. */
function formTarget(config: SiteConfig, key: string): Target | null {
  const path = ['forms', ...parts(key).slice(1)] as Path;
  const value = getAt(config, path);
  if (value === undefined) return null;
  const name = String(path[path.length - 1]);
  const labels: Record<string, [string, string, number]> = {
    title: ['Form title', 'عنوان النموذج', 80],
    intro: ['Form introduction', 'مقدمة النموذج', 300],
    submitLabel: ['Button text', 'نص الزر', 40],
    label: ['Field name', 'اسم الحقل', 80],
    consent: ['Privacy text', 'نص الخصوصية', 300],
  };
  const [en, ar, max] = labels[name] ?? ['Text', 'النص', 80];
  return { path, value, def: textDef({ en, ar }, { max, multiline: max > 100 }) };
}

/** The field an element shows, or null when it no longer exists. */
export function targetOf(
  config: SiteConfig,
  sectionPath: Path,
  section: SectionInstance,
  def: SectionDef,
  key: string,
): Target | null {
  if (key.startsWith('@forms.')) return formTarget(config, key);
  const [name, index, itemKey] = parts(key) as [string, number | undefined, string | undefined];
  const field = def.fields[name];
  if (!field) return null;
  const value = fieldValue(section, def, name);
  if (field.kind !== 'list' || index === undefined)
    // One photo of several: the element is the photo, the field all of them.
    return { path: [...sectionPath, 'data', name], def: field, value };
  const item = (value as Record<string, unknown>[] | undefined)?.[index];
  if (!item) return null;
  const inside = { list: name, index, def: field };
  const itemPath = [...sectionPath, 'data', name, index];
  const leaf = itemKey === undefined ? undefined : field.item[itemKey];
  return leaf
    ? { path: [...itemPath, itemKey!], def: leaf, value: item[itemKey!], item: inside }
    : { path: itemPath, def: field, value: item, item: inside };
}

/** The section with the value of an element replaced; its lists are first written out if they were defaults. */
export function setElement(section: SectionInstance, def: SectionDef, key: string, value: unknown): SectionInstance {
  const [name, ...rest] = parts(key) as [string, ...(string | number)[]];
  const before = fieldValue(section, def, name);
  const next = rest.length ? setAt(before, rest, value) : value;
  return setField(section, def, name, next);
}

/** The section with one of its fields replaced. Look settings of list items follow their items. */
export function setField(section: SectionInstance, def: SectionDef, name: string, value: unknown): SectionInstance {
  const before = fieldValue(section, def, name);
  const data = { ...section.data };
  if (value === undefined) delete data[name];
  else data[name] = value;
  const next: SectionInstance = { ...section, data };
  if (section.elements && Array.isArray(before) && Array.isArray(value) && before.length !== 0) {
    const elements = followItems(section.elements, name, before, value);
    if (Object.keys(elements).length) next.elements = elements;
    else delete next.elements;
  }
  return next;
}

/** Renames look settings of a list's items after items were moved, added or removed (found by identity). */
export function followItems(
  elements: Record<string, ElementStyle>,
  list: string,
  before: readonly unknown[],
  after: readonly unknown[],
): Record<string, ElementStyle> {
  const to = new Map<number, number>();
  before.forEach((item, from) => {
    const at = after.indexOf(item);
    if (at !== -1) to.set(from, at);
    // The edited item itself is a new object in the same place.
    else if (before.length === after.length && !before.includes(after[from])) to.set(from, from);
  });
  const out: Record<string, ElementStyle> = {};
  for (const [key, style] of Object.entries(elements)) {
    const [name, index, ...rest] = key.split('.');
    if (name !== list || index === undefined) out[key] = style;
    else if (to.has(Number(index))) out[[name, to.get(Number(index)), ...rest].join('.')] = style;
  }
  return out;
}

const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  (Array.isArray(value) && !value.length) ||
  (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.values(value).every(isEmpty));

/** Sets the look of a section, or of an element in it; settings that were cleared disappear from the config. */
export function setStyle(section: SectionInstance, key: string | undefined, style: ElementStyle): SectionInstance {
  const clean = Object.fromEntries(Object.entries(style).filter(([, v]) => !isEmpty(v))) as ElementStyle;
  const next = { ...section };
  if (key === undefined) {
    if (isEmpty(clean)) delete next.style;
    else next.style = clean;
    return next;
  }
  const elements = { ...section.elements };
  if (isEmpty(clean)) delete elements[key];
  else elements[key] = clean;
  if (Object.keys(elements).length) next.elements = elements;
  else delete next.elements;
  return next;
}

export const styleOf = (section: SectionInstance, key?: string): ElementStyle =>
  (key === undefined ? section.style : section.elements?.[key]) ?? {};

/* ---------- sections and widgets ---------- */

export function duplicateSection(sections: readonly SectionInstance[], index: number): SectionInstance[] {
  const source = sections[index]!;
  const copy = {
    ...structuredClone(source),
    uid: newUid(
      source.type,
      sections.map((s) => s.uid),
    ),
  };
  return [...sections.slice(0, index + 1), copy, ...sections.slice(index + 1)];
}

type Item = Record<string, unknown>;
type Starters = Record<string, Record<string, unknown>>;
const text = (en: string, ar: string) => ({ en, ar });

/** A new element for a column. */
export function newElement(widget: ColumnWidget, column: number, starters: Starters): Item {
  const base = { widget, column, icon: 'home' };
  switch (widget) {
    case 'heading':
      return { ...base, title: text('Your heading', 'عنوانك هنا') };
    case 'text':
      return { ...base, body: text('Write your text here.', 'اكتب نصك هنا.') };
    case 'image': {
      const image = starters.hero?.image ?? starters['dsb-agent-card']?.image;
      return { ...base, ...(image ? { image } : {}) };
    }
    case 'button':
      return { ...base, link: { label: text('Contact us', 'تواصل معنا'), href: '/contact/' } };
    case 'spacer':
      return { ...base, height: 40 };
    case 'icon_box':
      return { ...base, title: text('Title', 'العنوان'), body: text('A short text.', 'نص قصير.') };
    case 'divider':
      return base;
  }
}

/** The field of a column element that a click on it should open. */
const MAIN_FIELD: Partial<Record<ColumnWidget, string>> = {
  heading: 'title',
  text: 'body',
  image: 'image',
  button: 'link',
};

/** Fields of a column element that its kind uses; the others stay out of the panel. */
export const ELEMENT_FIELDS: Record<ColumnWidget, string[]> = {
  heading: ['title'],
  text: ['body'],
  image: ['image', 'alt'],
  button: ['link'],
  spacer: ['height'],
  divider: [],
  icon_box: ['icon', 'title', 'body'],
};

export type DropPlace =
  /** Between sections: the new one gets this index. */
  | { kind: 'section'; index: number }
  /** In a columns section, before the item with this index (or at the end). */
  | { kind: 'column'; uid: string; column: number; before: number | null };

export interface Added {
  sections: SectionInstance[];
  selection: Selection;
}

/** Sections a page may have (packages/schema site-config.ts). */
const MAX_SECTIONS = 60;

/** Adds a widget to a page. null when the design cannot take it there. */
export function addWidget(
  widget: Widget,
  place: DropPlace,
  sections: readonly SectionInstance[],
  page: PageKey,
  manifest: TemplateManifest,
  config: SiteConfig,
  starters: Starters,
): Added | null {
  const def = resolveWidget(widget, manifest, page, sections);
  if (!def || (place.kind === 'section' && sections.length >= MAX_SECTIONS)) return null;
  if (widget.element) {
    const element = newElement(widget.element, place.kind === 'column' ? place.column : 1, starters);
    const field = MAIN_FIELD[widget.element];
    if (place.kind === 'column') {
      const index = sections.findIndex((s) => s.uid === place.uid);
      const target = sections[index];
      if (!target || target.type !== COLUMNS) return null;
      const items = (fieldValue(target, def, 'items') as Item[] | undefined) ?? [];
      const at = place.before ?? items.length;
      const next = setField(target, def, 'items', [...items.slice(0, at), element, ...items.slice(at)]);
      return {
        sections: sections.map((s, i) => (i === index ? next : s)),
        selection: { uid: target.uid, key: `items.${at}${field ? `.${field}` : ''}` },
      };
    }
    const section = newSection(def, sections, config);
    section.data = { ...section.data, columns: 'c1', items: [element] };
    return {
      sections: [...sections.slice(0, place.index), section, ...sections.slice(place.index)],
      selection: { uid: section.uid, key: `items.0${field ? `.${field}` : ''}` },
    };
  }
  const section = newSection(def, sections, config, starters);
  if (widget.data) section.data = { ...section.data, ...widget.data };
  if (def.type === COLUMNS) {
    const count = Number(String(section.data.columns).slice(1));
    section.data.items = Array.from({ length: count }, (_, i) => [
      newElement('heading', i + 1, starters),
      newElement('text', i + 1, starters),
    ]).flat();
  }
  const at = place.kind === 'section' ? place.index : sections.findIndex((s) => s.uid === place.uid) + 1;
  return {
    sections: [...sections.slice(0, at), section, ...sections.slice(at)],
    selection: { uid: section.uid },
  };
}

/** Moves a section to stand before the one that is now at `to` (as a drop line shows it). */
export function dropSection(sections: readonly SectionInstance[], uid: string, to: number): SectionInstance[] {
  const from = sections.findIndex((s) => s.uid === uid);
  if (from === -1) return [...sections];
  return moveItem(sections, from, to > from ? to - 1 : to);
}

/** Changes the items of a list: used by the element's own up, down, copy and remove buttons. */
export function editItems(
  section: SectionInstance,
  def: SectionDef,
  list: string,
  index: number,
  action: 'up' | 'down' | 'duplicate' | 'delete',
): { section: SectionInstance; index: number | null } {
  const items = (fieldValue(section, def, list) as Item[] | undefined) ?? [];
  const field = def.fields[list];
  if (action === 'delete')
    return {
      section: setField(
        section,
        def,
        list,
        items.filter((_, i) => i !== index),
      ),
      index: null,
    };
  if (action === 'duplicate') {
    if (field?.kind === 'list' && items.length >= field.max) return { section, index };
    const next = [...items.slice(0, index + 1), structuredClone(items[index]!), ...items.slice(index + 1)];
    return { section: setField(section, def, list, next), index: index + 1 };
  }
  const step = action === 'up' ? -1 : 1;
  let to = index + step;
  // Elements move within their column.
  if (section.type === COLUMNS)
    while (items[to] && (items[to]!.column ?? 1) !== (items[index]!.column ?? 1)) to += step;
  if (!items[to]) return { section, index };
  return { section: setField(section, def, list, moveItem(items, index, to)), index: to };
}
