import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getDb } from '../../../../lib/db/index';
import { liveState, loadDash } from '../../../../lib/dashboard/load';
import { countNewLeads } from '../../../../lib/dashboard/store';
import { unsplashEnabled } from '../../../../lib/unsplash';
import { DashProvider } from '../../../components/dashboard/context';
import { DashNav, SiteBar } from '../../../components/dashboard/shell';

type Props = { children: ReactNode; params: Promise<{ siteId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { config, lang, d } = await loadDash((await params).siteId);
  return { title: `${config.brand.name[lang] || config.brand.name.en} · ${d('nav.label')}` };
}

export default async function DashboardLayout({ children, params }: Props) {
  const { siteId } = await params;
  const { config, content, manifest, site, lang } = await loadDash(siteId);
  const [live, newLeads] = await Promise.all([liveState(siteId), countNewLeads(getDb(), [siteId])]);
  const { enabled, default: main } = config.site.languages;
  return (
    <div data-dash className="py-4">
      <DashProvider siteId={siteId} lang={lang} photoSearch={unsplashEnabled()}>
        <SiteBar
          key={`${site.updatedAt.getTime()}-${live.changed}`}
          name={config.brand.name[lang] || config.brand.name.en}
          previewLang={enabled.includes(lang) ? lang : main}
          domain={site.domain}
          live={live}
        />
        <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <DashNav newLeads={newLeads} projects={manifest.pages.includes('project') || content.projects.length > 0} />
          <div className="min-w-0">{children}</div>
        </div>
      </DashProvider>
    </div>
  );
}
