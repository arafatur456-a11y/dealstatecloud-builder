'use client';
/** Add or edit one property: every field in both languages, photos, the site's own labels, places and fields. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  describeIssue,
  propertySchema,
  type LocalizedText,
  type Problem,
  type Property,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { contentT } from '../../../lib/content-i18n';
import { slugify, uniqueSlug, withValue } from '../../../lib/content-model';
import { placeRows, pick, type PlaceKind } from '../../../lib/dashboard/model';
import {
  changePurpose,
  choose,
  propertyGroups,
  type Draft,
  type GroupId,
} from '../../../lib/dashboard/property-fields';
import { GeoEditor, ItemFields, KeysEditor, PlainField } from '../content/widgets';
import { EditScope, useDash } from './context';
import { BothTexts, control, danger, Head, Panel, quiet, SaveBar, useLeaveGuard, useSaveKey } from './ui';

const PLACE_FIELD = { country: 'country', state: 'state', city: 'city', area: 'district' } as const;

export function PropertyForm({
  original,
  etag,
  config,
  content,
  features,
  previewPath,
}: {
  original: Draft;
  /** Null for a listing not saved yet. */
  etag: string | null;
  config: SiteConfig;
  content: SiteContent;
  features: { key: string; label: string }[];
  /** Where the saved listing shows in the preview. */
  previewPath: string | null;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const ct = useMemo(() => contentT(lang), [lang]);
  const groups = useMemo(() => propertyGroups(content), [content]);
  const [draft, setDraft] = useState(original);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [saving, setSaving] = useState(false);
  const [ownSlug, setOwnSlug] = useState(etag !== null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original);
  useLeaveGuard(dirty && !saving);
  const tax = content.taxonomies;
  const base = `/sites/${siteId}/dashboard/properties`;

  const change = (next: Draft) => {
    setProblems([]);
    if (next.slug !== draft.slug) setOwnSlug(true);
    // Until the address is typed it follows the English title.
    if (!ownSlug && next.title.en !== draft.title.en)
      next = {
        ...next,
        slug: uniqueSlug(
          slugify(next.title.en) || 'listing',
          content.properties.map((p) => p.slug),
        ),
      };
    if (next.purpose !== draft.purpose) next = changePurpose({ ...next, purpose: draft.purpose }, next.purpose);
    if (next.type !== draft.type) next = choose({ ...next, type: draft.type }, 'type', next.type, tax);
    if (next.status !== draft.status) next = choose({ ...next, status: draft.status }, 'status', next.status, tax);
    setDraft(next);
  };
  /** What the lists show: the site's own type and status where it has them. */
  const shown = {
    ...draft,
    type: (draft.subtype ?? draft.type) as Property['type'],
    status: (draft.substatus ?? draft.status) as Property['status'],
  };
  const fromShown = (next: Draft) =>
    change({
      ...next,
      type: next.type === shown.type ? draft.type : next.type,
      status: next.status === shown.status ? draft.status : next.status,
    });
  const pickName = (field: 'type' | 'status', next: Draft) => {
    // The base name of an own type is a choice too, though the base itself does not change.
    if (next[field] !== shown[field] && next[field] === draft[field]) {
      setProblems([]);
      setDraft(choose(draft, field, next[field], tax));
      return true;
    }
    return false;
  };
  const onFields = (next: Draft) => {
    if (!pickName('type', next) && !pickName('status', next)) fromShown(next);
  };

  const save = async () => {
    if (saving || !dirty) return;
    const checked = propertySchema.safeParse({ ...draft, property_id: draft.property_id ?? 1 });
    if (!checked.success) {
      setProblems(checked.error.issues.map((issue) => describeIssue(issue)));
      toast(d('error.invalid'), 'bad');
      return;
    }
    setSaving(true);
    const reply =
      etag === null
        ? await send('properties', 'POST', { property: draft })
        : await send(`properties/${draft.property_id}`, 'PUT', { etag, property: draft });
    if (reply.ok) {
      toast(d(etag === null ? 'prop.created' : 'saved'));
      if (etag === null) router.replace(`${base}/${reply.body.key}`);
      router.refresh();
      return; // The page comes back with the saved listing.
    }
    if (reply.status === 422) {
      setProblems((reply.body.problems as Problem[]) ?? []);
      toast(d('error.invalid'), 'bad');
    }
    setSaving(false);
  };
  useSaveKey(() => void save());

  const remove = async () => {
    if (!confirm(d('props.confirmDelete', { title: pick(draft.title, lang) }))) return;
    setSaving(true);
    const reply = await send(`properties/${draft.property_id}`, 'DELETE');
    if (!reply.ok && reply.status !== 404) return setSaving(false);
    toast(d('deleted'));
    router.replace(base);
    router.refresh();
  };

  const fields = (group: GroupId) => <ItemFields item={shown} fields={groups[group]} onChange={onFields} />;
  const places = useMemo(() => placeRows(content), [content]);
  const known = (kind: PlaceKind) => {
    const rows = places.filter((p) => p.kind === kind);
    if (!rows.length) return null;
    return (
      <select
        className={`${control} max-w-64`}
        value=""
        aria-label={`${d('prop.known')} · ${d(`place1.${kind}`)}`}
        data-place={kind}
        onChange={(e) => {
          const row = rows[Number(e.target.value)];
          if (row) change({ ...draft, [PLACE_FIELD[kind]]: row.name });
        }}
      >
        <option value="">{d('prop.known')}</option>
        {rows.map((row, i) => (
          <option key={i} value={i}>
            {pick(row.name, lang)}
            {row.parent ? ` · ${row.parent}` : ''}
          </option>
        ))}
      </select>
    );
  };
  const optionalPlace = (key: 'country' | 'state') => (
    <PlainField label={d(`prop.${key}`)} path={[key]}>
      <BothTexts
        name={d(`prop.${key}`)}
        value={draft[key] ?? { en: '', ar: '' }}
        onChange={(text: LocalizedText) => change(withValue(draft, key, text.en || text.ar ? text : undefined))}
      />
      {known(key)}
    </PlainField>
  );
  const setCustom = (key: string, value: string | number | boolean | undefined) => {
    const custom = { ...draft.custom };
    if (value === undefined || value === '') delete custom[key];
    else custom[key] = value;
    change(withValue(draft, 'custom', Object.keys(custom).length ? custom : undefined));
  };
  const [cityField, districtField] = groups.location;

  return (
    <EditScope config={config} content={content} problems={problems}>
      <div data-page="property" data-property={draft.property_id ?? 'new'}>
        <Link href={base} className="text-sm text-muted hover:text-gold">
          <span className="inline-block rtl:rotate-180">←</span> {d('prop.back')}
        </Link>
        <Head
          title={etag === null ? d('prop.new') : pick(original.title, lang)}
          text={draft.property_id ? d('prop.idNote', { n: draft.property_id }) : undefined}
        >
          {previewPath
            ? (['en', 'ar'] as const)
                .filter((l) => config.site.languages.enabled.includes(l))
                .map((l) => (
                  <a
                    key={l}
                    className={quiet}
                    href={`/preview/${siteId}/${l}/${previewPath}`}
                    target="_blank"
                    rel="noopener"
                  >
                    {d('view')} · {d(l === 'en' ? 'english' : 'arabic')}
                  </a>
                ))
            : null}
        </Head>
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="grid gap-5">
            <Panel title={d('prop.basics')}>
              <div className="grid gap-5">{fields('basics')}</div>
            </Panel>
            <Panel title={d('prop.media')}>
              <div className="grid gap-5">{fields('media')}</div>
            </Panel>
            <Panel title={d('prop.details')}>
              <div className="grid gap-5 sm:grid-cols-2">{fields('details')}</div>
            </Panel>
          </div>
          <div className="grid gap-5">
            <Panel title={d('prop.offer')}>
              <div className="grid gap-5">
                {fields('offer')}
                {draft.purpose === 'rent' ? (
                  <PlainField label={ct('property.rentPeriod')} path={['rent_period']}>
                    <select
                      className={control}
                      value={draft.rent_period ?? 'yearly'}
                      aria-label={ct('property.rentPeriod')}
                      onChange={(e) => change({ ...draft, rent_period: e.target.value as 'yearly' | 'monthly' })}
                    >
                      <option value="yearly">{ct('property.yearly')}</option>
                      <option value="monthly">{ct('property.monthly')}</option>
                    </select>
                  </PlainField>
                ) : null}
              </div>
            </Panel>
            <Panel title={d('prop.location')}>
              <div className="grid gap-5">
                {optionalPlace('country')}
                {optionalPlace('state')}
                <div className="grid gap-1.5">
                  <ItemFields item={shown} fields={[cityField!]} onChange={onFields} />
                  {known('city')}
                </div>
                <div className="grid gap-1.5">
                  <ItemFields item={shown} fields={[districtField!]} onChange={onFields} />
                  {known('area')}
                </div>
                <GeoEditor
                  label={ct('property.location')}
                  value={draft.geo}
                  path={['geo']}
                  ct={ct}
                  onChange={(geo) => change(withValue(draft, 'geo', geo))}
                />
              </div>
            </Panel>
            <Panel title={d('prop.tags')}>
              <div className="grid gap-5">
                <KeysEditor
                  label={ct('property.features')}
                  value={draft.features}
                  path={['features']}
                  suggestions={features}
                  ct={ct}
                  onChange={(next) => change({ ...draft, features: next })}
                />
                <PlainField label={d('tax.labels')} path={['labels']}>
                  {tax?.labels?.length ? (
                    <div className="flex flex-wrap gap-2">
                      {tax.labels.map((label) => {
                        const on = draft.labels?.includes(label.key) ?? false;
                        return (
                          <label
                            key={label.key}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${on ? 'border-gold bg-gold/15 text-gold-strong' : 'border-line text-muted'}`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={on}
                              onChange={() => {
                                const next = on
                                  ? draft.labels!.filter((k) => k !== label.key)
                                  : [...(draft.labels ?? []), label.key];
                                change(withValue(draft, 'labels', next.length ? next : undefined));
                              }}
                            />
                            {pick(label.label, lang)}
                          </label>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-muted">{d('prop.noLabels')}</p>
                  )}
                </PlainField>
              </div>
            </Panel>
            {tax?.fields?.length ? (
              <Panel title={d('prop.custom')}>
                <div className="grid gap-5">
                  {tax.fields.map((field) => {
                    const value = draft.custom?.[field.key];
                    const label = `${pick(field.label, lang)}${field.unit ? ` (${pick(field.unit, lang)})` : ''}`;
                    return (
                      <PlainField key={field.key} label={label} path={['custom', field.key]}>
                        {field.kind === 'select' || field.kind === 'toggle' ? (
                          <select
                            className={control}
                            aria-label={label}
                            value={String(value ?? '')}
                            onChange={(e) =>
                              setCustom(
                                field.key,
                                field.kind === 'toggle' && e.target.value ? e.target.value === 'true' : e.target.value,
                              )
                            }
                          >
                            <option value="">—</option>
                            {field.kind === 'toggle' ? (
                              <>
                                <option value="true">{d('yes')}</option>
                                <option value="false">{d('no')}</option>
                              </>
                            ) : (
                              field.options?.map((o) => (
                                <option key={o.value} value={o.value}>
                                  {pick(o.label, lang)}
                                </option>
                              ))
                            )}
                          </select>
                        ) : (
                          <input
                            className={control}
                            aria-label={label}
                            dir="auto"
                            type={field.kind === 'number' ? 'number' : 'text'}
                            step="any"
                            maxLength={300}
                            value={String(value ?? '')}
                            onChange={(e) =>
                              setCustom(
                                field.key,
                                field.kind === 'number' && e.target.value ? Number(e.target.value) : e.target.value,
                              )
                            }
                          />
                        )}
                      </PlainField>
                    );
                  })}
                </div>
              </Panel>
            ) : null}
            <Panel title={d('prop.people')}>
              <div className="grid gap-5">
                {fields('people')}
                {content.agencies?.length ? (
                  <PlainField label={d('props.agency')} path={['agency']}>
                    <select
                      className={control}
                      aria-label={d('props.agency')}
                      value={draft.agency ?? ''}
                      onChange={(e) => change(withValue(draft, 'agency', e.target.value || undefined))}
                    >
                      <option value="">{d('none')}</option>
                      {content.agencies.map((a) => (
                        <option key={a.slug} value={a.slug}>
                          {pick(a.name, lang)}
                        </option>
                      ))}
                    </select>
                  </PlainField>
                ) : null}
              </div>
            </Panel>
          </div>
        </div>
        <SaveBar dirty={dirty} saving={saving} onSave={() => void save()}>
          <p className="max-w-xl text-xs text-muted max-md:hidden">{d('prop.saveHint')}</p>
          {etag !== null ? (
            <button type="button" className={`${danger} ms-auto`} disabled={saving} onClick={() => void remove()}>
              {d('delete')}
            </button>
          ) : null}
        </SaveBar>
      </div>
    </EditScope>
  );
}
