'use client';
/** Packages and invoices: the owner's own records. Nothing is charged here. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { day, number } from '../../../lib/dashboard/format';
import { INVOICE_STATUSES, invoiceTotal, isOverdue, PERIODS } from '../../../lib/dashboard/records';
import type { InvoiceView, PackageView } from '../../../lib/dashboard/store';
import { useDash } from './context';
import { RecordForm } from './record-form';
import { Badge, control, Empty, Head, quiet, Sheet, strong, type Tone } from './ui';

function useRecords(kind: 'packages' | 'invoices') {
  const { d, send, toast } = useDash();
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  return {
    open,
    setOpen,
    done: () => {
      setOpen(null);
      router.refresh();
    },
    remove: async (id: string, question: string) => {
      if (!confirm(question)) return;
      const reply = await send(`dashboard/records/${kind}/${id}`, 'DELETE');
      if (!reply.ok) return;
      toast(d('deleted'));
      setOpen(null);
      router.refresh();
    },
    samples: async () => {
      const reply = await send('dashboard/samples', 'POST', { what: 'billing' });
      if (reply.ok) router.refresh();
    },
  };
}

export function Packages({ packages, canSample }: { packages: PackageView[]; canSample: boolean }) {
  const { siteId, lang, d } = useDash();
  const { open, setOpen, done, remove, samples } = useRecords('packages');
  const current = packages.find((p) => p.id === open);
  const nameOf = (p: PackageView) => (lang === 'ar' ? p.nameAr || p.nameEn : p.nameEn || p.nameAr);
  const add = (
    <button type="button" className={strong} data-add-record onClick={() => setOpen('new')}>
      {d('packages.add')}
    </button>
  );
  return (
    <div data-page="packages">
      <Head title={d('nav.packages')} text={d('billing.note')}>
        {packages.length ? (
          <>
            <a href={`/api/sites/${siteId}/dashboard/export?what=packages`} download className={quiet}>
              {d('export.csv')}
            </a>
            {add}
          </>
        ) : null}
      </Head>
      {packages.length ? (
        <ul className="divide-y divide-line/60 rounded-xl border border-line bg-panel/90">
          {packages.map((p) => (
            <li key={p.id} data-record={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
              <div className="min-w-48 flex-1">
                <button type="button" className="font-semibold hover:text-gold-strong" onClick={() => setOpen(p.id)}>
                  {nameOf(p)}
                </button>
                <p className="text-xs text-muted">
                  {d('packages.listings')}: {p.listings ?? d('packages.unlimited')} · {d('packages.featured')}:{' '}
                  {p.featured ?? d('packages.unlimited')}
                </p>
              </div>
              <p className="font-semibold">
                {d('sar', { n: number(p.priceSar) })}{' '}
                <span className="text-xs font-normal text-muted">{d(`period.${p.period}`)}</span>
              </p>
              <Badge tone={p.active ? 'good' : 'plain'}>{d(p.active ? 'packages.active' : 'packages.off')}</Badge>
              <button type="button" className={quiet} onClick={() => setOpen(p.id)}>
                {d('edit')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty text={d('packages.empty')}>
          {add}
          {canSample ? (
            <button type="button" className={quiet} data-samples onClick={() => void samples()}>
              {d('leads.sample')}
            </button>
          ) : null}
        </Empty>
      )}
      {open === 'new' || current ? (
        <Sheet key={open} title={current ? nameOf(current) : d('packages.add')} onClose={() => setOpen(null)}>
          <RecordForm
            kind="packages"
            id={current?.id ?? null}
            initial={{
              nameEn: current?.nameEn ?? '',
              nameAr: current?.nameAr ?? '',
              priceSar: current?.priceSar ?? '',
              period: current?.period ?? 'monthly',
              listings: current?.listings ?? '',
              featured: current?.featured ?? '',
              aboutEn: current?.aboutEn ?? '',
              aboutAr: current?.aboutAr ?? '',
              active: current?.active ?? true,
            }}
            fields={[
              { key: 'nameEn', label: d('tax.nameEn'), dir: 'ltr' },
              { key: 'nameAr', label: d('tax.nameAr'), dir: 'rtl' },
              { key: 'priceSar', label: d('packages.price'), kind: 'number' },
              {
                key: 'period',
                label: d('packages.period'),
                kind: 'select',
                options: PERIODS.map((value) => ({ value, label: d(`period.${value}`) })),
              },
              { key: 'listings', label: d('packages.listings'), kind: 'number', help: d('packages.unlimited') },
              { key: 'featured', label: d('packages.featured'), kind: 'number', help: d('packages.unlimited') },
              { key: 'aboutEn', label: d('packages.aboutEn'), kind: 'textarea', dir: 'ltr' },
              { key: 'aboutAr', label: d('packages.aboutAr'), kind: 'textarea', dir: 'rtl' },
              { key: 'active', label: d('packages.active'), kind: 'check' },
            ]}
            onDone={done}
            onDelete={
              current ? () => void remove(current.id, d('packages.confirm', { name: nameOf(current) })) : undefined
            }
          />
        </Sheet>
      ) : null}
    </div>
  );
}

const TONE: Record<InvoiceView['status'], Tone> = { draft: 'plain', sent: 'warn', paid: 'good', cancelled: 'plain' };

export function Invoices({
  invoices,
  packages,
  today,
  canSample,
}: {
  invoices: InvoiceView[];
  packages: PackageView[];
  today: string;
  canSample: boolean;
}) {
  const { siteId, lang, d } = useDash();
  const { open, setOpen, done, remove, samples } = useRecords('invoices');
  const [status, setStatus] = useState('');
  const current = invoices.find((i) => i.id === open);
  const sum = (kind: InvoiceView['status']) =>
    invoices.filter((i) => i.status === kind).reduce((total, i) => total + invoiceTotal(i).total, 0);
  const found = invoices.filter((i) => !status || (status === 'overdue' ? isOverdue(i, today) : i.status === status));
  const add = (
    <button type="button" className={strong} data-add-record onClick={() => setOpen('new')}>
      {d('invoices.add')}
    </button>
  );
  return (
    <div data-page="invoices">
      <Head title={d('nav.invoices')} text={d('billing.note')}>
        {invoices.length ? (
          <>
            <a href={`/api/sites/${siteId}/dashboard/export?what=invoices`} download className={quiet} data-export>
              {d('export.csv')}
            </a>
            {add}
          </>
        ) : null}
      </Head>
      {invoices.length ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-x-8 gap-y-3 text-sm">
            <p>
              <span className="text-muted">{d('invoices.outstanding')} </span>
              <span className="font-semibold" data-outstanding>
                {d('sar', { n: number(sum('sent')) })}
              </span>
            </p>
            <p>
              <span className="text-muted">{d('invoices.received')} </span>
              <span className="font-semibold">{d('sar', { n: number(sum('paid')) })}</span>
            </p>
            <select
              className={`${control} ms-auto !w-auto`}
              aria-label={d('invoices.status')}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">{d('all')}</option>
              {[...INVOICE_STATUSES, 'overdue' as const].map((value) => (
                <option key={value} value={value}>
                  {d(`invoice.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-line bg-panel/90">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line text-muted">
                  {(
                    [
                      'invoices.number',
                      'invoices.customer',
                      'invoices.issued',
                      'invoices.due',
                      'invoices.total',
                      'invoices.status',
                    ] as const
                  ).map((key) => (
                    <th key={key} className="px-3 py-2.5 text-start font-normal">
                      {d(key)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {found.map((i) => {
                  const late = isOverdue(i, today);
                  return (
                    <tr key={i.id} data-record={i.id} className="border-b border-line/60 last:border-0">
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          className="font-semibold hover:text-gold-strong"
                          onClick={() => setOpen(i.id)}
                        >
                          <bdi dir="ltr">{i.number}</bdi>
                        </button>
                      </td>
                      <td className="px-3 py-2.5">{i.customer}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{day(i.issuedOn, lang)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-muted">{i.dueOn ? day(i.dueOn, lang) : '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                        {d('sar', { n: number(invoiceTotal(i).total) })}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={late ? 'bad' : TONE[i.status]}>
                          {d(late ? 'invoice.overdue' : `invoice.${i.status}`)}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <Empty text={d('invoices.empty')}>
          {add}
          {canSample ? (
            <button type="button" className={quiet} data-samples onClick={() => void samples()}>
              {d('leads.sample')}
            </button>
          ) : null}
        </Empty>
      )}
      {open === 'new' || current ? (
        <Sheet key={open} title={current?.number ?? d('invoices.add')} onClose={() => setOpen(null)}>
          <RecordForm
            kind="invoices"
            id={current?.id ?? null}
            initial={{
              number: current?.number ?? '',
              customer: current?.customer ?? '',
              email: current?.email ?? '',
              phone: current?.phone ?? '',
              packageId: current?.packageId ?? '',
              amountSar: current?.amountSar ?? '',
              vatPercent: current?.vatPercent ?? 15,
              status: current?.status ?? 'draft',
              issuedOn: current?.issuedOn ?? today,
              dueOn: current?.dueOn ?? '',
              paidOn: current?.paidOn ?? '',
              description: current?.description ?? '',
            }}
            fields={[
              { key: 'number', label: d('invoices.number'), dir: 'ltr', help: d('invoices.numberHelp') },
              { key: 'customer', label: d('invoices.customer') },
              { key: 'email', label: d('leads.email'), kind: 'email' },
              { key: 'phone', label: d('leads.phone'), kind: 'tel' },
              {
                key: 'packageId',
                label: d('invoices.package'),
                kind: 'select',
                options: [
                  { value: '', label: d('none') },
                  ...packages.map((p) => ({
                    value: p.id,
                    label: `${lang === 'ar' ? p.nameAr || p.nameEn : p.nameEn || p.nameAr} · ${number(p.priceSar)}`,
                  })),
                ],
              },
              {
                key: 'status',
                label: d('invoices.status'),
                kind: 'select',
                options: INVOICE_STATUSES.map((value) => ({ value, label: d(`invoice.${value}`) })),
              },
              { key: 'amountSar', label: d('invoices.amount'), kind: 'number' },
              { key: 'vatPercent', label: d('invoices.vat'), kind: 'number' },
              { key: 'issuedOn', label: d('invoices.issued'), kind: 'date' },
              { key: 'dueOn', label: d('invoices.due'), kind: 'date' },
              { key: 'paidOn', label: d('invoices.paid'), kind: 'date' },
              { key: 'description', label: d('invoices.description'), kind: 'textarea', wide: true },
            ]}
            onDone={done}
            onDelete={current ? () => void remove(current.id, d('invoices.confirm', { n: current.number })) : undefined}
          />
        </Sheet>
      ) : null}
    </div>
  );
}
