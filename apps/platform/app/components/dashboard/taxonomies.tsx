'use client';
/** The site's own names for types, statuses, features, labels and places, and its custom fields. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  CUSTOM_FIELD_KINDS,
  PLACE_KINDS,
  type CustomField,
  type LocalizedText,
  type Problem,
  type Taxonomies,
} from '@dsb/schema';
import { moveItem } from '../../../lib/builder-model';
import type { DashKey } from '../../../lib/dashboard/i18n';
import { names, pick, type PlaceKind, type PlaceRow } from '../../../lib/dashboard/model';
import { useDash } from './context';
import { BothTexts, control, danger, Head, Labelled, Panel, quiet, strong, Tabs } from './ui';

type Tab = 'types' | 'statuses' | 'purposes' | 'features' | 'labels' | 'places' | 'fields';
export interface TaxonomyCounts {
  types: Record<string, number>;
  statuses: Record<string, number>;
  purposes: Record<string, number>;
  features: Record<string, number>;
  labels: Record<string, number>;
  fields: Record<string, number>;
}
const EMPTY: LocalizedText = { en: '', ar: '' };
const keyFrom = (name: string, taken: string[]) => {
  const root =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+|_+$/g, '')
      .slice(0, 34) || 'item';
  let key = root;
  for (let n = 2; taken.includes(key); n += 1) key = `${root}_${n}`;
  return key;
};

export function TaxonomyManager({
  taxonomies,
  etag,
  counts,
  features,
  places,
}: {
  taxonomies: Taxonomies;
  etag: string;
  counts: TaxonomyCounts;
  features: { key: string; name: LocalizedText }[];
  places: PlaceRow[];
}) {
  const { d, lang, send, toast } = useDash();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('types');
  const [busy, setBusy] = useState(false);
  const known = names(taxonomies);

  const save = async (next: Taxonomies, dropFeatures: string[] = []) => {
    setBusy(true);
    const clean = Object.fromEntries(
      Object.entries(next).filter(([, list]) => (list as unknown[] | undefined)?.length),
    ) as Taxonomies;
    const reply = await send('dashboard/taxonomies', 'PUT', { etag, taxonomies: clean, dropFeatures });
    setBusy(false);
    if (reply.status === 422)
      toast((reply.body.problems as Problem[] | undefined)?.[0]?.message[lang] ?? d('error.invalid'), 'bad');
    if (reply.ok) {
      toast(d('saved'));
      router.refresh();
    }
    return reply.ok;
  };
  const sure = (used: number) => !used || confirm(d('tax.confirmDrop', { n: used }));

  /** Types, statuses and offers: what a base is called, and the site's own ones. */
  const based = (what: 'types' | 'statuses' | 'purposes', add?: DashKey) => {
    const list = known[what];
    const own = (taxonomies[what] ?? []) as NonNullable<Taxonomies['types']>;
    const store = (items: typeof own) => save({ ...taxonomies, [what]: items } as Taxonomies);
    const bases = list.filter((x) => !x.own).map((x) => ({ value: x.key, label: pick(x.label, lang) }));
    return (
      <>
        <NameList
          rows={list.map((x) => ({
            key: x.key,
            name: x.label,
            note: x.own ? `${d('tax.base')}: ${bases.find((b) => b.value === x.base)?.label ?? x.base}` : '',
            used: counts[what][x.key] ?? 0,
            removable: x.own,
          }))}
          busy={busy}
          onRename={(key, label) =>
            store([
              ...own.filter((x) => x.key !== key),
              { key, base: (own.find((x) => x.key === key)?.base ?? key) as never, label },
            ])
          }
          onRemove={async (key) => {
            if (sure(counts[what][key] ?? 0)) await store(own.filter((x) => x.key !== key));
          }}
        />
        {add ? (
          <AddName
            label={d(add)}
            busy={busy}
            bases={bases}
            onAdd={(label, base) =>
              store([
                ...own,
                {
                  key: keyFrom(
                    label.en,
                    list.map((x) => x.key),
                  ),
                  base: base as never,
                  label,
                },
              ])
            }
          />
        ) : null}
      </>
    );
  };

  const labels = taxonomies.labels ?? [];
  const ownFeatures = taxonomies.features ?? [];
  const help = `tax.${tab}Help` as DashKey;
  return (
    <div data-page="taxonomies">
      <Head title={d('nav.taxonomies')} />
      <Tabs
        current={tab}
        onPick={setTab}
        tabs={(['types', 'statuses', 'purposes', 'features', 'labels', 'places', 'fields'] as const).map((id) => ({
          id,
          label: d(`tax.${id}`),
        }))}
      />
      <Panel text={d(help)} key={`${tab}-${etag}`}>
        {tab === 'types' ? based('types', 'tax.addType') : null}
        {tab === 'statuses' ? based('statuses', 'tax.addStatus') : null}
        {tab === 'purposes' ? based('purposes') : null}
        {tab === 'features' ? (
          <>
            <NameList
              rows={features.map((f) => ({
                key: f.key,
                name: f.name,
                note: '',
                used: counts.features[f.key] ?? 0,
                removable: Boolean(counts.features[f.key]) || ownFeatures.some((x) => x.key === f.key),
              }))}
              busy={busy}
              onRename={(key, label) =>
                save({ ...taxonomies, features: [...ownFeatures.filter((x) => x.key !== key), { key, label }] })
              }
              onRemove={async (key) => {
                if (sure(counts.features[key] ?? 0))
                  await save({ ...taxonomies, features: ownFeatures.filter((x) => x.key !== key) }, [key]);
              }}
            />
            <AddName
              label={d('tax.addFeature')}
              busy={busy}
              onAdd={(label) =>
                save({
                  ...taxonomies,
                  features: [
                    ...ownFeatures,
                    {
                      key: keyFrom(
                        label.en,
                        features.map((f) => f.key),
                      ),
                      label,
                    },
                  ],
                })
              }
            />
          </>
        ) : null}
        {tab === 'labels' ? (
          <>
            <NameList
              rows={labels.map((l) => ({
                key: l.key,
                name: l.label,
                note: '',
                used: counts.labels[l.key] ?? 0,
                removable: true,
              }))}
              busy={busy}
              onRename={(key, label) =>
                save({ ...taxonomies, labels: labels.map((l) => (l.key === key ? { key, label } : l)) })
              }
              onRemove={async (key) => {
                if (sure(counts.labels[key] ?? 0))
                  await save({ ...taxonomies, labels: labels.filter((l) => l.key !== key) });
              }}
            />
            <AddName
              label={d('tax.addLabel')}
              busy={busy}
              onAdd={(label) =>
                save({
                  ...taxonomies,
                  labels: [
                    ...labels,
                    {
                      key: keyFrom(
                        label.en,
                        labels.map((l) => l.key),
                      ),
                      label,
                    },
                  ],
                })
              }
            />
          </>
        ) : null}
        {tab === 'places' ? <Places rows={places} taxonomies={taxonomies} save={save} busy={busy} /> : null}
        {tab === 'fields' ? (
          <Fields
            fields={taxonomies.fields ?? []}
            counts={counts.fields}
            busy={busy}
            save={(fields) => save({ ...taxonomies, fields })}
          />
        ) : null}
      </Panel>
    </div>
  );
}

