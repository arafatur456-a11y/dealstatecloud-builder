/**
 * What the ERP property store receives for a site: one record per listing and per project unit, in the shape
 * of livix-crm-frontend lib/property-store.ts (propertyFromPush). The store keeps one text per field, so texts
 * carry both languages ("Riyadh · الرياض"): the ERP matches client requests by words in either language.
 */
import { publicPath } from '@dsb/renderer';
import type { LocalizedText, PageKey, SiteConfig, SiteContent } from '@dsb/schema';

/** The livix-saas version whose push contract this follows; the same value the bridge reports. */
export const ERP_PLUGIN_VERSION = '1.24.0';
export const ERP_CLIENT = 'dsb-platform/1.0.0';

export type ErpRecord = Record<string, string | number | boolean>;

const TYPE_AR: Record<string, string> = {
  apartment: 'شقة',
  villa: 'فيلا',
  townhouse: 'تاون هاوس',
  duplex: 'دوبلكس',
  penthouse: 'بنتهاوس',
  floor: 'دور',
  land: 'أرض',
  building: 'عمارة',
  office: 'مكتب',
  shop: 'محل',
  warehouse: 'مستودع',
  chalet: 'شاليه',
  farm: 'مزرعة',
};

/** Words the ERP looks for (lib/client-request.ts PROPERTY_STATUS_OPTIONS keys), in both languages. */
const STATUS_WORDS = {
  sale: 'For sale · للبيع',
  rent: 'For rent · للإيجار',
  ready: 'Ready · جاهز',
  offPlan: 'Off plan · على الخارطة',
  construction: 'Under construction · تحت الإنشاء',
  available: 'Available · متاح',
  reserved: 'Reserved · محجوز',
  sold: 'Sold · مباع',
  rented: 'Rented · مؤجر',
};

const PROJECT_STAGE: Record<string, string> = {
  'off-plan': STATUS_WORDS.offPlan,
  launching: STATUS_WORDS.offPlan,
  'under-construction': STATUS_WORDS.construction,
  delivered: STATUS_WORDS.ready,
};

/** "Riyadh · الرياض", the site's main language first; one text when they are the same or one is empty. */
export function bothLanguages(text: LocalizedText | undefined, first: 'en' | 'ar', max: number): string {
  if (!text) return '';
  const a = text[first].trim();
  const b = text[first === 'en' ? 'ar' : 'en'].trim();
  return (a && b && a !== b ? `${a} · ${b}` : a || b).slice(0, max);
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function pageUrl(config: SiteConfig, path: string): string {
  const domain = config.site.domain;
  return domain ? `${domain}/${config.site.languages.default}/${publicPath(config, path)}` : '';
}

/** Every record the ERP should hold for this site, by property_id. Units without an id are left out. */
export function erpRecords(
  config: SiteConfig,
  content: SiteContent,
  pages: readonly PageKey[],
): Map<number, ErpRecord> {
  const first = config.site.languages.default;
  const records = new Map<number, ErpRecord>();
  const projects = new Map(content.projects.map((p) => [p.slug, p]));

  for (const p of content.properties) {
    const url = pages.includes('property')
      ? pageUrl(config, `properties/${p.slug}/`)
      : p.project && projects.has(p.project)
        ? pageUrl(config, `projects/${p.project}/`)
        : pageUrl(config, '');
    records.set(p.property_id, {
      property_id: p.property_id,
      property_title: bothLanguages(p.title, first, 200),
      price_sar: p.price_sar,
      city: bothLanguages(p.city, first, 80),
      district: bothLanguages(p.district, first, 80),
      type: `${capitalize(p.type)} · ${TYPE_AR[p.type] ?? p.type}`,
      status: `${STATUS_WORDS[p.purpose]} · ${STATUS_WORDS[p.status]}`,
      bedrooms: p.bedrooms,
      master_bedrooms: p.master_bedrooms ?? 0,
      rooms: p.rooms ?? 0,
      bathrooms: p.bathrooms,
      garage: p.garage ?? 0,
      driver_room: p.driver_room ?? 0,
      area_sqm: p.area_sqm,
      land_area_sqm: p.land_area_sqm ?? 0,
      ...(p.near_park === undefined ? {} : { near_park: p.near_park }),
      features: p.features.join(', ').slice(0, 1000),
      url,
    });
  }

  for (const project of content.projects) {
    const types = new Map(project.unitTypes.map((t) => [t.id, t]));
    const name = bothLanguages(project.name, first, 150);
    for (const unit of project.units) {
      if (unit.property_id === undefined) continue;
      const type = types.get(unit.type);
      records.set(unit.property_id, {
        property_id: unit.property_id,
        property_title: `${name} – ${unit.id}`.slice(0, 200),
        price_sar: unit.price_sar,
        city: bothLanguages(project.city, first, 80),
        district: bothLanguages(project.district, first, 80),
        type: (type ? bothLanguages(type.label, first, 120) : unit.type).slice(0, 120),
        status: `${STATUS_WORDS.sale} · ${PROJECT_STAGE[project.status]} · ${STATUS_WORDS[unit.status]}`.slice(0, 120),
        bedrooms: type?.bedrooms ?? 0,
        master_bedrooms: 0,
        rooms: 0,
        bathrooms: 0,
        garage: 0,
        driver_room: 0,
        area_sqm: unit.area_sqm,
        land_area_sqm: 0,
        features: project.amenities.join(', ').slice(0, 1000),
        url: pageUrl(config, `projects/${project.slug}/`),
      });
    }
  }
  return records;
}

export interface ErpEvent {
  id: number;
  action: 'upsert' | 'delete';
  record: ErpRecord | null;
}

/** Upserts for new or changed records, deletes for records that are gone. */
export function erpChanges(before: Map<number, ErpRecord>, after: Map<number, ErpRecord>): ErpEvent[] {
  const events: ErpEvent[] = [];
  for (const [id, record] of after) {
    const old = before.get(id);
    if (!old || JSON.stringify(old) !== JSON.stringify(record)) events.push({ id, action: 'upsert', record });
  }
  for (const id of before.keys()) if (!after.has(id)) events.push({ id, action: 'delete', record: null });
  return events.sort((a, b) => a.id - b.id);
}

/** Gives every unit without one an ERP id after the highest id in use (listings and units share the range). */
export function assignUnitIds(content: SiteContent): SiteContent {
  let next =
    Math.max(
      0,
      ...content.properties.map((p) => p.property_id),
      ...content.projects.flatMap((p) => p.units.map((u) => u.property_id ?? 0)),
    ) + 1;
  if (content.projects.every((p) => p.units.every((u) => u.property_id !== undefined))) return content;
  return {
    ...content,
    projects: content.projects.map((project) => ({
      ...project,
      units: project.units.map((unit) => (unit.property_id === undefined ? { ...unit, property_id: next++ } : unit)),
    })),
  };
}
