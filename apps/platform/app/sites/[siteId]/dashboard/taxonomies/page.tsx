import type { Property } from '@dsb/schema';
import { taxonomiesEtag } from '../../../../../lib/dashboard/content-ops';
import { featureNames } from '../../../../../lib/dashboard/features';
import { loadDash } from '../../../../../lib/dashboard/load';
import { placeRows, statusKey, typeKey } from '../../../../../lib/dashboard/model';
import { TaxonomyManager } from '../../../../components/dashboard/taxonomies';

export default async function TaxonomiesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, content, lang } = await loadDash(siteId);
  const count = (keys: (p: Property) => string[]) => {
    const counts: Record<string, number> = {};
    for (const p of content.properties) for (const key of keys(p)) counts[key] = (counts[key] ?? 0) + 1;
    return counts;
  };
  return (
    <TaxonomyManager
      taxonomies={content.taxonomies ?? {}}
      etag={taxonomiesEtag(content)}
      counts={{
        types: count((p) => [typeKey(p)]),
        statuses: count((p) => [statusKey(p)]),
        purposes: count((p) => [p.purpose]),
        features: count((p) => p.features),
        labels: count((p) => p.labels ?? []),
        fields: count((p) => Object.keys(p.custom ?? {})),
      }}
      features={featureNames(site.templateId, content, lang)}
      places={placeRows(content)}
    />
  );
}
