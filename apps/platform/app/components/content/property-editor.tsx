'use client';
/** One listing: what the site shows and what the ERP matches client requests against. */
import type { Agent, Project, Property } from '@dsb/schema';
import type { CT } from '../../../lib/content-i18n';
import { propertyFields, withValue, type NewProperty } from '../../../lib/content-model';
import { GeoEditor, inputClass, ItemFields, KeysEditor, PlainField } from './widgets';

export function PropertyEditor({
  property,
  projects,
  agents = [],
  onChange,
  ct,
  features,
}: {
  property: NewProperty & { property_id?: number };
  projects: readonly Project[];
  agents?: readonly Agent[];
  onChange: (next: NewProperty & { property_id?: number }) => void;
  ct: CT;
  features: { key: string; label: string }[];
}) {
  const fields = propertyFields(projects, agents);
  const before = fields.findIndex((f) => f.key === 'type');
  // Rent needs a period, sale has none; a sold listing is for sale and a rented one for rent.
  const change = (next: typeof property) => {
    if (next.purpose !== property.purpose) {
      next = { ...next, rent_period: next.purpose === 'rent' ? 'yearly' : null };
      if (next.status === 'sold' || next.status === 'rented') next = { ...next, status: 'available' };
    }
    onChange(next);
  };
  return (
    <div className="grid gap-5">
      {property.property_id ? (
        <p className="text-xs text-muted" dir="auto" data-erp-id={property.property_id}>
          {ct('property.id', { id: property.property_id })}
        </p>
      ) : null}
      <ItemFields item={property} fields={fields.slice(0, before)} onChange={change} />
      {property.purpose === 'rent' ? (
        <PlainField label={ct('property.rentPeriod')} path={['rent_period']}>
          <select
            className={`${inputClass} max-w-40`}
            value={property.rent_period ?? 'yearly'}
            onChange={(e) => change({ ...property, rent_period: e.target.value as 'yearly' | 'monthly' })}
          >
            <option value="yearly">{ct('property.yearly')}</option>
            <option value="monthly">{ct('property.monthly')}</option>
          </select>
        </PlainField>
      ) : null}
      <ItemFields item={property} fields={fields.slice(before)} onChange={change} />
      <KeysEditor
        label={ct('property.features')}
        value={property.features}
        path={['features']}
        suggestions={features}
        ct={ct}
        onChange={(next) => change({ ...property, features: next })}
      />
      <GeoEditor
        label={ct('property.location')}
        value={property.geo}
        path={['geo']}
        ct={ct}
        onChange={(geo) => change(withValue(property, 'geo', geo))}
      />
    </div>
  );
}

export type EditableProperty = Omit<Property, 'property_id'> & { property_id?: number };
