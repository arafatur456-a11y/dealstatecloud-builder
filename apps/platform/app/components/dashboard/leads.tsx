'use client';
/** The site's enquiries: from its published forms, or added by hand. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { moment } from '../../../lib/dashboard/format';
import { dashKey } from '../../../lib/dashboard/i18n';
import type { Option } from '../../../lib/dashboard/model';
import { LEAD_STATUSES } from '../../../lib/dashboard/records';
import type { LeadView } from '../../../lib/dashboard/store';
import { useDash } from './context';
import { RecordForm, type RecordField } from './record-form';
import { Badge, control, danger, Empty, Head, quiet, Sheet, strong, type Tone } from './ui';

const TONE: Record<LeadView['status'], Tone> = {
  new: 'warn',
  contacted: 'plain',
  qualified: 'plain',
  won: 'good',
  lost: 'bad',
};
const PER_PAGE = 50;

export function Leads({
  leads,
  properties,
  agents,
  openId,
}: {
  leads: LeadView[];
  properties: Option[];
  agents: Option[];
  openId: string | null;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(openId);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(PER_PAGE);
  const titles = useMemo(() => new Map(properties.map((p) => [p.value, p.label])), [properties]);
  const words = search.trim().toLowerCase();
  const found = leads.filter(
    (l) =>
      (!status || l.status === status) &&
      (!words || `${l.name} ${l.phone} ${l.email} ${l.message} ${l.note}`.toLowerCase().includes(words)),
  );
  const lead = leads.find((l) => l.id === open);
  const change = async (ids: string[], body: { status?: string; delete?: true }) => {
    if (body.delete && !confirm(d('leads.confirm', { n: ids.length }))) return;
    const reply = await send('dashboard/records/leads', 'PATCH', { ids, ...body });
    if (!reply.ok) return;
    toast(d(body.delete ? 'deleted' : 'saved'));
    if (body.delete) {
      setChosen(new Set());
      setOpen(null);
    }
    router.refresh();
  };
  const samples = async () => {
    const reply = await send('dashboard/samples', 'POST', { what: 'leads' });
    if (reply.ok) router.refresh();
  };
  const statuses = LEAD_STATUSES.map((value) => ({ value, label: d(`lead.${value}`) }));
  const fields: RecordField[] = [
    { key: 'name', label: d('leads.name') },
    { key: 'phone', label: d('leads.phone'), kind: 'tel' },
    { key: 'email', label: d('leads.email'), kind: 'email' },
    { key: 'status', label: d('leads.status'), kind: 'select', options: statuses },
    {
      key: 'propertyId',
      label: d('leads.property'),
      kind: 'select',
      options: [{ value: '', label: d('none') }, ...properties],
    },
    { key: 'agent', label: d('props.agent'), kind: 'select', options: [{ value: '', label: d('none') }, ...agents] },
    { key: 'message', label: d('leads.message'), kind: 'textarea', wide: true },
    { key: 'note', label: d('leads.note'), kind: 'textarea', wide: true },
  ];
  const add = (
    <button type="button" className={strong} data-add-lead onClick={() => setOpen('new')}>
      {d('leads.add')}
    </button>
  );

  return (
    <div data-page="leads">
      <Head title={d('nav.leads')}>
        <Link href={`/sites/${siteId}/dashboard/settings?tab=brand`} className={quiet}>
          {d('leads.contactSettings')}
        </Link>
        {leads.length ? (
          <>
            <a href={`/api/sites/${siteId}/dashboard/export?what=leads`} download className={quiet} data-export>
              {d('export.csv')}
            </a>
            {add}
          </>
        ) : null}
      </Head>
      {leads.length ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <input
              type="search"
              className={`${control} max-w-64`}
              aria-label={d('search')}
              placeholder={d('search')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className={`${control} !w-auto`}
              aria-label={d('leads.status')}
              data-lead-filter
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">{d('all')}</option>
              {statuses.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            {chosen.size ? (
              <div className="ms-auto flex flex-wrap items-center gap-2 text-sm" data-bulk>
                <span className="font-semibold">{d('props.selected', { n: chosen.size })}</span>
                <select
                  className={`${control} !w-auto`}
                  aria-label={d('props.bulkStatus')}
                  value=""
                  onChange={(e) => e.target.value && void change([...chosen], { status: e.target.value })}
                >
                  <option value="">{d('props.bulkStatus')}</option>
                  {statuses.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button type="button" className={danger} onClick={() => void change([...chosen], { delete: true })}>
                  {d('delete')}
                </button>
              </div>
            ) : null}
          </div>
          <ul className="divide-y divide-line/60 rounded-xl border border-line bg-panel/90">
            {found.slice(0, shown).map((l) => (
              <li
                key={l.id}
                data-lead={l.id}
                data-status={l.status}
                className="flex items-center gap-3 p-3 text-sm sm:px-4"
              >
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-gold"
                  aria-label={d('props.select', { title: l.name })}
                  checked={chosen.has(l.id)}
                  onChange={(e) => {
                    const next = new Set(chosen);
                    if (e.target.checked) next.add(l.id);
                    else next.delete(l.id);
                    setChosen(next);
                  }}
                />
                <button
                  type="button"
                  className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 text-start sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_9rem]"
                  data-open-lead
                  onClick={() => setOpen(l.id)}
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold hover:text-gold-strong">{l.name}</span>
                    <bdi dir="ltr" className="block truncate text-xs text-muted">
                      {l.phone || l.email}
                    </bdi>
                  </span>
                  <span className="min-w-0 text-muted">
                    <span className="block truncate">{l.message || l.form}</span>
                    {l.propertyId && titles.has(String(l.propertyId)) ? (
                      <span className="block truncate text-xs">{titles.get(String(l.propertyId))}</span>
                    ) : null}
                  </span>
                  <span className="text-xs text-muted">{moment(l.receivedAt, lang)}</span>
                </button>
                {l.source === 'sample' ? <Badge>{d('source.sample')}</Badge> : null}
                <Badge tone={TONE[l.status]}>{d(`lead.${l.status}`)}</Badge>
              </li>
            ))}
          </ul>
          {found.length > shown ? (
            <button type="button" className={`${quiet} mx-auto mt-4 flex`} onClick={() => setShown(shown + PER_PAGE)}>
              {d('props.next')}
            </button>
          ) : null}
        </>
      ) : (
        <Empty text={d('leads.empty')}>
          {add}
          <button type="button" className={quiet} data-samples onClick={() => void samples()}>
            {d('leads.sample')}
          </button>
        </Empty>
      )}
      {open === 'new' || lead ? (
        <Sheet key={open} title={lead ? lead.name : d('leads.new')} onClose={() => setOpen(null)}>
          {lead ? <LeadFacts lead={lead} property={titles.get(String(lead.propertyId))} /> : null}
          <RecordForm
            kind="leads"
            id={lead?.id ?? null}
            initial={{
              name: lead?.name ?? '',
              phone: lead?.phone ?? '',
              email: lead?.email ?? '',
              status: lead?.status ?? 'new',
              propertyId: lead?.propertyId ? String(lead.propertyId) : '',
              agent: lead?.agent ?? '',
              message: lead?.message ?? '',
              note: lead?.note ?? '',
            }}
            fields={fields}
            onDone={() => {
              setOpen(null);
              router.refresh();
            }}
            onDelete={lead ? () => void change([lead.id], { delete: true }) : undefined}
          />
        </Sheet>
      ) : null}
    </div>
  );
}

function LeadFacts({ lead, property }: { lead: LeadView; property: string | undefined }) {
  const { siteId, lang, d } = useDash();
  const digits = lead.phone.replace(/\D/g, '').replace(/^00/, '').replace(/^05/, '9665');
  const utm = Object.values(lead.details.utm ?? {})
    .filter(Boolean)
    .join(' · ');
  const page = /^https?:\/\//.test(lead.page) ? lead.page : null;
  return (
    <div className="mb-5 grid gap-4 border-b border-line pb-5 text-sm">
      <div className="flex flex-wrap gap-2">
        {digits.length >= 8 ? (
          <>
            <a
              href={`https://wa.me/${digits}`}
              target="_blank"
              rel="noopener noreferrer"
              className={strong}
              data-whatsapp
            >
              {d('leads.whatsapp')}
            </a>
            <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className={quiet}>
              {d('leads.call')}
            </a>
          </>
        ) : null}
        {lead.email ? (
          <a href={`mailto:${encodeURIComponent(lead.email).replace('%40', '@')}`} className={quiet}>
            {d('leads.email')}
          </a>
        ) : null}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
        <dt className="text-muted">{d('leads.received')}</dt>
        <dd>{moment(lead.receivedAt, lang)}</dd>
        <dt className="text-muted">{d('leads.source')}</dt>
        <dd>
          {d(dashKey(`source.${lead.source}`, 'source.website'))}
          {lead.form ? ` · ${lead.form}` : ''}
        </dd>
        {lead.propertyId && property ? (
          <>
            <dt className="text-muted">{d('leads.property')}</dt>
            <dd>
              <Link
                href={`/sites/${siteId}/dashboard/properties/${lead.propertyId}`}
                className="text-gold hover:underline"
              >
                {property}
              </Link>
            </dd>
          </>
        ) : null}
        {page ? (
          <>
            <dt className="text-muted">{d('leads.page')}</dt>
            <dd className="min-w-0">
              <a
                href={page}
                target="_blank"
                rel="noopener noreferrer"
                dir="ltr"
                className="break-all text-gold hover:underline"
              >
                {page}
              </a>
            </dd>
          </>
        ) : null}
        {utm ? (
          <>
            <dt className="text-muted">{d('leads.campaign')}</dt>
            <dd dir="auto">{utm}</dd>
          </>
        ) : null}
        {(lead.details.answers ?? []).map((answer, i) => (
          <div key={i} className="contents">
            <dt className="text-muted">{answer.label[lang] || answer.label.en}</dt>
            <dd dir="auto">{typeof answer.value === 'boolean' ? d(answer.value ? 'yes' : 'no') : answer.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
