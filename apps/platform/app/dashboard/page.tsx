import type { Metadata } from 'next';
import Link from 'next/link';
import { dashT, type DashKey } from '../../lib/dashboard/i18n';
import { countNewLeads } from '../../lib/dashboard/store';
import { getDb } from '../../lib/db/index';
import { getT } from '../../lib/lang';
import { requireUser } from '../../lib/session';
import { listSites } from '../../lib/sites';
import { listTemplates } from '../../lib/templates';
import { deleteSiteAction } from '../actions';
import { ConfirmButton } from '../components/confirm-button';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return { title: t('dashboard.title') };
}

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ created?: string }> }) {
  const user = await requireUser();
  const { lang, t } = await getT();
  const { created } = await searchParams;
  const sites = await listSites(getDb(), user.id);
  const d = dashT(lang);
  const newLeads = await countNewLeads(
    getDb(),
    sites.map((site) => site.id),
  );
  const totals: [string, DashKey, number][] = [
    ['sites', 'my.sites', sites.length],
    ['published', 'my.published', sites.filter((site) => site.status === 'published').length],
    ['listings', 'my.listings', sites.reduce((n, site) => n + site.listings, 0)],
    ['leads', 'my.newLeads', newLeads],
  ];
  const templates = new Map(listTemplates().map((template) => [template.id, template]));
  const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', { dateStyle: 'medium' });

  return (
    <section className="py-6">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted">{t('dashboard.welcome', { name: user.name })}</p>
          <h1 className="mt-1 text-3xl font-semibold">{t('dashboard.title')}</h1>
        </div>
        <Link href="/onboarding" className="btn">
          {t('dashboard.new')}
        </Link>
      </div>

      {created && sites.some((site) => site.id === created) ? (
        <p role="status" className="mb-6 rounded-xl border border-ok/40 bg-ok/10 px-4 py-3 text-sm text-ok">
          {t('dashboard.created')}
        </p>
      ) : null}

      {sites.length === 0 ? (
        <div className="card text-center">
          <p className="mb-5 text-muted">{t('dashboard.empty')}</p>
          <Link href="/onboarding" className="btn">
            {t('dashboard.new')}
          </Link>
        </div>
      ) : (
        <>
          <dl className="mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
            {totals.map(([id, label, value]) => (
              <div key={id} className="bg-panel px-4 py-3" data-total={id} data-value={value}>
                <dt className="text-sm text-muted">{d(label)}</dt>
                <dd className="mt-0.5 text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <ul className="grid gap-5 md:grid-cols-2">
            {sites.map((site) => {
              const template = templates.get(site.templateId);
              const base = `/preview/${site.id}`;
              return (
                <li key={site.id} className="card grid gap-4" data-site={site.erpSiteId} data-site-id={site.id}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold">
                        {(lang === 'ar' ? site.nameAr : site.nameEn) || site.name}
                      </h2>
                      <p className="mt-0.5 text-sm text-muted">
                        {t(site.category === 'agent' ? 'category.agent' : 'category.developer')}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <span className="rounded-full border border-line px-3 py-1 text-xs text-muted">
                        {t(site.status === 'published' ? 'status.published' : 'status.draft')}
                      </span>
                      {site.publishedAt ? (
                        <span
                          data-connection={site.connection ?? 'not-connected'}
                          className={`rounded-full border px-3 py-1 text-xs ${
                            site.connection === 'connected'
                              ? 'border-ok/50 bg-ok/10 text-ok'
                              : site.connection === 'no-erp'
                                ? 'border-line text-muted'
                                : 'border-danger/40 bg-danger/10 text-danger'
                          }`}
                        >
                          {t(
                            site.connection === 'connected'
                              ? 'connection.connected'
                              : site.connection === 'no-erp'
                                ? 'connection.no-erp'
                                : 'connection.problem',
                          )}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                    <dt className="text-muted">{t('dashboard.design')}</dt>
                    <dd>{template?.name[lang] ?? site.templateId}</dd>
                    <dt className="text-muted">{t('dashboard.erpId')}</dt>
                    <dd>
                      <bdi dir="ltr" className="font-mono text-[0.85em]">
                        {site.erpSiteId}
                      </bdi>
                    </dd>
                    <dt className="text-muted">{d('my.listings')}</dt>
                    <dd>{site.listings}</dd>
                    <dt className="text-muted">{t('dashboard.updated')}</dt>
                    <dd>{date.format(site.updatedAt)}</dd>
                    {site.domain ? (
                      <>
                        <dt className="text-muted">{t('dashboard.site')}</dt>
                        <dd>
                          <a
                            href={site.domain}
                            target="_blank"
                            rel="noopener"
                            dir="ltr"
                            className="text-gold hover:underline"
                          >
                            {site.domain.replace(/^https:\/\//, '')}
                          </a>
                        </dd>
                      </>
                    ) : null}
                  </dl>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/sites/${site.id}/dashboard`} className="btn !py-1.5 text-sm" data-manage-site>
                      {d('my.manage')}
                    </Link>
                    <Link href={`/sites/${site.id}/edit`} className="btn-ghost !py-1.5 text-sm" data-edit-site>
                      {t('dashboard.edit')}
                    </Link>
                    <Link href={`/sites/${site.id}/content`} className="btn-ghost !py-1.5 text-sm" data-manage-content>
                      {t('dashboard.content')}
                    </Link>
                    <Link href={`/sites/${site.id}/publish`} className="btn-ghost !py-1.5 text-sm" data-publish-site>
                      {t('dashboard.publish')}
                    </Link>
                    <span className="ms-1 text-sm text-muted">{t('dashboard.preview')}:</span>
                    <a href={`${base}/ar/`} target="_blank" rel="noopener" className="btn-ghost !py-1.5 text-sm">
                      {t('dashboard.previewAr')}
                    </a>
                    <a href={`${base}/en/`} target="_blank" rel="noopener" className="btn-ghost !py-1.5 text-sm">
                      {t('dashboard.previewEn')}
                    </a>
                    <form action={deleteSiteAction} className="ms-auto">
                      <input type="hidden" name="id" value={site.id} />
                      <ConfirmButton
                        message={t('dashboard.deleteConfirm')}
                        className="text-sm text-danger hover:underline"
                      >
                        {t('dashboard.delete')}
                      </ConfirmButton>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
