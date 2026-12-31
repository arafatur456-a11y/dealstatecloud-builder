'use client';
/** Agents and agencies: a list, and a form for one of them. */
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  agencySchema,
  agentSchema,
  describeIssue,
  type Agency,
  type Agent,
  type FieldDef,
  type LocalizedText,
  type Problem,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { textDef } from '../../../lib/builder-model';
import { agentFields, slugify, uniqueSlug, withValue, type ItemField } from '../../../lib/content-model';
import { dashT } from '../../../lib/dashboard/i18n';
import type { DashKey } from '../../../lib/dashboard/i18n';
import { pick } from '../../../lib/dashboard/model';
import { mediaUrl } from '../builder/context';
import { ItemFields, PlainField } from '../content/widgets';
import { EditScope, useDash } from './context';
import { Badge, control, danger, Empty, Head, quiet, SaveBar, Sheet, strong, useSaveKey } from './ui';

const both = (key: DashKey): LocalizedText => ({ en: dashT('en')(key), ar: dashT('ar')(key) });
const plain = (key: DashKey, max: number) => textDef(both(key), { localized: false, max });
const agencyFields: ItemField[] = [
  { key: 'name', def: textDef(both('agency.name'), { max: 100, required: true }) },
  { key: 'slug', def: textDef(both('agency.slug'), { localized: false, max: 80, required: true }) },
  { key: 'logo', def: { kind: 'image', label: both('agency.logo'), required: false } as FieldDef, optional: true },
  { key: 'about', def: textDef(both('agency.about'), { max: 2000, multiline: true }), optional: true },
  { key: 'phone', def: plain('agency.phone', 16), optional: true },
  { key: 'whatsapp', def: plain('agency.whatsapp', 16), optional: true },
  { key: 'email', def: plain('agency.email', 200), optional: true },
  { key: 'website', def: plain('agency.website', 300), optional: true },
  { key: 'address', def: textDef(both('agency.address'), { max: 200 }), optional: true },
  { key: 'fal', def: plain('agency.fal', 10), optional: true },
];

type Kind = 'agent' | 'agency';
type Person = Agent | Agency;

