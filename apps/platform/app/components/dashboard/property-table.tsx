'use client';
/** The listings table: filters kept in the address, actions on one listing, and changes to many at once. */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { Property } from '@dsb/schema';
import { uniqueSlug } from '../../../lib/content-model';
import type { DashKey } from '../../../lib/dashboard/i18n';
import { day, number } from '../../../lib/dashboard/format';
import { FILTER_KEYS, type Option, type PropertyFilter } from '../../../lib/dashboard/model';
import { mediaUrl } from '../builder/context';
import { useDash } from './context';
import { Badge, control, Empty, Head, Labelled, quiet, strong } from './ui';

export interface Row {
  id: number;
  title: string;
  place: string;
  type: string;
  status: string;
  statusKey: string;
  open: boolean;
  purpose: string;
  price: number;
  period: 'yearly' | 'monthly' | null;
  featured: boolean;
  labels: string[];
  agent: string;
  photo: string | null;
  added: string;
  previewPath: string;
}
export interface TableOptions {
  cities: Option[];
  types: Option[];
  statuses: Option[];
  purposes: Option[];
  labels: Option[];
  agents: Option[];
}
const SORTS = ['added-desc', 'added-asc', 'price-desc', 'price-asc', 'title-asc', 'id-asc'] as const;

export function PropertyTable({
  rows,
  matches,
  total,
  page,
  pages,
  filter,
  options,
  previewLang,
  hasPages,
  projects,
}: {
  rows: Row[];
  /** Ids of every listing the filters find, on all pages. */
  matches: number[];
  total: number;
  page: number;
  pages: number;
  filter: PropertyFilter;
  options: TableOptions;
  previewLang: 'en' | 'ar';
  /** The design has pages for single listings. */
  hasPages: boolean;
  projects: boolean;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const path = usePathname();
  const [loading, startLoading] = useTransition();
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [bulk, setBulk] = useState({ action: '', value: '' });
  const [text, setText] = useState({ q: filter.q ?? '', id: filter.id ?? '' });
  const filtered = FILTER_KEYS.some((key) => key !== 'sort' && filter[key]);

  // The filters last asked for: a second choice made while the first still loads adds to it.
  const asked = useRef(filter);
  useEffect(() => {
    if (!loading) asked.current = filter;
  }, [filter, loading]);
  const go = (next: PropertyFilter, toPage = 1) => {
    asked.current = next;
    const query = new URLSearchParams();
    for (const key of FILTER_KEYS) if (next[key]) query.set(key, next[key]);
    if (toPage > 1) query.set('page', String(toPage));
    startLoading(() => router.replace(query.size ? `${path}?${query}` : path, { scroll: false }));
  };
  const set = (key: keyof PropertyFilter, value: string) => go({ ...asked.current, ...text, [key]: value });

  const run = async (ids: number[], change: { action: string; value?: string | boolean }) => {
    setBusy(true);
    const reply = await send('dashboard/properties', 'POST', { ids, ...change });
    setBusy(false);
    if (!reply.ok) {
      if (reply.status === 422) toast(reply.body.problems?.[0]?.message?.[lang] ?? d('error.generic'), 'bad');
      return false;
    }
    toast(change.action === 'delete' ? d('deleted') : d('props.updated', { n: reply.body.key }));
    if (change.action === 'delete') setChosen(new Set());
    router.refresh();
    return true;
  };
  const duplicate = async (row: Row) => {
    setBusy(true);
    const reply = await fetch(`/api/sites/${siteId}/dashboard/properties?id=${row.id}`).catch(() => null);
    const found = (await reply?.json().catch(() => null)) as { property?: Property; slugs?: string[] } | null;
    if (!found?.property) {
      setBusy(false);
      return toast(d('error.generic'), 'bad');
    }
    const { property_id: _id, created_at: _at, updated_at: _up, ...copy } = found.property;
    const saved = await send('properties', 'POST', {
      property: {
        ...copy,
        featured: false,
        slug: uniqueSlug(copy.slug, found.slugs ?? []),
        title: {
          en: copy.title.en ? `${copy.title.en.slice(0, 140)} (copy)` : '',
          ar: copy.title.ar ? `${copy.title.ar.slice(0, 140)} (نسخة)` : '',
        },
      },
    });
    setBusy(false);
    if (!saved.ok) return;
    toast(d('props.duplicated'));
    router.push(`/sites/${siteId}/dashboard/properties/${saved.body.key}`);
  };

  const select = (key: 'city' | 'type' | 'status' | 'purpose' | 'label' | 'agent', list: Option[], label: DashKey) =>
    list.length ? (
      <Labelled label={d(label)}>
        {(id) => (
          <select
            id={id}
            data-filter={key}
            className={control}
            value={filter[key] ?? ''}
            onChange={(e) => set(key, e.target.value)}
          >
            <option value="">{d('all')}</option>
            {list.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </Labelled>
    ) : null;

  const all = rows.length > 0 && rows.every((r) => chosen.has(r.id));
  const toggle = (ids: number[], on: boolean) => {
    const next = new Set(chosen);
    for (const id of ids)
      if (on) next.add(id);
      else next.delete(id);
    setChosen(next);
  };
  const values =
    bulk.action === 'status'
      ? options.statuses
      : bulk.action === 'label' || bulk.action === 'unlabel'
        ? options.labels
        : bulk.action === 'agent'
          ? [{ value: '', label: d('none') }, ...options.agents]
          : null;
  const apply = async () => {
    const ids = [...chosen];
    if (bulk.action === 'delete') {
      if (confirm(d('props.confirmBulk', { n: ids.length }))) await run(ids, { action: 'delete' });
    } else if (bulk.action === 'feature' || bulk.action === 'unfeature')
      await run(ids, { action: 'featured', value: bulk.action === 'feature' });
    else if (bulk.action) await run(ids, { action: bulk.action, value: bulk.value || (values?.[0]?.value ?? '') });
  };
  const edit = (id: number) => `/sites/${siteId}/dashboard/properties/${id}`;

  return (
    <div data-page="properties" data-loading={loading || busy || undefined}>
      <Head title={d('nav.properties')} text={d('props.count', { n: matches.length, total })}>
        <a href={`/api/sites/${siteId}/dashboard/export?what=properties`} download className={quiet} data-export>
          {d('export.csv')}
        </a>
        <Link href={`/sites/${siteId}/dashboard/transfer`} className={quiet}>
          {d('io.import')}
        </Link>
        <Link href={`${path}/new`} className={strong} data-add-property>
          {d('props.add')}
        </Link>
      </Head>
      {!hasPages ? (
        <p className="mb-4 rounded-lg bg-raised px-3 py-2 text-sm text-muted" data-no-pages>
          {d('props.noPages')}{' '}
          {projects ? (
            <Link href={`/sites/${siteId}/content`} className="text-gold hover:underline">
              {d('props.projectsLink')}
            </Link>
          ) : null}
        </p>
      ) : null}

      <form
        role="search"
        data-filters
        className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-line bg-panel/90 p-4 md:grid-cols-4 2xl:grid-cols-6"
        onSubmit={(e) => {
          e.preventDefault();
          go({ ...asked.current, ...text });
        }}
      >
        <Labelled label={d('search')} className="col-span-2">
          {(id) => (
            <input
              id={id}
              type="search"
              name="q"
              data-filter="q"
              className={control}
              placeholder={d('props.q')}
              value={text.q}
              onChange={(e) => setText({ ...text, q: e.target.value })}
              onBlur={() => text.q !== (filter.q ?? '') && go({ ...asked.current, ...text })}
            />
          )}
        </Labelled>
        <Labelled label={d('props.id')}>
          {(id) => (
            <input
              id={id}
              name="id"
              data-filter="id"
              dir="ltr"
              inputMode="numeric"
              className={control}
              value={text.id}
              onChange={(e) => setText({ ...text, id: e.target.value })}
              onBlur={() => text.id !== (filter.id ?? '') && go({ ...asked.current, ...text })}
            />
          )}
        </Labelled>
        {select('city', options.cities, 'props.city')}
        {select('type', options.types, 'props.type')}
        {select('status', options.statuses, 'props.status')}
        {select('purpose', options.purposes, 'props.purpose')}
        <Labelled label={d('props.featured')}>
          {(id) => (
            <select
              id={id}
              data-filter="featured"
              className={control}
              value={filter.featured ?? ''}
              onChange={(e) => set('featured', e.target.value)}
            >
              <option value="">{d('all')}</option>
              <option value="yes">{d('yes')}</option>
              <option value="no">{d('no')}</option>
            </select>
          )}
        </Labelled>
        {select('label', options.labels, 'props.label')}
        {select('agent', options.agents, 'props.agent')}
        {(['from', 'to'] as const).map((key) => (
          <Labelled key={key} label={d(`props.${key}`)}>
            {(id) => (
              <input
                id={id}
                type="date"
                data-filter={key}
                className={control}
                defaultValue={filter[key] ?? ''}
                key={filter[key] ?? ''}
                onChange={(e) => (e.target.value || !e.target.validity.badInput) && set(key, e.target.value)}
              />
            )}
          </Labelled>
        ))}
        <Labelled label={d('props.sort')}>
          {(id) => (
            <select
              id={id}
              data-filter="sort"
              className={control}
              value={filter.sort ?? 'added-desc'}
              onChange={(e) => set('sort', e.target.value === 'added-desc' ? '' : e.target.value)}
            >
              {SORTS.map((sort) => (
                <option key={sort} value={sort}>
                  {d(`sort.${sort}`)}
                </option>
              ))}
            </select>
          )}
        </Labelled>
        <div className="flex items-end gap-2">
          <button type="submit" className={`${quiet} h-10`}>
            {d('search')}
          </button>
          {filtered ? (
            <button
              type="button"
              data-clear-filters
              className="h-10 text-sm text-muted hover:text-gold"
              onClick={() => {
                setText({ q: '', id: '' });
                go({ sort: asked.current.sort });
              }}
            >
              {d('props.clear')}
            </button>
          ) : null}
        </div>
      </form>

      {chosen.size ? (
        <div
          className="sticky top-2 z-20 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-gold/50 bg-raised px-3 py-2 text-sm"
          data-bulk
        >
          <span className="font-semibold">{d('props.selected', { n: chosen.size })}</span>
          {matches.length > chosen.size ? (
            <button type="button" className="text-gold hover:underline" onClick={() => setChosen(new Set(matches))}>
              {d('props.selectMatches', { n: matches.length })}
            </button>
          ) : null}
          <button type="button" className="text-muted hover:text-fg" onClick={() => setChosen(new Set())}>
            {d('props.clearSelection')}
          </button>
          <span className="ms-auto" />
          <select
            className={`${control} !w-auto`}
            aria-label={d('props.bulk')}
            data-bulk-action
            value={bulk.action}
            onChange={(e) => setBulk({ action: e.target.value, value: '' })}
          >
            <option value="">{d('props.bulk')}</option>
            <option value="status">{d('props.bulkStatus')}</option>
            <option value="feature">{d('props.feature')}</option>
            <option value="unfeature">{d('props.unfeature')}</option>
            {options.labels.length ? (
              <>
                <option value="label">{d('props.bulkLabel')}</option>
                <option value="unlabel">{d('props.bulkUnlabel')}</option>
              </>
            ) : null}
            {options.agents.length ? <option value="agent">{d('props.bulkAgent')}</option> : null}
            <option value="delete">{d('delete')}</option>
          </select>
          {values ? (
            <select
              className={`${control} !w-auto`}
              aria-label={d('props.bulk')}
              data-bulk-value
              value={bulk.value}
              onChange={(e) => setBulk({ ...bulk, value: e.target.value })}
            >
              {values.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          ) : null}
          <button
            type="button"
            className={strong}
            disabled={busy || !bulk.action}
            data-bulk-apply
            onClick={() => void apply()}
          >
            {d('props.apply')}
          </button>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <Empty text={d(total ? 'props.noMatch' : 'props.empty')}>
          {total ? null : (
            <Link href={`${path}/new`} className={strong}>
              {d('props.add')}
            </Link>
          )}
        </Empty>
      ) : (
        <div className={`rounded-xl border border-line bg-panel/90 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          <table className="w-full text-sm max-md:block" data-table>
            <thead className="max-md:block">
              <tr className="border-b border-line text-muted max-md:block max-md:px-3">
                <th className="w-10 py-2.5 ps-3 max-md:inline-block max-md:w-auto max-md:ps-0">
                  <input
                    type="checkbox"
                    className="size-4 accent-gold"
                    aria-label={d('props.selectAll')}
                    checked={all}
                    onChange={(e) =>
                      toggle(
                        rows.map((r) => r.id),
                        e.target.checked,
                      )
                    }
                  />
                </th>
                {(
                  ['props.listing', 'props.price', 'props.type', 'props.status', 'props.agent', 'props.date'] as const
                ).map((key) => (
                  <th
                    key={key}
                    className={`px-2 py-2.5 text-start font-normal max-md:hidden ${key === 'props.agent' || key === 'props.date' ? 'max-xl:hidden' : ''}`}
                  >
                    {d(key)}
                  </th>
                ))}
                <th className="py-2.5 pe-3 text-end font-normal max-md:hidden">{d('actions')}</th>
              </tr>
            </thead>
            <tbody className="max-md:block">
              {rows.map((row) => (
                <tr
                  key={row.id}
                  data-row={row.id}
                  data-status={row.statusKey}
                  data-featured={row.featured}
                  className="border-b border-line/60 last:border-0 max-md:grid max-md:grid-cols-[auto_1fr] max-md:gap-x-3 max-md:gap-y-1.5 max-md:p-3 md:align-middle"
                >
                  <td className="ps-3 max-md:p-0">
                    <input
                      type="checkbox"
                      className="size-4 accent-gold"
                      aria-label={d('props.select', { title: row.title })}
                      checked={chosen.has(row.id)}
                      onChange={(e) => toggle([row.id], e.target.checked)}
                    />
                  </td>
                  <td className="px-2 py-2.5 max-md:p-0">
                    <div className="flex items-center gap-3">
                      {row.photo ? (
                        <img
                          src={mediaUrl(siteId, row.photo)}
                          alt=""
                          loading="lazy"
                          width={72}
                          height={54}
                          className="h-13 w-18 shrink-0 rounded-md bg-raised object-cover"
                        />
                      ) : (
                        <span className="h-13 w-18 shrink-0 rounded-md bg-raised" />
                      )}
                      <div className="min-w-0">
                        <Link href={edit(row.id)} className="font-semibold hover:text-gold-strong" data-edit-row>
                          {row.title}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted">
                          <bdi dir="ltr">#{row.id}</bdi>
                          {row.place ? ` · ${row.place}` : ''}
                        </p>
                        {row.labels.length ? (
                          <p className="mt-1 flex flex-wrap gap-1">
                            {row.labels.map((label) => (
                              <Badge key={label} tone="warn">
                                {label}
                              </Badge>
                            ))}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-2 py-2.5 max-md:col-start-2 max-md:p-0">
                    <span className="font-semibold">{d('sar', { n: number(row.price) })}</span>
                    <span className="block text-xs text-muted">
                      {row.purpose}
                      {row.period ? ` · ${d(row.period === 'yearly' ? 'props.perYear' : 'props.perMonth')}` : ''}
                    </span>
                  </td>
                  <td className="px-2 py-2.5 max-md:hidden">{row.type}</td>
                  <td className="px-2 py-2.5 max-md:col-start-2 max-md:p-0">
                    <select
                      className={`h-8 max-w-36 rounded-full border bg-transparent px-2 text-xs outline-none focus:ring-2 focus:ring-gold/40 [&>option]:bg-raised [&>option]:text-fg ${row.open ? 'border-ok/50 text-ok' : 'border-line text-muted'}`}
                      aria-label={`${d('props.status')} · ${row.title}`}
                      data-status-toggle
                      disabled={busy}
                      value={row.statusKey}
                      onChange={(e) => void run([row.id], { action: 'status', value: e.target.value })}
                    >
                      {options.statuses.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2.5 max-xl:hidden">{row.agent || <span className="text-muted">—</span>}</td>
                  <td className="whitespace-nowrap px-2 py-2.5 text-muted max-xl:hidden">{day(row.added, lang)}</td>
                  <td className="py-2.5 pe-3 max-md:col-start-2 max-md:p-0">
                    <div className="flex items-center gap-1 md:justify-end">
                      <button
                        type="button"
                        data-feature-toggle
                        aria-pressed={row.featured}
                        aria-label={`${d(row.featured ? 'props.unfeature' : 'props.feature')} · ${row.title}`}
                        title={d(row.featured ? 'props.unfeature' : 'props.feature')}
                        disabled={busy}
                        className={`grid size-9 place-items-center rounded-lg text-lg hover:bg-raised focus-visible:outline-2 focus-visible:outline-gold ${row.featured ? 'text-gold' : 'text-muted'}`}
                        onClick={() => void run([row.id], { action: 'featured', value: !row.featured })}
                      >
                        {row.featured ? '★' : '☆'}
                      </button>
                      <details className="relative" name="row-menu" data-row-menu>
                        <summary
                          aria-label={`${d('actions')} · ${row.title}`}
                          className="grid size-9 cursor-pointer list-none place-items-center rounded-lg text-lg text-muted hover:bg-raised focus-visible:outline-2 focus-visible:outline-gold [&::-webkit-details-marker]:hidden"
                        >
                          ⋯
                        </summary>
                        <div className="absolute end-0 top-10 z-30 grid min-w-44 gap-0.5 rounded-xl border border-line bg-raised p-1.5 text-start shadow-xl [&>*]:rounded-lg [&>*]:px-3 [&>*]:py-1.5 [&>*]:text-start [&>*:hover]:bg-panel">
                          <Link href={edit(row.id)}>{d('edit')}</Link>
                          <a
                            href={`/preview/${siteId}/${previewLang}/${row.previewPath}`}
                            target="_blank"
                            rel="noopener"
                          >
                            {d('view')}
                          </a>
                          <button type="button" data-duplicate disabled={busy} onClick={() => void duplicate(row)}>
                            {d('props.duplicate')}
                          </button>
                          <button
                            type="button"
                            data-delete
                            disabled={busy}
                            className="text-danger"
                            onClick={() => {
                              if (confirm(d('props.confirmDelete', { title: row.title })))
                                void run([row.id], { action: 'delete' });
                            }}
                          >
                            {d('delete')}
                          </button>
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm" data-pager>
          <button type="button" className={quiet} disabled={page <= 1} onClick={() => go(filter, page - 1)}>
            {d('props.prev')}
          </button>
          <span className="text-muted">{d('props.page', { n: page, total: pages })}</span>
          <button type="button" className={quiet} disabled={page >= pages} onClick={() => go(filter, page + 1)}>
            {d('props.next')}
          </button>
        </div>
      ) : null}
    </div>
  );
}
