import { etagOf } from '../../../../../lib/content';
import { loadDash } from '../../../../../lib/dashboard/load';
import { People } from '../../../../components/dashboard/people';

export default async function AgenciesPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { config, content, d } = await loadDash(siteId);
  return (
    <People
      kind="agency"
      items={(content.agencies ?? []).map((agency) => ({
        item: agency,
        etag: etagOf(agency),
        counts: d('agency.counts', {
          agents: content.agents.filter((a) => a.agency === agency.slug).length,
          listings: content.properties.filter((p) => p.agency === agency.slug).length,
        }),
        note: [agency.phone, agency.email].filter(Boolean).join(' · '),
      }))}
      config={config}
      content={content}
      blank={{ slug: 'agency', name: { en: '', ar: '' } }}
      previewBase={null}
    />
  );
}
