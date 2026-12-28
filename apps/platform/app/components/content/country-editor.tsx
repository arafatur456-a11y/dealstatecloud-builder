'use client';
/** One country (market): its page (/countries/<slug>/), its map pin, and what is on sale in its cities. */
import type { Country, Project, Property } from '@dsb/schema';
import type { CT } from '../../../lib/content-i18n';
import { countryFields } from '../../../lib/content-model';
import { GeoEditor, ItemFields } from './widgets';

export function CountryEditor({
  country,
  properties,
  projects,
  onChange,
  ct,
  lang,
}: {
  country: Country;
  properties: readonly Property[];
  projects: readonly Project[];
  onChange: (next: Country) => void;
  ct: CT;
  lang: 'en' | 'ar';
}) {
  const cities = new Set(country.cities.map((c) => c.name.en));
  const listings = properties.filter((p) => cities.has(p.city.en));
  const own = projects.filter((p) => cities.has(p.city.en));
  return (
    <div className="grid gap-5">
      <ItemFields item={country} fields={countryFields} onChange={onChange} />
      <GeoEditor
        label={ct('country.pin')}
        value={country.geo}
        path={['geo']}
        ct={ct}
        onChange={(geo) => geo && onChange({ ...country, geo })}
      />
      <div className="grid gap-1.5" data-country-listings={listings.length}>
        <h3 className="text-sm font-semibold">{ct('country.listings', { n: listings.length + own.length })}</h3>
        {listings.length + own.length ? (
          <ul className="grid gap-1 text-sm text-muted">
            {own.map((p) => (
              <li key={p.slug}>{p.name[lang] || p.slug}</li>
            ))}
            {listings.map((p) => (
              <li key={p.property_id}>
                {p.title[lang] || p.slug} <span className="text-xs">({p.status})</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{ct('country.noListings')}</p>
        )}
      </div>
    </div>
  );
}
