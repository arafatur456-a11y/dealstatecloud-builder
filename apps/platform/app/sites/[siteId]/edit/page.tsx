import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { templateManifest } from '../../../../lib/builder';
import { getDb } from '../../../../lib/db/index';
import { getT } from '../../../../lib/lang';
import { requireUser } from '../../../../lib/session';
import { siteForOwner } from '../../../../lib/sites';
import { Builder } from '../../../components/builder/builder';

export const metadata: Metadata = { title: 'Builder' };

export default async function EditPage({ params }: { params: Promise<{ siteId: string }> }) {
  const user = await requireUser();
  const { siteId } = await params;
  const site = await siteForOwner(getDb(), siteId, user.id);
  if (!site) notFound();
  const { lang } = await getT();
  return (
    <Builder
      site={{ id: site.id, erpSiteId: site.erpSiteId, revision: site.revision }}
      manifest={templateManifest(site.templateId)}
      config={site.config as SiteConfig}
      content={site.content as SiteContent}
      lang={lang}
    />
  );
}
