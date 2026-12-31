import type { PageKey, PermalinkBase } from '@dsb/schema';
import { siteFieldGroups } from '../../../../../lib/builder-model';
import { getDb } from '../../../../../lib/db/index';
import { loadDash } from '../../../../../lib/dashboard/load';
import { listWebhooks } from '../../../../../lib/dashboard/webhooks';
import { erpBaseUrl } from '../../../../../lib/erp-sync';
import { Settings } from '../../../../components/dashboard/settings';

/** The pages that live in each folder. */
const FOLDERS: Record<PermalinkBase, PageKey[]> = {
  properties: ['listings', 'property'],
  projects: ['projects', 'project'],
  agents: ['agents', 'agent'],
  countries: ['countries', 'country'],
  destinations: ['destination'],
  insights: ['insight'],
  about: ['about'],
  contact: ['contact'],
  services: ['services'],
};
const TABS = ['brand', 'currencies', 'seo', 'integrations'] as const;

export default async function SettingsPage({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const { siteId } = await params;
  const { tab } = await searchParams;
  const { site, config, content, manifest, lang } = await loadDash(siteId);
  return (
    <Settings
      key={site.revision}
      config={config}
      content={content}
      revision={site.revision}
      groups={siteFieldGroups(manifest)}
      bases={(Object.keys(FOLDERS) as PermalinkBase[]).filter((base) =>
        FOLDERS[base].some((page) => manifest.pages.includes(page)),
      )}
      webhooks={await listWebhooks(getDb(), siteId)}
      erp={!erpBaseUrl() ? 'none' : site.connection === 'connected' ? 'connected' : 'not'}
      address={`${site.domain ?? 'https://…'}/${lang}/`}
      start={TABS.find((id) => id === tab) ?? 'brand'}
    />
  );
}
