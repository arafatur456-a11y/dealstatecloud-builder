import { etagOf } from '../../../../../lib/content';
import { blankAgent } from '../../../../../lib/content-model';
import { loadDash } from '../../../../../lib/dashboard/load';
import { pick } from '../../../../../lib/dashboard/model';
import { People } from '../../../../components/dashboard/people';

export default async function AgentsPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { config, content, manifest, lang, d } = await loadDash(siteId);
  const { enabled, default: main } = config.site.languages;
  const agencies = new Map(content.agencies?.map((a) => [a.slug, pick(a.name, lang)]));
  return (
    <People
      kind="agent"
      items={content.agents.map((agent) => ({
        item: agent,
        etag: etagOf(agent),
        counts: d('agent.counts', { n: content.properties.filter((p) => p.agent === agent.slug).length }),
        note: [pick(agent.role, lang), agent.agency ? agencies.get(agent.agency) : ''].filter(Boolean).join(' · '),
      }))}
      config={config}
      content={content}
      blank={{ ...blankAgent(content), name: { en: '', ar: '' } }}
      previewBase={
        manifest.pages.includes('agent') ? `/preview/${siteId}/${enabled.includes(lang) ? lang : main}/agents/` : null
      }
    />
  );
}
