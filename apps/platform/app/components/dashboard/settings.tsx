'use client';
/** Site settings: brand and contact, currencies, search engines and addresses, and links to other systems. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  CURRENCIES,
  type Currency,
  type PermalinkBase,
  type Problem,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { getAt, setAt, siteFieldValue, type SiteFieldGroup } from '../../../lib/builder-model';
import { moment, number } from '../../../lib/dashboard/format';
import type { DashKey } from '../../../lib/dashboard/i18n';
import { WEBHOOK_EVENTS, type WebhookEvent } from '../../../lib/dashboard/records';
import type { WebhookView } from '../../../lib/dashboard/webhooks';
import { Field } from '../builder/fields';
import { EditScope, useDash } from './context';
import {
  Badge,
  control,
  danger,
  Head,
  Labelled,
  Panel,
  quiet,
  SaveBar,
  strong,
  Tabs,
  useLeaveGuard,
  useSaveKey,
} from './ui';

type Tab = 'brand' | 'currencies' | 'seo' | 'integrations';
/** Set against the dollar by their central banks, so the riyal's rate is fixed too; the others move daily. */
const PEGGED: Partial<Record<Currency, number>> = { USD: 0.2667, AED: 0.9793, QAR: 0.9707, BHD: 0.1003, OMR: 0.1025 };

