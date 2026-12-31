import { blankProperty } from '../../../../../../lib/content-model';
import { featureNames } from '../../../../../../lib/dashboard/features';
import { loadDash } from '../../../../../../lib/dashboard/load';
import { PropertyForm } from '../../../../../components/dashboard/property-form';

export default async function NewPropertyPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, config, content, lang } = await loadDash(siteId);
  return (
    <PropertyForm
      original={{ ...blankProperty(content), title: { en: '', ar: '' } }}
      etag={null}
      config={config}
      content={content}
      features={featureNames(site.templateId, content, lang)}
      previewPath={null}
    />
  );
}
