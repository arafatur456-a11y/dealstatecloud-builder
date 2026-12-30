import { elementKey, styleId, type StyledSection } from '@dsb/schema';

/**
 * Links what is on a page to the field it came from, without touching any design's markup.
 *
 * While a section is rendered for the builder (or has look settings on some of its elements), every value is
 * wrapped in private-use characters that carry its field: ⟦title⟧Homes in Riyadh⟦/⟧. After Mustache has run,
 * `resolveMarkers` takes them out again and notes the field on the element the value ended up in:
 *
 *   data-dsb-s="uid/title"      the element, for the look settings' CSS
 *   data-dsb-attr="src=image"   which attribute holds which field (builder only)
 *   <!--dsb:title-->…<!--/dsb-->  where a text starts and ends (builder only)
 *
 * Sections without look settings are published through none of this.
 */

const OPEN = '\uE0F0';
const MID = '\uE0F1';
const CLOSE = '\uE0F2';

export type Marker = (path: string, value: string) => string;

/** Empty values stay empty, so a design's {{#title}}…{{/title}} still leaves the element out. */
export const mark: Marker = (path, value) => (value ? `${OPEN}${path}${MID}${value}${CLOSE}` : value);

const ANY = /\uE0F0([^\uE0F1]*)\uE0F1|\uE0F2/g;
const STARTS = /\uE0F0([^\uE0F1]*)\uE0F1/g;
const strip = (text: string) => text.replace(ANY, '');

const VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
/** Elements whose content is plain text: a comment inside would show. */
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const TOKEN = /<!--[\s\S]*?-->|<\/?[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^'">])*>/g;
const ATTR = /([\w:@.-]+)\s*=\s*"([^"]*)"/g;

interface Tag {
  name: string;
  /** Index of the start tag in `out`. */
  at: number;
  keys: Set<string>;
  attrs: string[];
}

export interface MarkerOptions {
  /** Leave the builder's notes (texts and attributes) in the page. */
  edit: boolean;
  section: StyledSection;
}

/** Adds an attribute to a start tag, or a class to its class attribute. */
export function addAttribute(tag: string, name: string, value: string): string {
  if (name === 'class') {
    const current = /\sclass="([^"]*)"/.exec(tag);
    if (current) return tag.replace(current[0], ` class="${current[1]} ${value}"`);
  }
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${value}"${end.trim() === '/>' ? ' />' : '>'}`);
}

export function resolveMarkers(html: string, { edit, section }: MarkerOptions): string {
  const { uid, elements = {} } = section;
  const out: string[] = [];
  const stack: Tag[] = [];
  const tags: Tag[] = [];
  let rootDone = false;

  const text = (chunk: string) => {
    if (!chunk.includes(OPEN) && !chunk.includes(CLOSE)) {
      out.push(chunk);
      return;
    }
    const top = stack[stack.length - 1];
    for (const match of chunk.matchAll(STARTS)) top?.keys.add(match[1]!);
    if (!edit || !top || RAW.has(top.name)) out.push(strip(chunk));
    else
      out.push(chunk.replace(ANY, (_, path?: string) => (path === undefined ? '<!--/dsb-->' : `<!--dsb:${path}-->`)));
  };

  let last = 0;
  for (const match of html.matchAll(TOKEN)) {
    text(html.slice(last, match.index));
    last = match.index + match[0].length;
    const token = match[0];
    if (token.startsWith('<!--')) {
      out.push(token);
      continue;
    }
    const name = /^<\/?([a-zA-Z][\w:-]*)/.exec(token)![1]!.toLowerCase();
    if (token.startsWith('</')) {
      const open = stack.map((t) => t.name).lastIndexOf(name);
      if (open !== -1) stack.length = open;
      out.push(token);
      continue;
    }
    const tag: Tag = { name, at: out.length, keys: new Set(), attrs: [] };
    for (const [, attr, value] of token.matchAll(ATTR))
      for (const found of value!.matchAll(STARTS)) {
        tag.attrs.push(`${attr}=${found[1]}`);
        // The photo and the button are the elements themselves; an alt text or a label for readers is not.
        if (attr === 'src' || attr === 'href' || attr === 'style' || attr === 'poster') tag.keys.add(found[1]!);
      }
    let clean = strip(token);
    if (!rootDone && new RegExp(`\\sid="${uid}"`).test(clean)) {
      rootDone = true;
      tag.keys.add('');
      if (edit) clean = addAttribute(clean, 'data-dsb-section', uid);
    }
    tags.push(tag);
    out.push(clean);
    if (!VOID.has(name) && !/\/>$/.test(token)) stack.push(tag);
  }
  text(html.slice(last));

  for (const tag of tags) {
    if (!tag.keys.size && !(edit && tag.attrs.length)) continue;
    const keys = [...new Set([...tag.keys].map(elementKey))];
    const ids: string[] = [];
    const classes: string[] = [];
    for (const key of keys) {
      const style = key ? elements[key] : section.style;
      if (edit || style) ids.push(styleId(uid, key));
      if (style?.className) classes.push(style.className);
    }
    let html = out[tag.at]!;
    if (classes.length) html = addAttribute(html, 'class', classes.join(' '));
    if (ids.length) html = addAttribute(html, 'data-dsb-s', ids.join(' '));
    if (edit && tag.attrs.length) html = addAttribute(html, 'data-dsb-attr', tag.attrs.join(' '));
    out[tag.at] = html;
  }
  return out.join('');
}