export function Settings({
  config,
  content,
  revision,
  groups,
  bases,
  webhooks,
  erp,
  address,
  start,
}: {
  config: SiteConfig;
  content: SiteContent;
  revision: number;
  groups: SiteFieldGroup[];
  /** Folders this design has pages in. */
  bases: PermalinkBase[];
  webhooks: WebhookView[];
  erp: 'connected' | 'not' | 'none';
  address: string;
  start: Tab;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>(start);
  const [draft, setDraft] = useState(config);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(config);
  useLeaveGuard(dirty && !saving);
  const change = (next: SiteConfig) => {
    setProblems([]);
    setDraft(next);
  };
  const save = async () => {
    if (saving || !dirty) return;
    const rateless = Object.entries(draft.currencies?.rates ?? {}).find(([, rate]) => !(Number(rate) > 0));
    if (rateless) return toast(d('cur.needRate', { c: rateless[0] }), 'bad');
    setSaving(true);
    const reply = await send('config', 'PUT', { revision, config: draft });
    if (reply.ok) {
      toast(d('saved'));
      router.refresh();
      return;
    }
    setSaving(false);
    if (reply.status === 422) {
      const found = (reply.body.problems as Problem[]) ?? [];
      setProblems(found);
      toast(found[0]?.message[lang] ?? d('error.invalid'), 'bad');
    }
  };
  useSaveKey(() => void save());

  const group = (id: string) => {
    const found = groups.find((g) => g.id === id);
    if (!found) return null;
    return (
      <Panel title={found.label[lang]} key={id} data-group={id}>
        <div className="grid gap-5">
          {found.fields.map((field) => (
            <Field
              key={field.path.join('.')}
              def={field.def}
              path={field.path}
              value={getAt(draft, field.path)}
              tokenDefault={field.tokenDefault}
              onChange={(value) => change(setAt(draft, field.path, siteFieldValue(field, value)))}
            />
          ))}
        </div>
      </Panel>
    );
  };

  const currencies = draft.currencies ?? { enabled: false, rates: {} };
  const setCurrencies = (next: typeof currencies) => change({ ...draft, currencies: next });
  const links = draft.permalinks ?? {};
  const title = draft.seo.title[lang] || draft.seo.title.en;

  return (
    <EditScope config={draft} content={content} problems={problems}>
      <div data-page="settings">
        <Head title={d('nav.settings')} />
        <Tabs
          current={tab}
          onPick={setTab}
          tabs={(['brand', 'currencies', 'seo', 'integrations'] as const).map((id) => ({ id, label: d(`set.${id}`) }))}
        />
        {tab === 'brand' ? (
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <div className="grid gap-5">
              {group('brand')}
              {group('colors')}
            </div>
            <div className="grid gap-5">
              {group('contact')}
              {group('languages')}
            </div>
          </div>
        ) : null}
        {tab === 'currencies' ? (
          <Panel text={d('cur.help')}>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                className="size-4 accent-gold"
                data-currency-switch
                checked={currencies.enabled}
                onChange={(e) => setCurrencies({ ...currencies, enabled: e.target.checked })}
              />
              {d('cur.switch')}
            </label>
            {currencies.enabled ? (
              <ul className="mt-4 divide-y divide-line/60 border-y border-line/60">
                {CURRENCIES.map((code) => {
                  const rate = currencies.rates[code];
                  const on = code in currencies.rates;
                  return (
                    <li
                      key={code}
                      data-currency-row={code}
                      className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-2 text-sm"
                    >
                      <label className="flex w-24 items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          className="size-4 accent-gold"
                          checked={on}
                          onChange={(e) => {
                            const { [code]: _gone, ...rest } = currencies.rates;
                            setCurrencies({
                              ...currencies,
                              // 0 stands for "not typed yet" and is refused when saving.
                              rates: e.target.checked ? { ...rest, [code]: PEGGED[code] ?? 0 } : rest,
                            });
                          }}
                        />
                        {code}
                      </label>
                      {on ? (
                        <>
                          <label className="flex items-center gap-2">
                            <span className="text-muted">{d('cur.rate')}</span>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              dir="ltr"
                              aria-label={`${d('cur.rate')} ${code}`}
                              className={`${control} !w-28`}
                              value={rate || ''}
                              onChange={(e) =>
                                setCurrencies({
                                  ...currencies,
                                  rates: { ...currencies.rates, [code]: Number(e.target.value) },
                                })
                              }
                            />
                            <span dir="ltr">{code}</span>
                          </label>
                          <span className="text-xs text-muted">
                            {rate ? d('cur.example', { n: `${code} ${number(Math.round(rate * 1_000_000))}` }) : ''}
                            {PEGGED[code] ? ` · ${d('cur.pegged')}` : ''}
                          </span>
                        </>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Panel>
        ) : null}
        {tab === 'seo' ? (
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <div className="grid gap-5">
              {group('seo')}
              <Panel title={d('seo.preview')}>
                <div
                  className="grid gap-0.5 rounded-lg bg-white p-4 text-[#202124]"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                >
                  <span className="truncate text-xs text-[#4d5156]" dir="ltr">
                    {address}
                  </span>
                  <span className="truncate text-lg text-[#1a0dab]">{title}</span>
                  <span className="line-clamp-2 text-sm text-[#4d5156]">
                    {draft.seo.description[lang] || draft.seo.description.en}
                  </span>
                </div>
              </Panel>
            </div>
            <Panel title={d('seo.links')} text={d('seo.linksHelp')}>
              <div className="grid gap-3">
                {bases.map((base) => (
                  <Labelled key={base} label={`/${base}/`}>
                    {(id) => (
                      <input
                        id={id}
                        dir="ltr"
                        data-permalink={base}
                        className={control}
                        placeholder={base}
                        maxLength={60}
                        value={links[base] ?? ''}
                        onChange={(e) => {
                          const { [base]: _gone, ...rest } = links;
                          const value = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
                          const next = value && value !== base ? { ...rest, [base]: value } : rest;
                          const { permalinks: _old, ...without } = draft;
                          change(Object.keys(next).length ? { ...draft, permalinks: next } : (without as SiteConfig));
                        }}
                      />
                    )}
                  </Labelled>
                ))}
                {problems
                  .filter((p) => p.path.startsWith('permalinks'))
                  .map((p) => (
                    <p key={p.path} className="text-xs text-danger">
                      {p.message[lang]}
                    </p>
                  ))}
              </div>
            </Panel>
          </div>
        ) : null}
        {tab === 'integrations' ? (
          <div className="grid gap-5">
            <Panel title={d('erp.title')}>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <Badge tone={erp === 'connected' ? 'good' : 'plain'}>{d(`erp.${erp}`)}</Badge>
                <Link href={`/sites/${siteId}/publish`} className="text-gold hover:underline">
                  {d('erp.manage')}
                </Link>
              </div>
            </Panel>
            <Webhooks hooks={webhooks} />
          </div>
        ) : null}
        {tab !== 'integrations' ? <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} /> : null}
      </div>
    </EditScope>
  );
}

function Webhooks({ hooks }: { hooks: WebhookView[] }) {
  const { lang, d, send, toast } = useDash();
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [events, setEvents] = useState<WebhookEvent[]>(['lead.created']);
  const [secret, setSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    await fn();
    setBusy(false);
    router.refresh();
  };
  const add = () =>
    run(async () => {
      const reply = await send('dashboard/webhooks', 'POST', { url, events });
      if (reply.ok) {
        setSecret(reply.body.secret);
        setUrl('');
        toast(d('saved'));
      } else if (reply.status === 422) {
        const key: Record<string, DashKey> = { url: 'hook.badUrl', events: 'hook.needEvent' };
        toast(d(key[reply.body.code as string] ?? 'hook.tooMany'), 'bad');
      }
    });
  return (
    <Panel title={d('hook.title')} text={d('hook.help')} data-webhooks>
      {hooks.length ? (
        <ul className="mb-5 divide-y divide-line/60 border-y border-line/60">
          {hooks.map((hook) => (
            <li key={hook.id} data-webhook={hook.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
              <div className="min-w-48 flex-1">
                <bdi dir="ltr" className="block break-all font-medium">
                  {hook.url}
                </bdi>
                <p className="text-xs text-muted">
                  {hook.events.map((event) => d(`event.${event}`)).join(lang === 'ar' ? '، ' : ', ')}
                </p>
                {hook.lastAt ? (
                  <p className={`text-xs ${hook.lastError ? 'text-danger' : 'text-muted'}`}>
                    {d('hook.last', { when: moment(hook.lastAt, lang) })}: {d(hook.lastError ? 'hook.bad' : 'hook.ok')}
                    {hook.lastError ? <bdi dir="ltr"> ({hook.lastError})</bdi> : null}
                  </p>
                ) : null}
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-gold"
                  checked={hook.active}
                  disabled={busy}
                  onChange={(e) =>
                    void run(async () => {
                      await send(`dashboard/webhooks/${hook.id}`, 'PATCH', { active: e.target.checked });
                    })
                  }
                />
                {d('packages.active')}
              </label>
              <button
                type="button"
                className={quiet}
                disabled={busy}
                data-test-webhook
                onClick={() =>
                  void run(async () => {
                    const reply = await send(`dashboard/webhooks/${hook.id}`, 'POST');
                    if (!reply.ok) return;
                    if (reply.body.ok) toast(d('hook.testOk'));
                    else toast(d('hook.testBad', { error: reply.body.error }), 'bad');
                  })
                }
              >
                {d('hook.test')}
              </button>
              <button
                type="button"
                className={danger}
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    if ((await send(`dashboard/webhooks/${hook.id}`, 'DELETE')).ok) toast(d('deleted'));
                  })
                }
              >
                {d('delete')}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mb-5 text-sm text-muted">{d('hook.empty')}</p>
      )}
      {secret ? (
        <p className="mb-5 rounded-lg border border-gold/50 bg-raised p-3 text-sm" data-webhook-secret>
          {d('hook.secret')}
          <code dir="ltr" className="mt-1 block break-all font-mono text-gold-strong">
            {secret}
          </code>
        </p>
      ) : null}
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Labelled label={d('hook.url')} className="max-w-xl">
          {(id) => (
            <input
              id={id}
              dir="ltr"
              name="webhook-url"
              className={control}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          )}
        </Labelled>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">{d('hook.events')}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {WEBHOOK_EVENTS.map((event) => (
              <label key={event} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4 accent-gold"
                  checked={events.includes(event)}
                  onChange={(e) => setEvents(e.target.checked ? [...events, event] : events.filter((x) => x !== event))}
                />
                {d(`event.${event}`)}
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className={`${strong} w-fit`} disabled={busy || !url}>
          {d('hook.add')}
        </button>
      </form>
    </Panel>
  );
}
