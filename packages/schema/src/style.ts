import { z } from 'zod';
import { fontNameSchema, hexColorSchema, mediaRefSchema } from './primitives';

/**
 * Look settings the visual builder can add to a section, or to one element inside it (a heading, a button, a
 * photo). All optional: a section without them is rendered exactly as its design draws it. Every value is a
 * number, a colour, a font name or a choice, so nothing a person types is written into the page's CSS as is.
 */

export const DEVICES = ['desktop', 'tablet', 'mobile'] as const;
export type StyleDevice = (typeof DEVICES)[number];

const side = (min: number) => z.number().min(min).max(400).optional();
const box = (min: number) => z.strictObject({ top: side(min), end: side(min), bottom: side(min), start: side(min) });

export const elementStyleSchema = z.strictObject({
  /** "heading" and "body" are the site's own fonts. */
  font: fontNameSchema.optional(),
  size: z.number().min(8).max(200).optional(),
  weight: z
    .union([z.literal(300), z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)])
    .optional(),
  lineHeight: z.number().min(0.8).max(3).optional(),
  color: hexColorSchema.optional(),
  align: z.enum(['start', 'center', 'end']).optional(),
  background: z
    .discriminatedUnion('type', [
      z.strictObject({ type: z.literal('color'), color: hexColorSchema }),
      z.strictObject({
        type: z.literal('gradient'),
        from: hexColorSchema,
        to: hexColorSchema,
        angle: z.number().min(0).max(360).default(135),
      }),
      z.strictObject({
        type: z.literal('image'),
        image: mediaRefSchema,
        overlay: hexColorSchema.default('#000000'),
        /** How strongly the overlay covers the photo, in percent. */
        strength: z.number().min(0).max(100).default(40),
      }),
    ])
    .optional(),
  border: z
    .strictObject({
      width: z.number().min(0).max(40),
      style: z.enum(['solid', 'dashed', 'dotted']).default('solid'),
      color: hexColorSchema,
    })
    .optional(),
  radius: z.number().min(0).max(400).optional(),
  shadow: z.enum(['none', 'soft', 'medium', 'strong']).optional(),
  padding: box(0).optional(),
  margin: box(-200).optional(),
  hide: z.array(z.enum(DEVICES)).max(3).optional(),
  /** Extra CSS classes, for people who add their own CSS. */
  className: z
    .string()
    .max(120)
    .regex(/^(?:[A-Za-z][\w-]*)(?: [A-Za-z][\w-]*)*$/, { error: 'dsb.className' })
    .optional(),
});
export type ElementStyle = z.infer<typeof elementStyleSchema>;
export type StyleBackground = NonNullable<ElementStyle['background']>;

/** A field inside a section: "title", "items.0.title", or "@forms.contact.title" for a form's own text. */
export const elementKeySchema = z
  .string()
  .regex(/^@?[A-Za-z][\w-]*(?:\.[\w-]+){0,5}$/)
  .max(120);

export const sectionElementsSchema = z.record(elementKeySchema, elementStyleSchema);

/** The element a marked value belongs to: a button's text ("cta~label") is part of the button ("cta"). */
export const elementKey = (path: string) => path.replace(/~.*$/, '');

/** Names an element on its page; the renderer writes it on the element and the CSS below points at it. */
export const styleId = (uid: string, key?: string) => (key ? `${uid}/${key}` : uid);

const SHADOW = {
  none: 'none',
  soft: '0 4px 14px rgb(0 0 0/.12)',
  medium: '0 12px 32px rgb(0 0 0/.2)',
  strong: '0 24px 60px rgb(0 0 0/.34)',
};
const SIDES = [
  ['top', 'block-start'],
  ['end', 'inline-end'],
  ['bottom', 'block-end'],
  ['start', 'inline-start'],
] as const;
const MEDIA: Record<StyleDevice, string> = {
  mobile: '(max-width:767px)',
  tablet: '(min-width:768px) and (max-width:1023px)',
  desktop: '(min-width:1024px)',
};
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const hex = (value: string) => (HEX.test(value) ? value : 'transparent');
const num = (value: number) => String(Math.round(Number(value) * 100) / 100);

/** A media address that cannot end the url("…") or the <style> element it is written into. */
const cssUrl = (url: string) =>
  `url("${url.replace(/["'()<>\\\s]/g, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)}")`;

