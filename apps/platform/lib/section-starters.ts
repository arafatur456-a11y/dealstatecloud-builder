/**
 * What a section holds right after it is added in the builder. Taken from the design's own demo where it uses that
 * section, else from another design's demo with this design's photos, so that nothing new starts out blank.
 */
import type { FieldDef, LeafFieldDef, SectionDef, SiteConfig } from '@dsb/schema';
import { designMedia, templateManifest } from './builder';
import { rename } from './sites';
import { listTemplates, starterBundle } from './templates';

type Data = Record<string, unknown>;
type Demo = { data: Data; names: { en: string; ar: string } };
export type SectionStarters = Record<string, Data>;

const demos = new Map<string, Map<string, Demo>>();

/** The first section of each type in a design's demo site. */
function demoSections(templateId: string): Map<string, Demo> {
  const hit = demos.get(templateId);
  if (hit) return hit;
  const { config } = starterBundle(templateId);
  const out = new Map<string, Demo>();
  for (const page of Object.values(config.pages as Record<string, { sections: { type: string; data: Data }[] }>))
    for (const section of page.sections)
      if (!out.has(section.type)) out.set(section.type, { data: section.data ?? {}, names: config.brand.name });
  demos.set(templateId, out);
  return out;
}

const PHOTO = /\.(jpe?g|png|webp|avif)$/i;

function fill(def: SectionDef, data: Data, own: boolean, photos: string[], pages: readonly string[]): Data {
  let next = 0;
  const photo = () => photos[next++ % photos.length];
  const value = (field: FieldDef | LeafFieldDef, current: unknown): unknown => {
    switch (field.kind) {
      case 'image':
        return own || current === undefined ? current : photo();
      case 'images':
        return own ? current : ((current as string[] | undefined) ?? []).map(photo).filter(Boolean);
      case 'link': {
        const link = current as { href?: string } | undefined;
        if (!link?.href || own) return current;
        const page = link.href.split(/[/#?]/)[1] ?? '';
        const known = link.href === '/' || (link.href.startsWith('/') && pages.includes(page));
        return { ...link, href: known ? link.href : '/contact/' };
      }
      case 'ref': {
        // Another design's demo listings are not on this site.
        const { ids: _ids, ...rest } = (current ?? {}) as Data;
        return rest;
      }
      case 'list':
        return ((current as Data[] | undefined) ?? []).map((item) => row(field.item, item));
      default:
        return current;
    }
  };
  const row = (fields: Record<string, FieldDef | LeafFieldDef>, from: Data): Data => {
    const out: Data = {};
    for (const [key, field] of Object.entries(fields)) {
      const filled = value(field, from[key]);
      if (filled !== undefined) out[key] = filled;
    }
    return out;
  };
  return row(def.fields, data);
}

/** Starting content for the sections of a site's design, by type; types without an entry use their defaults. */
export function sectionStarters(templateId: string, config: SiteConfig): SectionStarters {
  const manifest = templateManifest(templateId);
  const pictures = designMedia(templateId)
    .map((item) => item.path)
    .filter((path) => !/\.pdf$|logo|favicon|floor-?plan|plan-|icon|badge|partner|masterplan|\/og/i.test(path));
  // Photos where the design has them; some designs come with drawings only.
  const raster = pictures.filter((path) => PHOTO.test(path));
  const photos = raster.length ? raster : pictures;
  const others = listTemplates().map((t) => t.id);
  const out: SectionStarters = {};
  for (const def of manifest.sections) {
    if (def.type.startsWith('dsb-')) continue;
    const mine = demoSections(templateId).get(def.type);
    const demo = mine ?? others.map((id) => demoSections(id).get(def.type)).find(Boolean);
    if (!demo) continue;
    const { names } = demo;
    const pairs: [string, string][] = [
      [names.en, config.brand.name.en],
      [names.ar, config.brand.name.ar],
      [names.en.split(' ')[0]!, config.brand.name.en],
      [names.ar.split(' ')[0]!, config.brand.name.ar],
    ];
    out[def.type] = rename(fill(def, demo.data, Boolean(mine), photos, manifest.pages), pairs) as Data;
  }
  // No demo opens with the shared hero (each design has its own).
  const hero = manifest.sections.find((s) => s.type === 'hero');
  if (hero && !out.hero && photos.length)
    out.hero = {
      ...hero.defaults,
      eyebrow: config.brand.name,
      title: { en: 'Find the home that fits your life', ar: 'اعثر على المنزل الذي يناسب حياتك' },
      image: photos[0],
      cta: { label: { en: 'Contact us', ar: 'تواصل معنا' }, href: '/contact/' },
    };
  const areas: [string, string][] = [
    ['City centre', 'وسط المدينة'],
    ['The north', 'الشمال'],
    ['By the sea', 'على البحر'],
    ['Family districts', 'أحياء عائلية'],
    ['New communities', 'مجتمعات جديدة'],
  ];
  const tiles = manifest.sections.find((s) => s.type === 'dsb-tiles');
  if (tiles && photos.length)
    out['dsb-tiles'] = {
      ...tiles.defaults,
      items: areas.map(([en, ar], i) => ({ title: { en, ar }, image: photos[i % photos.length] })),
    };
  const agent = manifest.sections.find((s) => s.type === 'dsb-agent-card');
  if (agent) {
    const portrait = photos.find((path) => /agent|portrait|founder|team|consult|leader/i.test(path)) ?? photos[0];
    out['dsb-agent-card'] = { ...agent.defaults, ...(portrait ? { image: portrait } : {}) };
  }
  return out;
}
