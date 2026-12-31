/** The property form: the fields every listing has, in the dashboard's groups, with the site's own names in the lists. */
import type { FieldDef, SiteContent, Taxonomies } from '@dsb/schema';
import { propertyFields, type ItemField, type NewProperty } from '../content-model';
import { names } from './model';

export type Draft = NewProperty & { property_id?: number };
export type GroupId = 'basics' | 'offer' | 'location' | 'details' | 'media' | 'people';

const GROUPS: Record<GroupId, string[]> = {
  basics: ['title', 'slug', 'description'],
  offer: ['purpose', 'price_sar', 'type', 'status', 'featured'],
  location: ['city', 'district'],
  details: [
    'area_sqm',
    'land_area_sqm',
    'bedrooms',
    'bathrooms',
    'master_bedrooms',
    'rooms',
    'garage',
    'driver_room',
    'near_park',
  ],
  media: ['gallery', 'floorplans', 'video'],
  people: ['agent', 'project'],
};

export function propertyGroups(content: SiteContent): Record<GroupId, ItemField[]> {
  const known = names(content.taxonomies);
  const options = { type: known.types, status: known.statuses, purpose: known.purposes };
  const fields = new Map(
    propertyFields(content.projects, content.agents).map((field) => {
      const list = options[field.key as keyof typeof options];
      if (!list) return [field.key, field];
      const def = { ...field.def, options: list.map(({ key, label }) => ({ value: key, label })) } as FieldDef;
      return [field.key, { ...field, def }];
    }),
  );
  return Object.fromEntries(
    Object.entries(GROUPS).map(([group, keys]) => [group, keys.map((key) => fields.get(key)).filter((f) => f)]),
  ) as Record<GroupId, ItemField[]>;
}

const drop = (p: Draft, key: 'subtype' | 'substatus'): Draft => {
  const { [key]: _gone, ...rest } = p;
  return rest;
};

/** Stores a chosen type or status: one of the site's own keeps the ERP's name for it beside its own. */
export function choose(p: Draft, field: 'type' | 'status', key: string, tax: Taxonomies | undefined): Draft {
  const list = names(tax)[field === 'type' ? 'types' : 'statuses'];
  const item = list.find((x) => x.key === key);
  if (!item) return p;
  const extra = field === 'type' ? 'subtype' : 'substatus';
  const next = { ...p, [field]: item.base } as Draft;
  return item.own ? { ...next, [extra]: key } : drop(next, extra);
}

/** Sale and rent go with a period and with statuses of their own. */
export function changePurpose(p: Draft, purpose: 'sale' | 'rent'): Draft {
  if (p.purpose === purpose) return p;
  const next: Draft = { ...p, purpose, rent_period: purpose === 'rent' ? 'yearly' : null };
  return next.status === 'sold' || next.status === 'rented'
    ? drop({ ...next, status: 'available' }, 'substatus')
    : next;
}