function rgba(color: string, percent: number): string {
  const full = color.length === 4 ? color.replace(/[0-9a-f]/gi, '$&$&') : color;
  const part = (at: number) => parseInt(full.slice(at, at + 2), 16) || 0;
  return `rgb(${part(1)} ${part(3)} ${part(5)}/${num(percent)}%)`;
}

function declarations(style: ElementStyle, mediaUrl: (ref: string) => string): string[] {
  const out: string[] = [];
  const add = (name: string, value: string) => out.push(`${name}:${value}!important`);
  if (style.font)
    add(
      'font-family',
      style.font === 'heading' || style.font === 'body'
        ? `var(--font-${style.font})`
        : `'${style.font.replace(/[^A-Za-z0-9 -]/g, '')}',var(--font-body)`,
    );
  if (style.size !== undefined) {
    // Large sizes shrink on small screens, like the designs' own headings.
    const { size } = style;
    add(
      'font-size',
      size > 28 ? `clamp(${num(Math.max(22, size * 0.6))}px,${num(size / 11)}vw,${num(size)}px)` : `${num(size)}px`,
    );
  }
  if (style.weight !== undefined) add('font-weight', num(style.weight));
  if (style.lineHeight !== undefined) add('line-height', num(style.lineHeight));
  if (style.color) add('color', hex(style.color));
  if (style.align) add('text-align', style.align);
  const bg = style.background;
  if (bg?.type === 'color') add('background', hex(bg.color));
  if (bg?.type === 'gradient') add('background', `linear-gradient(${num(bg.angle)}deg,${hex(bg.from)},${hex(bg.to)})`);
  if (bg?.type === 'image') {
    const veil = rgba(bg.overlay, bg.strength);
    add('background', `linear-gradient(${veil},${veil}),${cssUrl(mediaUrl(bg.image))} center/cover no-repeat`);
  }
  if (style.border) add('border', `${num(style.border.width)}px ${style.border.style} ${hex(style.border.color)}`);
  if (style.radius !== undefined) add('border-radius', `${num(style.radius)}px`);
  if (style.shadow) add('box-shadow', SHADOW[style.shadow]);
  for (const name of ['padding', 'margin'] as const)
    for (const [key, css] of SIDES) {
      const value = style[name]?.[key];
      if (value !== undefined) add(`${name}-${css}`, `${num(value)}px`);
    }
  return out;
}

function rules(id: string, style: ElementStyle, mediaUrl: (ref: string) => string, hidden: string): string {
  const selector = `[data-dsb-s~="${id}"]`;
  const body = declarations(style, mediaUrl);
  const css = body.length ? `${selector}{${body.join(';')}}` : '';
  const text = [
    style.color ? `color:${hex(style.color)}!important` : '',
    style.align ? `text-align:${style.align}!important` : '',
  ].filter(Boolean);
  // Section-wide text settings reach the headings and paragraphs a design colours itself.
  const inner =
    !id.includes('/') && text.length
      ? `${selector} :is(h1,h2,h3,h4,p,li,dt,dd,blockquote,.eyebrow,.lead){${text.join(';')}}`
      : '';
  const hide = (style.hide ?? []).map((d) => `@media ${MEDIA[d]}{${selector}{${hidden}}}`).join('');
  return css + inner + hide;
}

export interface StyledSection {
  uid: string;
  style?: ElementStyle;
  elements?: Record<string, ElementStyle>;
}

/** CSS for the look settings of a page's sections; empty when there are none. */
export function sectionStylesCss(
  sections: readonly StyledSection[],
  mediaUrl: (ref: string) => string,
  /** What happens to an element on a device it is hidden on; the builder only fades it, so it can be found. */
  hidden = 'display:none!important',
): string {
  return sections
    .map((section) =>
      [
        section.style ? rules(styleId(section.uid), section.style, mediaUrl, hidden) : '',
        ...Object.entries(section.elements ?? {}).map(([key, style]) =>
          elementKeySchema.safeParse(key).success ? rules(styleId(section.uid, key), style, mediaUrl, hidden) : '',
        ),
      ].join(''),
    )
    .join('');
}

/** Font families named in the sections' look settings (beyond the site's own two). */
export function styleFonts(sections: readonly StyledSection[]): string[] {
  const names = new Set<string>();
  for (const section of sections)
    for (const style of [section.style, ...Object.values(section.elements ?? {})])
      if (style?.font && style.font !== 'heading' && style.font !== 'body') names.add(style.font);
  return [...names];
}
