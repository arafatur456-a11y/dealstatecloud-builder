import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SiteConfig } from '@dsb/schema';
import { getDb } from '../../../../lib/db/index';
import { getT } from '../../../../lib/lang';
import { publishStatus } from '../../../../lib/publish';
import { requireUser } from '../../../../lib/session';
import { siteForOwner } from '../../../../lib/sites';
import { PublishPanel } from '../../../components/publish/publish-panel';

export const metadata: Metadata = { title: 'Publish' };

export default async function PublishPage({ params }: { params: Promise<{ siteId: string }> }) {
  const user = await requireUser();
  const { siteId } = await params;
  const db = getDb();
  const site = await siteForOwner(db, siteId, user.id);
  if (!site) notFound();
  const { lang } = await getT();
  const status = await publishStatus(db, site.id);
  if (!status) notFound();
  const config = site.config as SiteConfig;
  return (
    <PublishPanel
      site={{ id: site.id, erpSiteId: site.erpSiteId, name: config.brand.name[lang] }}
      initial={status}
      lang={lang}
    />
  );
}