interface NameRow {
  key: string;
  name: LocalizedText;
  note: string;
  used: number;
  removable: boolean;
}

function NameList({
  rows,
  busy,
  onRename,
  onRemove,
}: {
  rows: NameRow[];
  busy: boolean;
  onRename: (key: string, name: LocalizedText) => Promise<boolean>;
  onRemove: (key: string) => Promise<void>;
}) {
  const { d, lang, toast } = useDash();
  const [editing, setEditing] = useState<{ key: string; name: LocalizedText } | null>(null);
  const store = async () => {
    if (!editing) return;
    if (!editing.name.en.trim() || !editing.name.ar.trim()) return toast(d('tax.needNames'), 'bad');
    if (await onRename(editing.key, editing.name)) setEditing(null);
  };
  return (
    <ul className="divide-y divide-line/60 border-y border-line/60">
      {rows.map((row) => (
        <li key={row.key} data-term={row.key} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5 text-sm">
          {editing?.key === row.key ? (
            <>
              <div className="min-w-64 flex-1">
                <BothTexts
                  name={row.key}
                  value={editing.name}
                  max={60}
                  onChange={(name) => setEditing({ ...editing, name })}
                />
              </div>
              <button type="button" className={strong} disabled={busy} onClick={() => void store()}>
                {d('save')}
              </button>
              <button type="button" className={quiet} onClick={() => setEditing(null)}>
                {d('cancel')}
              </button>
            </>
          ) : (
            <>
              <span className="min-w-40 flex-1">
                <span className="font-medium">{pick(row.name, lang) || row.key}</span>
                <span className="ms-2 text-muted" lang={lang === 'ar' ? 'en' : 'ar'}>
                  <bdi>{row.name[lang === 'ar' ? 'en' : 'ar']}</bdi>
                </span>
                {row.note ? <span className="block text-xs text-muted">{row.note}</span> : null}
              </span>
              <span className="text-xs text-muted">{row.used ? d('agent.counts', { n: row.used }) : ''}</span>
              <button
                type="button"
                className={quiet}
                aria-label={`${d('rename')} ${pick(row.name, lang)}`}
                onClick={() => setEditing({ key: row.key, name: row.name })}
              >
                {d('rename')}
              </button>
              <span className="w-14 text-end">
                {row.removable ? (
                  <button
                    type="button"
                    className={danger}
                    disabled={busy}
                    aria-label={`${d('delete')} ${pick(row.name, lang)}`}
                    onClick={() => void onRemove(row.key)}
                  >
                    {d('delete')}
                  </button>
                ) : null}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function AddName({
  label,
  bases,
  busy,
  onAdd,
}: {
  label: string;
  bases?: { value: string; label: string }[];
  busy: boolean;
  onAdd: (name: LocalizedText, base: string) => Promise<boolean>;
}) {
  const { d, toast } = useDash();
  const [name, setName] = useState(EMPTY);
  const [base, setBase] = useState(bases?.[0]?.value ?? '');
  return (
    <form
      className="mt-5 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
      data-add-term
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.en.trim() || !name.ar.trim()) return toast(d('tax.needNames'), 'bad');
        void onAdd(name, base).then((ok) => ok && setName(EMPTY));
      }}
    >
      <div className="grid gap-1.5">
        <span className="text-sm font-medium">{label}</span>
        <BothTexts name={label} value={name} max={60} onChange={setName} />
      </div>
      {bases ? (
        <Labelled label={d('tax.base')}>
          {(id) => (
            <select id={id} className={control} value={base} onChange={(e) => setBase(e.target.value)}>
              {bases.map((b) => (
                <option key={b.value} value={b.value}>
                  {b.label}
                </option>
              ))}
            </select>
          )}
        </Labelled>
      ) : null}
      <button type="submit" className={`${strong} h-10`} disabled={busy}>
        {d('add')}
      </button>
    </form>
  );
}

function Places({
  rows,
  taxonomies,
  save,
  busy,
}: {
  rows: PlaceRow[];
  taxonomies: Taxonomies;
  save: (next: Taxonomies) => Promise<boolean>;
  busy: boolean;
}) {
  const { d, lang, send, toast } = useDash();
  const router = useRouter();
  const [kind, setKind] = useState<PlaceKind>('city');
  const [parent, setParent] = useState('');
  const mine = rows.filter((r) => r.kind === kind);
  const above = ({ country: null, state: 'country', city: 'state', area: 'city' } as const)[kind];
  const change = async (from: string, to: LocalizedText | null) => {
    const reply = await send('dashboard/places', 'POST', { kind, from, to });
    if (reply.ok) {
      toast(d('saved'));
      router.refresh();
    }
    return reply.ok;
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label={d('tax.places')}>
        {PLACE_KINDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={kind === id}
            data-place-kind={id}
            className={`${quiet} ${kind === id ? '!border-gold text-gold-strong' : ''}`}
            onClick={() => {
              setKind(id);
              setParent('');
            }}
          >
            {d(`place.${id}`)} <span className="text-xs text-muted">{rows.filter((r) => r.kind === id).length}</span>
          </button>
        ))}
      </div>
      <NameList
        key={kind}
        busy={busy}
        rows={mine.map((r) => ({
          key: r.name.en || r.name.ar,
          name: r.name,
          note: r.parent ? `${d('tax.parent')}: ${r.parent}` : '',
          used: r.used,
          removable: true,
        }))}
        onRename={(from, to) => change(from, to)}
        onRemove={async (from) => {
          if (mine.find((r) => (r.name.en || r.name.ar) === from)?.used) return toast(d('tax.placeUsed'), 'bad');
          await change(from, null);
        }}
      />
      <AddName
        key={`add-${kind}`}
        label={`${d('tax.addPlace')} · ${d(`place1.${kind}`)}`}
        busy={busy}
        onAdd={(name) =>
          save({
            ...taxonomies,
            places: [...(taxonomies.places ?? []), { kind, name, ...(parent ? { parent } : {}) }],
          })
        }
      />
      {above ? (
        <Labelled label={`${d('tax.parent')} (${d(`place1.${above}`)})`} className="mt-3 max-w-xs">
          {(id) => (
            <select id={id} className={control} value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">{d('none')}</option>
              {rows
                .filter((r) => r.kind === above)
                .map((r) => (
                  <option key={r.name.en || r.name.ar} value={r.name.en || r.name.ar}>
                    {pick(r.name, lang)}
                  </option>
                ))}
            </select>
          )}
        </Labelled>
      ) : null}
    </>
  );
}

const BLANK_FIELD = { label: EMPTY, kind: 'text' as CustomField['kind'], unit: EMPTY, options: '', show: true };

function Fields({
  fields,
  counts,
  save,
  busy,
}: {
  fields: CustomField[];
  counts: Record<string, number>;
  save: (fields: CustomField[]) => Promise<boolean>;
  busy: boolean;
}) {
  const { d, lang, toast } = useDash();
  const [form, setForm] = useState<(typeof BLANK_FIELD & { key?: string }) | null>(null);
  const open = (field?: CustomField) =>
    setForm(
      field
        ? {
            key: field.key,
            label: field.label,
            kind: field.kind,
            unit: field.unit ?? EMPTY,
            options: field.options?.map((o) => `${o.label.en} | ${o.label.ar}`).join('\n') ?? '',
            show: field.show,
          }
        : BLANK_FIELD,
    );
  const store = async () => {
    if (!form) return;
    if (!form.label.en.trim() || !form.label.ar.trim()) return toast(d('tax.needNames'), 'bad');
    const old = fields.find((f) => f.key === form.key);
    const taken: string[] = [];
    const options = form.options
      .split('\n')
      .map((line) => line.split('|').map((x) => x.trim()))
      .filter(([en]) => en)
      .map(([en, ar]) => {
        const label = { en: en!, ar: ar || en! };
        // A choice that keeps its English name keeps its value, so listings that use it do too.
        const value = old?.options?.find((o) => o.label.en === label.en)?.value ?? keyFrom(label.en, taken);
        taken.push(value);
        return { value, label };
      });
    const next: CustomField = {
      key:
        form.key ??
        keyFrom(
          form.label.en,
          fields.map((f) => f.key),
        ),
      label: form.label,
      kind: form.kind,
      show: form.show,
      ...(form.kind === 'number' && (form.unit.en || form.unit.ar) ? { unit: form.unit } : {}),
      ...(form.kind === 'select' ? { options } : {}),
    };
    if (await save(old ? fields.map((f) => (f.key === old.key ? next : f)) : [...fields, next])) setForm(null);
  };
  return (
    <>
      {fields.length ? (
        <ul className="divide-y divide-line/60 border-y border-line/60">
          {fields.map((field, index) => (
            <li key={field.key} data-term={field.key} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
              <span className="min-w-40 flex-1">
                <span className="font-medium">{pick(field.label, lang)}</span>
                <span className="block text-xs text-muted">
                  {d(`field.${field.kind}`)}
                  {counts[field.key] ? ` · ${d('agent.counts', { n: counts[field.key]! })}` : ''}
                </span>
              </span>
              <button
                type="button"
                className={quiet}
                disabled={busy || index === 0}
                aria-label={`${d('up')} ${pick(field.label, lang)}`}
                onClick={() => void save(moveItem(fields, index, index - 1))}
              >
                ↑
              </button>
              <button type="button" className={quiet} onClick={() => open(field)}>
                {d('edit')}
              </button>
              <button
                type="button"
                className={danger}
                disabled={busy}
                onClick={() => {
                  if (!counts[field.key] || confirm(d('tax.confirmDrop', { n: counts[field.key]! })))
                    void save(fields.filter((f) => f.key !== field.key));
                }}
              >
                {d('delete')}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {form ? (
        <form
          className="mt-5 grid gap-4 rounded-xl border border-line p-4"
          data-field-form
          onSubmit={(e) => {
            e.preventDefault();
            void store();
          }}
        >
          <div className="grid gap-1.5">
            <span className="text-sm font-medium">{d('agency.name')}</span>
            <BothTexts
              name={d('agency.name')}
              max={60}
              value={form.label}
              onChange={(label) => setForm({ ...form, label })}
            />
          </div>
          <Labelled label={d('tax.kind')} className="max-w-xs">
            {(id) => (
              <select
                id={id}
                className={control}
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as CustomField['kind'] })}
              >
                {CUSTOM_FIELD_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {d(`field.${kind}`)}
                  </option>
                ))}
              </select>
            )}
          </Labelled>
          {form.kind === 'number' ? (
            <div className="grid gap-1.5">
              <span className="text-sm font-medium">{d('tax.unit')}</span>
              <BothTexts
                name={d('tax.unit')}
                max={20}
                value={form.unit}
                onChange={(unit) => setForm({ ...form, unit })}
              />
            </div>
          ) : null}
          {form.kind === 'select' ? (
            <Labelled label={d('tax.options')} help={d('tax.optionsHelp')}>
              {(id) => (
                <textarea
                  id={id}
                  rows={4}
                  dir="auto"
                  className={`${control} h-auto py-2`}
                  value={form.options}
                  onChange={(e) => setForm({ ...form, options: e.target.value })}
                />
              )}
            </Labelled>
          ) : null}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-gold"
              checked={form.show}
              onChange={(e) => setForm({ ...form, show: e.target.checked })}
            />
            {d('tax.show')}
          </label>
          <div className="flex gap-2">
            <button type="submit" className={strong} disabled={busy}>
              {d('save')}
            </button>
            <button type="button" className={quiet} onClick={() => setForm(null)}>
              {d('cancel')}
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className={`${strong} mt-5`} data-add-field onClick={() => open()}>
          {d('tax.addField')}
        </button>
      )}
    </>
  );
}
