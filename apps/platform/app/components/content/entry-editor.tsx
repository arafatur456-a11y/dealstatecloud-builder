'use client';
/**
 * A destination (holiday homes, page /destinations/<slug>/: its pictures, map pin and the projects in its cities)
 * or an insight (article, page /insights/<slug>/).
 */
import type { Destination, Insight, Project } from '@dsb/schema';
import type { CT } from '../../../lib/content-i18n';
import { destinationFields, insightFields } from '../../../lib/content-model';
import { GeoEditor, ItemFields } from './widgets';

export function DestinationEditor({
  destination,
  projects,
  onChange,
  ct,
  lang,
}: {
  destination: Destination;
  projects: readonly Project[];
  onChange: (next: Destination) => void;
  ct: CT;
  lang: 'en' | 'ar';
}) {
  const cities = new Set(destination.cities.map((c) => c.name.en));
  const own = projects.filter((p) => cities.has(p.city.en));
  return (
    <div className="grid gap-5">
      <ItemFields item={destination} fields={destinationFields} onChange={onChange} />
      <GeoEditor
        label={ct('country.pin')}
        value={destination.geo}
        path={['geo']}
        ct={ct}
        onChange={(geo) => geo && onChange({ ...destination, geo })}
      />
      <div className="grid gap-1.5" data-destination-projects={own.length}>
        <h3 className="text-sm font-semibold">{ct('country.listings', { n: own.length })}</h3>
        {own.length ? (
          <ul className="grid gap-1 text-sm text-muted">
            {own.map((p) => (
              <li key={p.slug}>{p.name[lang] || p.slug}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{ct('country.noListings')}</p>
        )}
      </div>
    </div>
  );
}

export function InsightEditor({ insight, onChange }: { insight: Insight; onChange: (next: Insight) => void }) {
  return (
    <div className="grid gap-5">
      <ItemFields item={insight} fields={insightFields} onChange={onChange} />
    </div>
  );
}