export function People({
  kind,
  items,
  config,
  content,
  blank,
  previewBase,
}: {
  kind: Kind;
  items: { item: Person; etag: string; counts: string; note: string }[];
  config: SiteConfig;
  content: SiteContent;
  blank: Person;
  /** Preview address of the agents' pages, when the design has them. */
  previewBase: string | null;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const [open, setOpen] = useState<{ draft: Person; slug: string | null; etag: string | null; before: string } | null>(
    null,
  );
  const [problems, setProblems] = useState<Problem[]>([]);
  const [saving, setSaving] = useState(false);
  const api = kind === 'agent' ? 'agents' : 'dashboard/agencies';
  const edit = (found?: (typeof items)[number]) => {
    const draft = structuredClone(found?.item ?? blank);
    setProblems([]);
    setOpen({ draft, slug: found?.item.slug ?? null, etag: found?.etag ?? null, before: JSON.stringify(draft) });
  };
  const dirty = open !== null && JSON.stringify(open.draft) !== open.before;
  const close = () => {
    if (!dirty || confirm(d('unsaved'))) setOpen(null);
  };
  const change = (next: Person) => {
    if (!open) return;
    setProblems([]);
    // A new one's address follows its English name until it is typed.
    if (open.slug === null && next.name.en !== open.draft.name.en && next.slug === open.draft.slug)
      next = {
        ...next,
        slug: uniqueSlug(
          slugify(next.name.en) || kind,
          items.map((x) => x.item.slug),
        ),
      };
    setOpen({ ...open, draft: next });
  };
  const save = async () => {
    if (!open || saving) return;
    const parsed = (kind === 'agent' ? agentSchema : agencySchema).safeParse(open.draft);
    if (!parsed.success) {
      setProblems(parsed.error.issues.map((issue) => describeIssue(issue)));
      return toast(d('error.invalid'), 'bad');
    }
    setSaving(true);
    const reply = await send(open.slug === null ? api : `${api}/${open.slug}`, open.slug === null ? 'POST' : 'PUT', {
      etag: open.etag,
      [kind]: open.draft,
    });
    setSaving(false);
    if (reply.ok) {
      toast(d('saved'));
      setOpen(null);
      router.refresh();
    } else if (reply.status === 422) {
      setProblems((reply.body.problems as Problem[]) ?? []);
      toast(d('error.invalid'), 'bad');
    }
  };
  useSaveKey(() => void save());
  const remove = async (person: Person) => {
    if (!confirm(d(kind === 'agent' ? 'agent.confirm' : 'agency.confirm', { name: pick(person.name, lang) }))) return;
    const reply = await send(`${api}/${person.slug}`, 'DELETE');
    if (reply.ok) {
      toast(d('deleted'));
      router.refresh();
    }
  };
  const picture = (person: Person) => ('photo' in person ? person.photo : (person as Agency).logo);
  const addButton = (
    <button type="button" className={strong} data-add-person onClick={() => edit()}>
      {d(kind === 'agent' ? 'agent.add' : 'agency.add')}
    </button>
  );

  return (
    <div data-page={kind === 'agent' ? 'agents' : 'agencies'}>
      <Head
        title={d(kind === 'agent' ? 'nav.agents' : 'nav.agencies')}
        text={kind === 'agency' ? d('agency.note') : undefined}
      >
        {items.length ? addButton : null}
      </Head>
      {items.length ? (
        <ul className="divide-y divide-line/60 rounded-xl border border-line bg-panel/90">
          {items.map((found) => {
            const { item, counts, note } = found;
            const photo = picture(item);
            return (
              <li
                key={item.slug}
                data-person={item.slug}
                className="flex flex-wrap items-center gap-4 p-3 text-sm sm:px-4"
              >
                {photo ? (
                  <img
                    src={mediaUrl(siteId, photo)}
                    alt=""
                    loading="lazy"
                    width={52}
                    height={52}
                    className={`size-13 shrink-0 bg-raised ${kind === 'agent' ? 'rounded-full object-cover' : 'rounded-lg object-contain p-1'}`}
                  />
                ) : (
                  <span className="grid size-13 shrink-0 place-items-center rounded-full bg-raised font-semibold text-muted">
                    {pick(item.name, lang).slice(0, 1)}
                  </span>
                )}
                <div className="min-w-40 flex-1">
                  <button type="button" className="font-semibold hover:text-gold-strong" onClick={() => edit(found)}>
                    {pick(item.name, lang)}
                  </button>
                  <p className="text-xs text-muted">{note}</p>
                </div>
                <Badge>{counts}</Badge>
                <div className="flex items-center gap-3">
                  {previewBase ? (
                    <a href={`${previewBase}${item.slug}/`} target="_blank" rel="noopener" className={quiet}>
                      {d('view')}
                    </a>
                  ) : null}
                  <button type="button" className={quiet} data-edit-person onClick={() => edit(found)}>
                    {d('edit')}
                  </button>
                  <button type="button" className={danger} onClick={() => void remove(item)}>
                    {d('delete')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty text={d(kind === 'agent' ? 'agent.empty' : 'agency.empty')}>{addButton}</Empty>
      )}
      {open ? (
        <Sheet
          title={open.slug === null ? d(kind === 'agent' ? 'agent.add' : 'agency.add') : pick(open.draft.name, lang)}
          onClose={close}
        >
          <EditScope config={config} content={content} problems={problems}>
            <div className="grid gap-5">
              <ItemFields
                item={open.draft}
                fields={kind === 'agent' ? agentFields : agencyFields}
                onChange={(next) => change(next)}
              />
              {kind === 'agent' && content.agencies?.length ? (
                <PlainField label={d('props.agency')} path={['agency']}>
                  <select
                    className={control}
                    aria-label={d('props.agency')}
                    value={(open.draft as Agent).agency ?? ''}
                    onChange={(e) => change(withValue(open.draft, 'agency', e.target.value || undefined))}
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
            <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} />
          </EditScope>
        </Sheet>
      ) : null}
    </div>
  );
}
