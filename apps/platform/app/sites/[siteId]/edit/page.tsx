import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fontFamilies } from '@dsb/renderer';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { templateManifest } from '../../../../lib/builder';
import { getDb } from '../../../../lib/db/index';
import { getT } from '../../../../lib/lang';
import { plainNames } from '../../../../lib/section-names';
import { sectionStarters } from '../../../../lib/section-starters';
import { requireUser } from '../../../../lib/session';
import { siteForOwner } from '../../../../lib/sites';
import { keptDesigns } from '../../../../lib/template-switch';
import { listTemplates } from '../../../../lib/templates';
import { unsplashEnabled } from '../../../../lib/unsplash';
import { Builder } from '../../../components/builder/builder';

export const metadata: Metadata = { title: 'Builder' };

export default async function EditPage({ params }: { params: Promise<{ siteId: string }> }) {
  const user = await requireUser();
  const { siteId } = await params;
  const [site, { lang }, keptIds] = await Promise.all([
    siteForOwner(getDb(), siteId, user.id),
    getT(),
    keptDesigns(getDb(), siteId),
  ]);
  if (!site) notFound();
  const config = site.config as SiteConfig;
  const kept = new Set(keptIds);
  return (
    <Builder
      // Another design is another editor: nothing of the old one's state stays.
      key={site.templateId}
      site={{ id: site.id, revision: site.revision, templateId: site.templateId }}
      manifest={plainNames(templateManifest(site.templateId))}
      config={config}
      content={site.content as SiteContent}
      lang={lang}
      starters={sectionStarters(site.templateId, config)}
      fonts={fontFamilies()}
      designs={listTemplates()
        .filter((design) => design.category === site.category)
        .map(({ id, name }) => ({ id, name, kept: kept.has(id) && id !== site.templateId }))}
      photoSearch={unsplashEnabled()}
    />
  );
}
