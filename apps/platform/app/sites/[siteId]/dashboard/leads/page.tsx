import { getDb } from '../../../../../lib/db/index';
import { loadDash } from '../../../../../lib/dashboard/load';
import { pick } from '../../../../../lib/dashboard/model';
import { listLeads } from '../../../../../lib/dashboard/store';
import { Leads } from '../../../../components/dashboard/leads';

export default async function LeadsPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ open?: string }>;
}) {
  const { siteId } = await params;
  const { open } = await searchParams;
  const { content, lang } = await loadDash(siteId);
  return (
    <Leads
      leads={await listLeads(getDb(), siteId)}
      properties={content.properties.map((p) => ({ value: String(p.property_id), label: pick(p.title, lang) }))}
      agents={content.agents.map((a) => ({ value: a.slug, label: pick(a.name, lang) }))}
      openId={typeof open === 'string' ? open : null}
    />
  );
}
