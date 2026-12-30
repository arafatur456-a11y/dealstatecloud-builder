import type { FieldDef, SectionDef, SiteConfig, SiteContent } from '@dsb/schema';
import { projectVM, propertyVM, type ProjectVM } from './content-vm';
import type { Marker } from './edit-markers';
import { formVM } from './forms-vm';
import { richText } from './html';
import type { MediaRegistry } from './media';
import type { Locale } from './strings';

/**
 * Turns a section's stored data into what its Mustache template receives, field by field:
 *
 * | kind      | template gets                                                              |
 * | --------- | -------------------------------------------------------------------------- |
 * | text      | string in the page language                                                |
 * | richtext  | `<key>` = safe HTML (use {{{key}}})                                        |
 * | image     | URL                                                                        |
 * | images    | [{ src, index }]                                                           |
 * | link      | { label, href, external } (site paths get the language prefix)            |
 * | number    | number, plus `<key>Fmt` formatted for the language                         |
 * | select    | value, plus `<key>Is.<value>` = true for conditionals                      |
 * | toggle    | boolean                                                                    |
 * | ref       | array of project / property view models                                    |
 * | form      | form view model (render with {{> lead-form}})                             |
 * | list      | array of items (same rules), with index, first, last                       |
 */

export interface SectionContext {
  locale: Locale;
  media: MediaRegistry;
  config: SiteConfig;
  content: SiteContent;
  uid: string;
  /** Current project on a project detail page */
  project: ProjectVM | null;
  /** Slug of the listing on a property detail page */
  property?: string | null;
  /** Slug of the agent on an agent profile page */
  agent?: string | null;
  /** Set for the builder and for sections with look settings: notes on each value which field it came from. */
  mark?: Marker;
}

/** Site paths get the page language and a trailing slash; a query or anchor stays after it (/properties/?type=villa). */
export function linkHref(href: string, ctx: Pick<SectionContext, 'locale'>): string {
  if (href.startsWith('/') && !href.startsWith('/media/') && !/^\/(en|ar)(\/|$)/.test(href)) {
    const cut = href.search(/[?#]/);
    const path = cut === -1 ? href : href.slice(0, cut);
    const rest = cut === -1 ? '' : href.slice(cut);
    return `/${ctx.locale.lang}${path.endsWith('/') ? path : `${path}/`}${rest}`;
  }
  return href;
}

function resolveRef(field: Extract<FieldDef, { kind: 'ref' }>, value: unknown, ctx: SectionContext): unknown[] {
  const ref = (value ?? {}) as {
    ids?: (string | number)[];
    filter?: Record<string, unknown>;
    sort?: string;
    limit?: number;
  };
  const matches = (item: Record<string, unknown>) =>
    Object.entries(ref.filter ?? {}).every(([key, expected]) =>
      // "available|reserved" matches either value.
      typeof expected === 'string' && expected.includes('|')
        ? expected.split('|').includes(String(item[key]))
        : item[key] === expected,
    );
  const pick = <T extends Record<string, unknown>>(items: T[], id: (item: T) => (string | number)[]) => {
    const list = ref.ids?.length
      ? ref.ids
          .map((wanted) => items.find((item) => id(item).includes(wanted)))
          .filter((item): item is T => Boolean(item))
      : items.filter(matches);
    return list;
  };
  if (field.collection === 'projects') {
    const list = pick(ctx.content.projects as unknown as Record<string, unknown>[], (p) => [p.slug as string]);
    return list.slice(0, ref.limit ?? field.maxItems).map((p) => projectVM(p as never, ctx.locale, ctx.media));
  }
  let list = pick(ctx.content.properties as unknown as Record<string, unknown>[], (p) => [
    p.property_id as number,
    p.slug as string,
  ]);
  const price = (p: Record<string, unknown>) => p.price_sar as number;
  if (ref.sort === 'price_asc') list = [...list].sort((a, b) => price(a) - price(b));
  if (ref.sort === 'price_desc') list = [...list].sort((a, b) => price(b) - price(a));
  if (ref.sort === 'featured') list = [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  if (ref.sort === 'newest') list = [...list].reverse();
  return list.slice(0, ref.limit ?? field.maxItems).map((p) => propertyVM(p as never, ctx.locale, ctx.media));
}

function fieldValue(
  key: string,
  field: FieldDef,
  value: unknown,
  ctx: SectionContext,
  out: Record<string, unknown>,
  path: string,
  /** The field's place in the section's data: "title", "items.0.title". */
  at: string,
): void {
  const mark: Marker = ctx.mark ?? ((_, text) => text);
  const lang = ctx.locale.lang;
  const localized = (v: unknown) =>
    v && typeof v === 'object' ? ((v as Record<string, string>)[lang] ?? '') : String(v ?? '');
  switch (field.kind) {
    case 'text':
      out[key] = mark(at, field.localized ? localized(value) : String(value ?? ''));
      return;
    case 'richtext':
      out[key] = mark(at, richText(field.localized ? localized(value) : String(value ?? '')));
      return;
    case 'image':
      out[key] = mark(at, ctx.media.url(value as string));
      return;
    case 'images':
      out[key] = ((value as string[] | undefined) ?? []).map((ref, index) => ({
        src: mark(`${at}.${index}`, ctx.media.url(ref)),
        index: index + 1,
      }));
      return;
    case 'link': {
      const link = value as { label: unknown; href: string } | undefined;
      out[key] = link
        ? {
            label: mark(`${at}~label`, field.localized ? localized(link.label) : String(link.label)),
            href: mark(at, linkHref(link.href, ctx)),
            external: /^https:/.test(link.href),
          }
        : null;
      return;
    }
    case 'number':
      out[key] = value;
      out[`${key}Fmt`] = typeof value === 'number' ? mark(at, ctx.locale.number(value, 2)) : '';
      return;
    case 'select':
      out[key] = value;
      out[`${key}Is`] = value ? { [String(value)]: true } : {};
      return;
    case 'ref': {
      const list = resolveRef(field, value, ctx);
      out[key] = list;
      out[`${key}Count`] = list.length;
      return;
    }
    case 'form': {
      const form = ctx.config.forms[value as string];
      out[key] = form
        ? formVM(
            value as string,
            form,
            {
              idPrefix: path,
              project: ctx.project ? { slug: ctx.project.slug, unitTypes: ctx.project.unitTypes } : null,
              property: ctx.property ?? null,
              agent: ctx.agent ?? null,
              content: ctx.content,
            },
            ctx.locale,
            ctx.mark,
          )
        : null;
      return;
    }
    case 'list': {
      const items = (value as Record<string, unknown>[] | undefined) ?? [];
      out[key] = items.map((item, index) => {
        const itemOut: Record<string, unknown> = {
          index: index + 1,
          first: index === 0,
          last: index === items.length - 1,
        };
        for (const [itemKey, itemField] of Object.entries(field.item)) {
          if (item[itemKey] !== undefined)
            fieldValue(
              itemKey,
              itemField as FieldDef,
              item[itemKey],
              ctx,
              itemOut,
              `${path}-${index + 1}`,
              `${at}.${index}.${itemKey}`,
            );
        }
        return itemOut;
      });
      return;
    }
    default:
      out[key] = value;
  }
}

export function sectionVM(
  def: SectionDef,
  data: Record<string, unknown>,
  ctx: SectionContext,
): Record<string, unknown> {
  const merged = { ...def.defaults, ...data };
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(def.fields)) {
    if (merged[key] !== undefined) fieldValue(key, field, merged[key], ctx, out, ctx.uid, key);
  }
  return out;
}
