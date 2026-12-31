/** What every dashboard page starts from: the owner's site, read once per request. */
import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import { templateManifest } from '../builder';
import { getDb } from '../db/index';
import { getT } from '../lang';
import { latestJob } from '../publish';
import { requireUser } from '../session';
import { siteForOwner } from '../sites';
import { dashT } from './i18n';

export const loadDash = cache(async (siteId: string) => {
  const user = await requireUser();
  const site = await siteForOwner(getDb(), siteId, user.id);
  if (!site) notFound();
  const { lang } = await getT();
  return {
    user,
    site,
    lang,
    d: dashT(lang),
    config: site.config as SiteConfig,
    content: site.content as SiteContent,
    manifest: templateManifest(site.templateId),
  };
});

/** Does the live site lack something that was saved? Counted from the moment the last publish began. */
export async function liveState(siteId: string) {
  const { site } = await loadDash(siteId);
  if (!site.publishedAt) return { published: false, changed: false, busy: false };
  const job = await latestJob(getDb(), siteId);
  const since = job?.status === 'done' ? job.createdAt : site.publishedAt;
  return {
    published: true,
    changed: site.updatedAt.getTime() > since.getTime(),
    busy: job?.status === 'queued' || job?.status === 'running',
  };
}
