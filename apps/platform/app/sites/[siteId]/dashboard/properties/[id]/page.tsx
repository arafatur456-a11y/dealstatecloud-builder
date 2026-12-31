import { notFound } from 'next/navigation';
import { etagOf } from '../../../../../../lib/content';
import { itemPagePath } from '../../../../../../lib/content-model';
import { featureNames } from '../../../../../../lib/dashboard/features';
import { loadDash } from '../../../../../../lib/dashboard/load';
import { PropertyForm } from '../../../../../components/dashboard/property-form';

export default async function PropertyPage({ params }: { params: Promise<{ siteId: string; id: string }> }) {
  const { siteId, id } = await params;
  const { site, config, content, manifest, lang } = await loadDash(siteId);
  const property = content.properties.find((p) => String(p.property_id) === id);
  if (!property) notFound();
  const etag = etagOf(property);
  return (
    <PropertyForm
      key={etag}
      original={property}
      etag={etag}
      config={config}
      content={content}
      features={featureNames(site.templateId, content, lang)}
      previewPath={itemPagePath(manifest.pages, { kind: 'property', slug: property.slug, project: property.project })}
    />
  );
}
