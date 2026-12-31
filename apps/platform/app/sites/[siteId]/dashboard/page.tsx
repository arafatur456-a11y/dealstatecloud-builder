import Link from 'next/link';
import { getDb } from '../../../../lib/db/index';
import { day, number } from '../../../../lib/dashboard/format';
import { loadDash } from '../../../../lib/dashboard/load';
import { names, nameIn, pick, statusKey } from '../../../../lib/dashboard/model';
import { listLeads, siteNumbers } from '../../../../lib/dashboard/store';
import { platformUrl } from '../../../../lib/publish';
import { Badge, Head, Panel } from '../../../components/dashboard/ui';
import { ViewsChart } from '../../../components/dashboard/views-chart';

export default async function OverviewPage({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { content, lang, d } = await loadDash(siteId);
  const db = getDb();
  const [stats, leads] = await Promise.all([siteNumbers(db, siteId), listLeads(db, siteId, 5)]);
  const base = `/sites/${siteId}/dashboard`;
  const { properties, agents } = content;
  const active = properties.filter((p) => p.status === 'available');
  const busy = new Set(active.map((p) => p.agent).filter(Boolean));
  const statuses = names(content.taxonomies).statuses;
  const recent = [...properties]
    .sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? '') || b.property_id - a.property_id)
    .slice(0, 5);

  const tiles: { id: string; label: string; value: string; note: string; href: string }[] = [
    {
      id: 'total',
      label: d('overview.total'),
      value: number(properties.length),
      note: '',
      href: `${base}/properties`,
    },
    {
      id: 'active',
      label: d('overview.active'),
      value: number(active.length),
      note: d('overview.activeNote'),
      href: `${base}/properties?status=available`,
    },
    {
      id: 'featured',
      label: d('overview.featured'),
      value: number(properties.filter((p) => p.featured).length),
      note: '',
      href: `${base}/properties?featured=yes`,
    },
    {
      id: 'views',
      label: d('overview.views'),
      value: number(stats.views),
      note: d('overview.30'),
      href: '#views',
    },
    {
      id: 'enquiries',
      label: d('overview.enquiries'),
      value: number(stats.leads),
      note: `${d('overview.30')} · ${d('overview.new', { n: stats.newLeads })}`,
      href: `${base}/leads`,
    },
    {
      id: 'agents',
      label: d('overview.agents'),
      value: number(agents.length),
      note: d('overview.agentsNote', { n: agents.filter((a) => busy.has(a.slug)).length }),
      href: `${base}/agents`,
    },
    {
      id: 'plan',
      label: d('overview.plan'),
      value: d('overview.planName'),
      note: d('overview.planNote'),
      href: '/pricing',
    },
  ];

  return (
    <div className="grid gap-5" data-page="overview">
      <Head title={d('nav.overview')}>
        <Link
          href={`${base}/properties/new`}
          className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink hover:bg-gold-strong"
        >
          {d('props.add')}
        </Link>
      </Head>
      {!platformUrl() ? (
        <p className="rounded-lg bg-raised px-3 py-2 text-sm text-muted" data-not-linked>
          {d('overview.notLinked')}
        </p>
      ) : null}
      <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-4">
        {tiles.map((tile) => (
          <li key={tile.id} data-kpi={tile.id} data-value={tile.value} className="bg-panel last:sm:col-span-2">
            <Link href={tile.href} className="block h-full px-4 py-4 transition hover:bg-raised">
              <span className="block text-sm text-muted">{tile.label}</span>
              <span className="mt-1 block text-2xl font-semibold">{tile.value}</span>
              {tile.note ? <span className="mt-0.5 block text-xs text-muted">{tile.note}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
      <Panel title={d('overview.chart')} text={d('overview.chartNote')} id="views">
        {stats.views ? (
          <ViewsChart series={stats.series} />
        ) : (
          <p className="py-6 text-sm text-muted">{d('overview.noViews')}</p>
        )}
        {stats.top.length ? (
          <div className="mt-5 border-t border-line pt-4">
            <h3 className="text-sm font-semibold">{d('overview.top')}</h3>
            <ul className="mt-2 grid gap-1 text-sm">
              {stats.top.map((page) => (
                <li key={page.path} className="flex justify-between gap-4">
                  <bdi dir="ltr" className="truncate text-muted">
                    {page.path}
                  </bdi>
                  <span className="tabular-nums">{number(page.views)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Panel>
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title={d('overview.latestLeads')}>
          {leads.length ? (
            <ul className="divide-y divide-line/60">
              {leads.map((lead) => (
                <li key={lead.id}>
                  <Link
                    href={`${base}/leads?open=${lead.id}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-gold-strong"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{lead.name}</span>
                      <span className="block truncate text-xs text-muted">{lead.message || lead.phone}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">{day(lead.receivedAt, lang)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{d('leads.empty')}</p>
          )}
        </Panel>
        <Panel title={d('overview.latestListings')}>
          {recent.length ? (
            <ul className="divide-y divide-line/60">
              {recent.map((p) => (
                <li key={p.property_id}>
                  <Link
                    href={`${base}/properties/${p.property_id}`}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-gold-strong"
                  >
                    <span className="truncate font-medium">{pick(p.title, lang)}</span>
                    <Badge tone={p.status === 'available' ? 'good' : 'plain'}>
                      {nameIn(statuses, statusKey(p), lang)}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">{d('props.empty')}</p>
          )}
        </Panel>
      </div>
    </div>
  );
}
