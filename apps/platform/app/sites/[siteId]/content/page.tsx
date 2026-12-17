import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadTemplate } from '@dsb/renderer';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { getDb } from '../../../../lib/db/index';
import { syncStatus } from '../../../../lib/erp-sync';
import { getT } from '../../../../lib/lang';
import { requireUser } from '../../../../lib/session';
import { siteForOwner } from '../../../../lib/sites';
import { ContentManager } from '../../../components/content/manager';

export const metadata: Metadata = { title: 'Projects & listings' };

/** Keys with labels in the design's strings ("amenity.pool" → pool), offered while typing. */
function keysWithLabels(strings: Record<string, string>, prefix: string) {
  return Object.entries(strings)
    .filter(([key]) => key.startsWith(prefix))
    .map(([key, label]) => ({ key: key.slice(prefix.length), label }))
    .filter((s) => /^[a-z][a-z0-9_]{0,39}$/.test(s.key));
}

export default async function ContentPage({ params }: { params: Promise<{ siteId: string }> }) {
  const user = await requireUser();
  const { siteId } = await params;
  const db = getDb();
  const site = await siteForOwner(db, siteId, user.id);
  if (!site) notFound();
  const { lang } = await getT();
  const template = loadTemplate(site.templateId);
  const strings = template.strings[lang];
  return (
    <ContentManager
      site={{ id: site.id, name: site.name }}
      pages={template.manifest.pages}
      config={site.config as SiteConfig}
      content={site.content as SiteContent}
      sync={await syncStatus(db, site.id)}
      lang={lang}
      suggestions={{
        amenities: keysWithLabels(strings, 'amenity.'),
        features: keysWithLabels(strings, 'feature.'),
      }}
    />
  );
}
