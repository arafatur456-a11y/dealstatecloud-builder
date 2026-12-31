'use client';
/**
 * Reviews and partner logos. They live in the sections of the site's pages that show them, so what is changed here
 * is what the visual builder shows, and the other way round.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { LeafFieldDef, Problem, SectionDef, SiteConfig, SiteContent } from '@dsb/schema';
import { getAt, moveItem, newSection, setAt, type Path } from '../../../lib/builder-model';
import type { ItemField } from '../../../lib/content-model';
import { pick, type ListPlace, type Showcase as What } from '../../../lib/dashboard/model';
import { mediaUrl } from '../builder/context';
import { ItemFields } from '../content/widgets';
import { EditScope, useDash } from './context';
import { danger, Empty, Head, Panel, quiet, SaveBar, Sheet, strong } from './ui';

type Item = Record<string, unknown>;

export function Showcase({
  what,
  config,
  content,
  revision,
  places,
  sections,
  addType,
}: {
  what: What;
  config: SiteConfig;
  content: SiteContent;
  revision: number;
  places: (ListPlace & { page: string; pageName: string })[];
  /** Definitions of the sections above, and of the one to add. */
  sections: SectionDef[];
  addType: string | null;
}) {
  const { siteId, lang, d, send, toast } = useDash();
  const router = useRouter();
  const [open, setOpen] = useState<{ place: ListPlace | null; at: number | null; draft: Item; before: string } | null>(
    null,
  );
  const [problems, setProblems] = useState<Problem[]>([]);
  const [saving, setSaving] = useState(false);
  const def = (type: string | null) => sections.find((s) => s.type === type);
  const listOf = (section: SectionDef | undefined, field: string) => {
    const spec = section?.fields[field];
    return spec?.kind === 'list' ? spec : null;
  };
  const addDef = def(addType);
  const addField = Object.entries(addDef?.fields ?? {}).find(([, f]) => f.kind === 'list')?.[0] ?? 'items';
  const pathOf = (p: ListPlace): Path => ['pages', p.page, 'sections', p.index, 'data', p.field];
  const itemsOf = (p: ListPlace) =>
    ((getAt(config, pathOf(p)) ?? def(p.type)?.defaults[p.field] ?? []) as Item[]).slice();

  const store = async (next: SiteConfig, prefix: string) => {
    setSaving(true);
    const reply = await send('config', 'PUT', { revision, config: next });
    setSaving(false);
    if (reply.ok) {
      toast(d('saved'));
      setOpen(null);
      router.refresh();
    } else if (reply.status === 422) {
      const all = (reply.body.problems as Problem[]) ?? [];
      const mine = all
        .filter((p) => p.path.startsWith(`${prefix}.`))
        .map((p) => ({ ...p, path: p.path.slice(prefix.length + 1) }));
      setProblems(mine);
      toast(mine.length ? d('error.invalid') : (all[0]?.message[lang] ?? d('error.generic')), 'bad');
    }
  };

  const write = (p: ListPlace, items: Item[], prefix = '') => {
    if (items.length) return store(setAt(config, pathOf(p), items), prefix);
    // A block needs one item at least; without any it goes.
    const old = getAt(config, ['pages', p.page, 'sections']) as unknown[];
    return store(
      setAt(
        config,
        ['pages', p.page, 'sections'],
        old.filter((_, i) => i !== p.index),
      ),
      prefix,
    );
  };

  const save = async () => {
    if (!open || saving) return;
    setProblems([]);
    if (open.place) {
      const items = itemsOf(open.place);
      const at = open.at ?? items.length;
      items[at] = open.draft;
      return write(open.place, items, [...pathOf(open.place), at].join('.'));
    }
    if (!addDef) return;
    const home = config.pages.home!;
    const section = newSection(addDef, home.sections, config);
    section.data = { ...section.data, [addField]: [open.draft] };
    // Before the closing sections (contact, footer), which end the page.
    const at = Math.max(1, home.sections.length - 1);
    const prefix = ['pages', 'home', 'sections', at, 'data', addField, 0].join('.');
    return store(
      setAt(
        config,
        ['pages', 'home', 'sections'],
        [...home.sections.slice(0, at), section, ...home.sections.slice(at)],
      ),
      prefix,
    );
  };

  const start = (place: ListPlace | null, at: number | null) => {
    const draft = place && at !== null ? structuredClone(itemsOf(place)[at]!) : {};
    if (at === null && what === 'reviews') draft.rating = 5;
    setProblems([]);
    setOpen({ place, at, draft, before: at === null ? '' : JSON.stringify(draft) });
  };
  const spec = open ? listOf(def(open.place?.type ?? addType), open.place?.field ?? addField) : null;
  const fields: ItemField[] = Object.entries(spec?.item ?? {}).map(([key, leaf]) => ({
    key,
    def: leaf as LeafFieldDef as ItemField['def'],
    optional: !(leaf as LeafFieldDef).required,
  }));
  const text = (value: unknown) =>
    typeof value === 'string' ? value : pick(value as { en: string; ar: string } | undefined, lang);
  const dirty = open !== null && JSON.stringify(open.draft) !== open.before;
  const addLabel = d(what === 'reviews' ? 'reviews.add' : 'partners.add');

  return (
    <div data-page={what}>
      <Head title={d(what === 'reviews' ? 'nav.reviews' : 'nav.partners')} />
      {places.length ? (
        <div className="grid gap-5">
          {places.map((place) => {
            const items = itemsOf(place);
            const max = listOf(def(place.type), place.field)?.max ?? 12;
            return (
              <Panel
                key={`${place.page}-${place.index}`}
                title={`${d('showcase.where')}: ${place.pageName}`}
                data-showcase={place.type}
              >
                <ul className="mb-4 divide-y divide-line/60 border-y border-line/60">
                  {items.map((item, at) => {
                    const photo = (item.logo ?? item.photo) as string | undefined;
                    return (
                      <li key={at} data-item={at} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                        {photo ? (
                          <img
                            src={mediaUrl(siteId, photo)}
                            alt=""
                            loading="lazy"
                            className="size-12 shrink-0 rounded-lg bg-raised object-contain"
                          />
                        ) : null}
                        <div className="min-w-48 flex-1">
                          <p className="font-semibold">{text(item.name)}</p>
                          {item.quote ? <p className="line-clamp-2 text-muted">{text(item.quote)}</p> : null}
                          {item.rating ? (
                            <p className="text-gold" aria-label={`${String(item.rating)} / 5`}>
                              {'★'.repeat(Math.round(Number(item.rating)))}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className={quiet}
                            disabled={saving || at === 0}
                            aria-label={`${d('up')} ${text(item.name)}`}
                            onClick={() => void write(place, moveItem(items, at, at - 1))}
                          >
                            ↑
                          </button>
                          <button type="button" className={quiet} onClick={() => start(place, at)}>
                            {d('edit')}
                          </button>
                          <button
                            type="button"
                            className={danger}
                            disabled={saving}
                            onClick={() => {
                              if (confirm(d('showcase.confirm', { name: text(item.name) })))
                                void write(
                                  place,
                                  items.filter((_, i) => i !== at),
                                );
                            }}
                          >
                            {d('delete')}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {items.length < max ? (
                  <button type="button" className={strong} data-add-item onClick={() => start(place, null)}>
                    {addLabel}
                  </button>
                ) : (
                  <p className="text-sm text-muted">{d('showcase.full', { n: max })}</p>
                )}
              </Panel>
            );
          })}
        </div>
      ) : (
        <Empty
          text={`${d(what === 'reviews' ? 'reviews.empty' : 'partners.empty')} ${addDef ? d('showcase.first') : ''}`}
        >
          {addDef ? (
            <button type="button" className={strong} data-add-item onClick={() => start(null, null)}>
              {addLabel}
            </button>
          ) : null}
          <Link href={`/sites/${siteId}/edit`} className={quiet}>
            {d('editDesignHint')}
          </Link>
        </Empty>
      )}
      {open ? (
        <Sheet
          title={open.at === null ? d(what === 'reviews' ? 'reviews.new' : 'partners.new') : text(open.draft.name)}
          onClose={() => (!dirty || confirm(d('unsaved'))) && setOpen(null)}
        >
          <EditScope config={config} content={content} problems={problems}>
            <div className="grid gap-5">
              <ItemFields
                item={open.draft}
                fields={fields}
                onChange={(draft) => {
                  setProblems([]);
                  setOpen({ ...open, draft });
                }}
              />
            </div>
            <SaveBar dirty={dirty} saving={saving} onSave={() => void save()} />
          </EditScope>
        </Sheet>
      ) : null}
    </div>
  );
}
