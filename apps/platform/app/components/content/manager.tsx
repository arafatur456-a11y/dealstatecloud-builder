'use client';
/**
 * The projects, listings and agents manager: a list of the site's projects, listings and agents, an editor for one of them
 * (saved with Save or Ctrl+S), a live preview of its page, and the state of the ERP sync.
 */
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  agentSchema,
  countrySchema,
  describeIssue,
  destinationSchema,
  insightSchema,
  projectSchema,
  propertySchema,
  type Agent,
  type Country,
  type Destination,
  type Insight,
  type PageKey,
  type Problem,
  type Project,
  type Property,
  type SiteConfig,
  type SiteContent,
} from '@dsb/schema';
import { builderT } from '../../../lib/builder-i18n';
import { contentT, type CT } from '../../../lib/content-i18n';
import {
  blankAgent,
  blankCountry,
  blankDestination,
  blankInsight,
  blankProject,
  blankProperty,
  itemPagePath,
  propertyTypeLabel,
} from '../../../lib/content-model';
import type { Lang } from '../../../lib/i18n';
import { BuilderContext, type BuilderEnv, type MediaKind } from '../builder/context';
import { MediaLibrary } from '../builder/media-library';
import { PreviewFrame } from '../builder/preview-frame';
import { AgentEditor } from './agent-editor';
import { CountryEditor } from './country-editor';
import { DestinationEditor, InsightEditor } from './entry-editor';
import { ProjectEditor } from './project-editor';
import { PropertyEditor, type EditableProperty } from './property-editor';

export interface SyncState {
  state: 'synced' | 'waiting' | 'retrying' | 'failed' | 'no-erp' | null;
  syncedAt: string | null;
  error: string | null;
  pending: number;
  failed: number;
  erpConfigured: boolean;
}

interface Props {
  site: { id: string; name: string };
  pages: PageKey[];
  config: SiteConfig;
  content: SiteContent;
  sync: SyncState;
  lang: Lang;
  suggestions: { amenities: { key: string; label: string }[]; features: { key: string; label: string }[] };
}

type Kind = 'project' | 'property' | 'agent' | 'country' | 'destination' | 'insight';
type Tab = 'projects' | 'properties' | 'agents' | 'countries' | 'destinations' | 'insights';
const TAB_KIND: Record<Tab, Kind> = {
  projects: 'project',
  properties: 'property',
  agents: 'agent',
  countries: 'country',
  destinations: 'destination',
  insights: 'insight',
};
const KIND_API: Record<Kind, string> = {
  project: 'projects',
  property: 'properties',
  agent: 'agents',
  country: 'countries',
  destination: 'destinations',
  insight: 'insights',
};
/** Destinations and insights: edited by slug, with nothing else pointing at them. */
type EntryKind = 'destination' | 'insight';
const isEntry = (kind: Kind): kind is EntryKind => kind === 'destination' || kind === 'insight';
/** Items edited by slug (all but listings); all but insights are shown by name. */
type Named = Project | Agent | Country | Destination | Insight;
const nameOf = (item: Named, lang: 'en' | 'ar') => ('title' in item ? item.title[lang] : item.name[lang]) || item.slug;
interface Open {
  kind: Kind;
  /** Slug or property_id as stored; null for an item not saved yet. */
  key: string | null;
  etag: string | null;
  original: string;
  draft: Project | EditableProperty | Agent | Country | Destination | Insight;
}
type SaveState = 'idle' | 'saving' | 'saved' | 'invalid' | 'conflict' | 'error';

/** The same short hash the server uses (sha-256 of the item's JSON, 16 hex digits). */
async function etagOf(item: unknown): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(item)));
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 16);
}

function localProblems(open: Open): Problem[] {
  const parsed =
    open.kind === 'project'
      ? projectSchema.safeParse(open.draft)
      : open.kind === 'agent'
        ? agentSchema.safeParse(open.draft)
        : open.kind === 'country'
          ? countrySchema.safeParse(open.draft)
          : open.kind === 'destination'
            ? destinationSchema.safeParse(open.draft)
            : open.kind === 'insight'
              ? insightSchema.safeParse(open.draft)
              : propertySchema.safeParse({
                  ...open.draft,
                  property_id: (open.draft as EditableProperty).property_id ?? 1,
                });
  return parsed.success ? [] : parsed.error.issues.map((issue) => describeIssue(issue));
}

export function ContentManager({ site, pages, config, content: initial, sync: initialSync, lang, suggestions }: Props) {
  const ct = useMemo(() => contentT(lang), [lang]);
  const t = useMemo(() => builderT(lang), [lang]);
  const [content, setContent] = useState(initial);
  const [tab, setTab] = useState<Tab>(
    initial.projects.length || !initial.properties.length ? 'projects' : 'properties',
  );
  // Agents have a tab when the design has agent pages (or the site has agents already).
  const tabs: Tab[] = [
    'projects',
    'properties',
    ...(pages.includes('agent') || initial.agents.length ? ['agents' as const] : []),
    ...(pages.includes('country') || initial.countries.length ? ['countries' as const] : []),
    ...(pages.includes('destination') || initial.destinations.length ? ['destinations' as const] : []),
    ...(pages.includes('insight') || initial.insights.length ? ['insights' as const] : []),
  ];
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open | null>(null);
  const [save, setSave] = useState<SaveState>('idle');
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);
  const [attempted, setAttempted] = useState(false);
  const [sync, setSync] = useState(initialSync);
  const [syncBusy, setSyncBusy] = useState(false);
  const [version, setVersion] = useState(0);
  const [previewLang, setPreviewLang] = useState<'en' | 'ar'>(config.site.languages.default);
  const [picking, setPicking] = useState<{ onPick: (path: string) => void; kind: MediaKind } | null>(null);

  const dirty = open !== null && (open.key === null || JSON.stringify(open.draft) !== open.original);
  const problems = useMemo(
    () => (open ? [...serverProblems, ...(attempted ? localProblems(open) : [])] : []),
    [open, serverProblems, attempted],
  );

  const pickMedia = useCallback(
    (onPick: (path: string) => void, kind: MediaKind = 'image') => setPicking({ onPick, kind }),
    [],
  );
  const env: BuilderEnv = { siteId: site.id, lang, t, config, content, problems, anchors: [], pickMedia };

  /* --- choosing an item --- */
  const leaveOk = () => !dirty || confirm(ct('edit.switch'));
  const choose = async (kind: Kind, item: Project | Property | Named) => {
    if (!leaveOk()) return;
    setOpen({
      kind,
      key: kind === 'property' ? String((item as Property).property_id) : (item as Named).slug,
      etag: await etagOf(item),
      original: JSON.stringify(item),
      draft: structuredClone(item),
    });
    setSave('idle');
    setServerProblems([]);
    setAttempted(false);
  };
  const create = (kind: Kind) => {
    if (!leaveOk()) return;
    const draft =
      kind === 'project'
        ? blankProject(content, content.projects[0]?.cover ?? '')
        : kind === 'agent'
          ? blankAgent(content)
          : kind === 'country'
            ? blankCountry(content, content.countries[0]?.image ?? '')
            : kind === 'destination'
              ? blankDestination(content, content.destinations[0]?.image ?? '')
              : kind === 'insight'
                ? blankInsight(content, content.insights[0]?.image ?? '')
                : (blankProperty(content) as EditableProperty);
    setOpen({ kind, key: null, etag: null, original: JSON.stringify(draft), draft });
    setSave('idle');
    setServerProblems([]);
    setAttempted(false);
  };
  const edit = (draft: Open['draft']) => {
    setOpen((o) => (o ? { ...o, draft } : o));
    setServerProblems([]);
    if (save !== 'conflict') setSave('idle');
  };

  /* --- ERP status --- */
  const refreshSync = useCallback(async () => {
    const res = await fetch(`/api/sites/${site.id}/erp-sync`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) setSync((await res.json()) as SyncState);
  }, [site.id]);
  const runSync = async (action: 'send' | 'resend') => {
    if (action === 'resend' && !confirm(ct('erp.resendConfirm'))) return;
    setSyncBusy(true);
    const res = await fetch(`/api/sites/${site.id}/erp-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    }).catch(() => null);
    if (res?.ok) setSync((await res.json()) as SyncState);
    setSyncBusy(false);
  };

  /* --- saving --- */
  const doSave = useCallback(async () => {
    if (!open || save === 'saving') return;
    setAttempted(true);
    setSave('saving');
    const base = `/api/sites/${site.id}/${KIND_API[open.kind]}`;
    const field = open.kind;
    const res = await fetch(open.key === null ? base : `${base}/${encodeURIComponent(open.key)}`, {
      method: open.key === null ? 'POST' : 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ etag: open.etag, [field]: open.draft }),
    }).catch(() => null);
    if (!res) return setSave('error');
    const body = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      key?: string;
      etag?: string;
      item?: Project | Property | Named;
      problems?: Problem[];
    };
    if (res.ok && body.item && body.key) {
      const item = body.item;
      setContent((c) => {
        if (open.kind === 'project') {
          const list = c.projects.filter((p) => p.slug !== open.key);
          const at = open.key === null ? list.length : c.projects.findIndex((p) => p.slug === open.key);
          list.splice(at, 0, item as Project);
          // A renamed project: listings follow it (the server did the same).
          const properties =
            open.key && open.key !== body.key
              ? c.properties.map((p) => (p.project === open.key ? { ...p, project: body.key } : p))
              : c.properties;
          return { ...c, projects: list, properties };
        }
        if (open.kind === 'agent') {
          const list = c.agents.filter((a) => a.slug !== open.key);
          const at = open.key === null ? list.length : c.agents.findIndex((a) => a.slug === open.key);
          list.splice(at, 0, item as Agent);
          // A renamed agent: their listings follow (the server did the same).
          const properties =
            open.key && open.key !== body.key
              ? c.properties.map((p) => (p.agent === open.key ? { ...p, agent: body.key } : p))
              : c.properties;
          return { ...c, agents: list, properties };
        }
        if (isEntry(open.kind)) {
          const field = KIND_API[open.kind] as 'destinations' | 'insights';
          const current = c[field] as Named[];
          const list = current.filter((x) => x.slug !== open.key);
          const at = open.key === null ? list.length : current.findIndex((x) => x.slug === open.key);
          list.splice(at, 0, item as Named);
          return { ...c, [field]: list };
        }
        if (open.kind === 'country') {
          const list = c.countries.filter((x) => x.slug !== open.key);
          const at = open.key === null ? list.length : c.countries.findIndex((x) => x.slug === open.key);
          list.splice(at, 0, item as Country);
          return { ...c, countries: list };
        }
        const list = c.properties.filter((p) => String(p.property_id) !== open.key);
        const at = open.key === null ? list.length : c.properties.findIndex((p) => String(p.property_id) === open.key);
        list.splice(at, 0, item as Property);
        return { ...c, properties: list };
      });
      setOpen((o) =>
        o === open
          ? {
              ...o,
              key: body.key!,
              etag: body.etag ?? null,
              original: JSON.stringify(item),
              draft: structuredClone(item),
            }
          : o && { ...o, key: body.key!, etag: body.etag ?? null, original: JSON.stringify(item) },
      );
      setServerProblems([]);
      setAttempted(false);
      setSave('saved');
      setVersion((v) => v + 1);
      setTimeout(() => void refreshSync(), 1500);
      return;
    }
    if (res.status === 409 && body.etag !== undefined) return setSave('conflict');
    if (res.status === 422) {
      setServerProblems(body.problems ?? []);
      return setSave('invalid');
    }
    setSave('error');
  }, [open, save, site.id, refreshSync]);

  const doDelete = async () => {
    if (!open) return;
    const question =
      open.kind === 'project'
        ? 'edit.deleteProject'
        : open.kind === 'agent'
          ? 'edit.deleteAgent'
          : open.kind === 'country'
            ? 'edit.deleteCountry'
            : open.kind === 'destination'
              ? 'edit.deleteDestination'
              : open.kind === 'insight'
                ? 'edit.deleteInsight'
                : 'edit.deleteProperty';
    if (!confirm(ct(question))) return;
    if (open.key !== null) {
      const base = `/api/sites/${site.id}/${KIND_API[open.kind]}`;
      const res = await fetch(`${base}/${encodeURIComponent(open.key)}`, { method: 'DELETE' }).catch(() => null);
      if (!res?.ok && res?.status !== 404) return setSave('error');
      setContent((c) =>
        open.kind === 'project'
          ? {
              ...c,
              projects: c.projects.filter((p) => p.slug !== open.key),
              properties: c.properties.map((p) => {
                if (p.project !== open.key) return p;
                const { project: _gone, ...rest } = p;
                return rest;
              }),
            }
          : open.kind === 'agent'
            ? {
                ...c,
                agents: c.agents.filter((a) => a.slug !== open.key),
                properties: c.properties.map((p) => {
                  if (p.agent !== open.key) return p;
                  const { agent: _gone, ...rest } = p;
                  return rest;
                }),
              }
            : open.kind === 'country'
              ? { ...c, countries: c.countries.filter((x) => x.slug !== open.key) }
              : open.kind === 'destination'
                ? { ...c, destinations: c.destinations.filter((x) => x.slug !== open.key) }
                : open.kind === 'insight'
                  ? { ...c, insights: c.insights.filter((x) => x.slug !== open.key) }
                  : { ...c, properties: c.properties.filter((p) => String(p.property_id) !== open.key) },
      );
      setVersion((v) => v + 1);
      setTimeout(() => void refreshSync(), 1500);
    }
    setOpen(null);
    setSave('idle');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void doSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doSave]);

  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ct('edit.leave');
    };
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty, ct]);

  /* --- list --- */
  const needle = search.trim().toLowerCase();
  const projects = content.projects.filter(
    (p) => !needle || `${p.name.en} ${p.name.ar} ${p.slug}`.toLowerCase().includes(needle),
  );
  const properties = content.properties.filter(
    (p) => !needle || `${p.title.en} ${p.title.ar} ${p.slug} ${p.property_id}`.toLowerCase().includes(needle),
  );
  const agents = content.agents.filter(
    (a) => !needle || `${a.name.en} ${a.name.ar} ${a.slug}`.toLowerCase().includes(needle),
  );
  const countries = content.countries.filter(
    (c) => !needle || `${c.name.en} ${c.name.ar} ${c.slug}`.toLowerCase().includes(needle),
  );
  const destinations = content.destinations.filter(
    (d) => !needle || `${d.name.en} ${d.name.ar} ${d.slug}`.toLowerCase().includes(needle),
  );
  const insights = content.insights.filter(
    (i) => !needle || `${i.title.en} ${i.title.ar} ${i.slug}`.toLowerCase().includes(needle),
  );
  const counts: Record<Tab, number> = {
    projects: content.projects.length,
    properties: content.properties.length,
    agents: content.agents.length,
    countries: content.countries.length,
    destinations: content.destinations.length,
    insights: content.insights.length,
  };

  /* --- preview --- */
  const previewPath =
    open && open.key !== null
      ? open.kind === 'project'
        ? itemPagePath(pages, { kind: 'project', slug: open.key })
        : open.kind === 'agent' || open.kind === 'country' || isEntry(open.kind)
          ? itemPagePath(pages, { kind: open.kind as 'agent' | 'country' | EntryKind, slug: open.key })
          : itemPagePath(pages, {
              kind: 'property',
              slug: (JSON.parse(open.original) as Property).slug,
              project: (JSON.parse(open.original) as Property).project,
            })
      : null;
  const previewSrc = previewPath ? `/preview/${site.id}/${previewLang}/${previewPath}` : null;

  return (
    <BuilderContext.Provider value={env}>
      <div className="fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ink lg:overflow-hidden" data-manager>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-panel px-4 py-2.5">
          <Link
            prefetch={false}
            href={`/sites/${site.id}/dashboard`}
            className="text-sm text-muted hover:text-gold"
            data-to-dashboard
          >
            <span className="inline-block rtl:rotate-180">←</span> {t('back.dashboard')}
          </Link>
          <h1 className="text-lg font-semibold">
            {ct('title')} <span className="text-sm font-normal text-muted">· {site.name}</span>
          </h1>
          <SyncPanel sync={sync} busy={syncBusy} ct={ct} lang={lang} onRun={runSync} />
          <Link href={`/sites/${site.id}/edit`} className="btn-ghost !px-3 !py-1.5 text-sm">
            {ct('openBuilder')}
          </Link>
        </div>

        <div className="grid flex-1 lg:min-h-0 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[16rem_minmax(0,1fr)_minmax(0,32rem)] 2xl:grid-cols-[17rem_minmax(0,1fr)_minmax(0,40%)]">
          <aside className="grid content-start gap-3 border-b border-line p-4 lg:overflow-y-auto lg:border-e lg:border-b-0">
            <div className="flex flex-wrap rounded-lg border border-line p-0.5 text-sm" role="tablist">
              {tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  data-list-tab={id}
                  className={`flex-1 rounded-md px-3 py-1.5 transition ${tab === id ? 'bg-raised text-fg' : 'text-muted hover:text-fg'}`}
                  onClick={() => setTab(id)}
                >
                  {ct(`tab.${id}`)}
                  <span className="ms-1 text-xs text-muted">({counts[id]})</span>
                </button>
              ))}
            </div>
            <input
              type="search"
              aria-label={ct('list.search')}
              placeholder={ct('list.search')}
              className="w-full rounded-lg border border-line bg-raised px-3 py-1.5 text-sm outline-none focus:border-gold"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <ul className="grid gap-1" data-items={tab}>
              {tab === 'destinations'
                ? destinations.map((d) => (
                    <ListItem
                      key={d.slug}
                      active={open?.kind === 'destination' && open.key === d.slug}
                      title={d.name[lang] || d.slug}
                      sub={d.category[lang]}
                      data={d.slug}
                      onClick={() => void choose('destination', d)}
                    />
                  ))
                : tab === 'insights'
                  ? insights.map((i) => (
                      <ListItem
                        key={i.slug}
                        active={open?.kind === 'insight' && open.key === i.slug}
                        title={i.title[lang] || i.slug}
                        sub={`${i.category[lang]} · ${i.date}`}
                        data={i.slug}
                        onClick={() => void choose('insight', i)}
                      />
                    ))
                  : tab === 'countries'
                    ? countries.map((c) => (
                        <ListItem
                          key={c.slug}
                          active={open?.kind === 'country' && open.key === c.slug}
                          title={c.name[lang] || c.slug}
                          sub={ct('list.countryCities', { n: c.cities.length })}
                          data={c.slug}
                          onClick={() => void choose('country', c)}
                        />
                      ))
                    : tab === 'agents'
                      ? agents.map((a) => (
                          <ListItem
                            key={a.slug}
                            active={open?.kind === 'agent' && open.key === a.slug}
                            title={a.name[lang] || a.slug}
                            sub={`${a.role[lang]} · ${ct('list.agentListings', { n: content.properties.filter((p) => p.agent === a.slug).length })}`}
                            data={a.slug}
                            onClick={() => void choose('agent', a)}
                          />
                        ))
                      : tab === 'projects'
                        ? projects.map((p) => (
                            <ListItem
                              key={p.slug}
                              active={open?.kind === 'project' && open.key === p.slug}
                              title={p.name[lang] || p.slug}
                              sub={`${ct('list.units', { n: p.units.length })} · ${p.district[lang] || p.city[lang]}`}
                              data={p.slug}
                              onClick={() => void choose('project', p)}
                            />
                          ))
                        : properties.map((p) => (
                            <ListItem
                              key={p.property_id}
                              active={open?.kind === 'property' && open.key === String(p.property_id)}
                              title={p.title[lang] || p.slug}
                              sub={`${propertyTypeLabel(p.type)[lang]} · ${new Intl.NumberFormat(lang === 'ar' ? 'ar-SA' : 'en-US').format(p.price_sar)}`}
                              data={String(p.property_id)}
                              onClick={() => void choose('property', p)}
                            />
                          ))}
              {open?.key === null && open.kind === TAB_KIND[tab] ? (
                <ListItem active title={ct('list.unsaved')} sub="" data="new" onClick={() => undefined} />
              ) : null}
            </ul>
            {counts[tab] ? null : (
              <p className="text-sm text-muted">
                {ct(
                  tab === 'projects'
                    ? 'list.noProjects'
                    : tab === 'agents'
                      ? 'list.noAgents'
                      : tab === 'countries'
                        ? 'list.noCountries'
                        : tab === 'destinations'
                          ? 'list.noDestinations'
                          : tab === 'insights'
                            ? 'list.noInsights'
                            : 'list.noProperties',
                )}
              </p>
            )}
            <button
              type="button"
              className="btn justify-self-start !py-1.5 text-sm"
              data-add={tab}
              onClick={() => create(TAB_KIND[tab])}
            >
              +{' '}
              {ct(
                tab === 'projects'
                  ? 'list.addProject'
                  : tab === 'agents'
                    ? 'list.addAgent'
                    : tab === 'countries'
                      ? 'list.addCountry'
                      : tab === 'destinations'
                        ? 'list.addDestination'
                        : tab === 'insights'
                          ? 'list.addInsight'
                          : 'list.addProperty',
              )}
            </button>
          </aside>

          <main className="min-w-0 p-4 pt-0 sm:px-6 lg:overflow-y-auto">
            {open ? (
              <div className="grid gap-5" data-editor={open.kind} data-key={open.key ?? 'new'}>
                <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-line bg-ink/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
                  <h2 className="me-auto min-w-0 truncate text-lg font-semibold">
                    {open.kind === 'property'
                      ? (open.draft as EditableProperty).title[lang] || (open.draft as EditableProperty).slug
                      : nameOf(open.draft as Named, lang)}
                  </h2>
                  <SaveNote state={save} dirty={dirty} count={problems.length} ct={ct} />
                  <button type="button" className="text-sm text-danger hover:underline" onClick={doDelete} data-delete>
                    {ct('edit.delete')}
                  </button>
                  <button
                    type="button"
                    className="btn !py-1.5 text-sm"
                    data-save
                    disabled={save === 'saving' || save === 'conflict' || (!dirty && save !== 'invalid')}
                    onClick={() => void doSave()}
                  >
                    {save === 'saving' ? ct('edit.saving') : ct('edit.save')}
                  </button>
                </div>
                {save === 'conflict' ? (
                  <div role="alert" className="rounded-lg border border-danger/50 bg-danger/10 p-3 text-sm">
                    <p>{ct('edit.conflict')}</p>
                    <button type="button" className="mt-1 text-gold underline" onClick={() => location.reload()}>
                      {ct('edit.reload')}
                    </button>
                  </div>
                ) : null}
                {open.kind === 'project' ? (
                  <ProjectEditor
                    key={open.key ?? 'new'}
                    project={open.draft as Project}
                    onChange={edit}
                    ct={ct}
                    amenities={suggestions.amenities}
                  />
                ) : open.kind === 'destination' ? (
                  <DestinationEditor
                    key={open.key ?? 'new'}
                    destination={open.draft as Destination}
                    projects={content.projects}
                    onChange={edit}
                    ct={ct}
                    lang={lang}
                  />
                ) : open.kind === 'insight' ? (
                  <InsightEditor key={open.key ?? 'new'} insight={open.draft as Insight} onChange={edit} />
                ) : open.kind === 'country' ? (
                  <CountryEditor
                    key={open.key ?? 'new'}
                    country={open.draft as Country}
                    properties={content.properties}
                    projects={content.projects}
                    onChange={edit}
                    ct={ct}
                    lang={lang}
                  />
                ) : open.kind === 'agent' ? (
                  <AgentEditor
                    key={open.key ?? 'new'}
                    agent={open.draft as Agent}
                    properties={content.properties}
                    onChange={edit}
                    ct={ct}
                    lang={lang}
                  />
                ) : (
                  <PropertyEditor
                    key={open.key ?? 'new'}
                    property={open.draft as EditableProperty}
                    projects={content.projects}
                    agents={content.agents}
                    onChange={edit}
                    ct={ct}
                    features={suggestions.features}
                  />
                )}
              </div>
            ) : (
              <p className="mt-16 text-center text-muted">{ct('list.choose')}</p>
            )}
          </main>

          <section
            className="hidden min-h-0 flex-col gap-2 border-s border-line p-4 xl:flex"
            aria-label={ct('preview.title')}
          >
            <div className="flex items-center gap-2">
              <h2 className="me-auto text-sm font-semibold">{ct('preview.title')}</h2>
              <div className="flex rounded-lg border border-line p-0.5 text-xs">
                {(['en', 'ar'] as const)
                  .filter((l) => config.site.languages.enabled.includes(l))
                  .map((l) => (
                    <button
                      key={l}
                      type="button"
                      aria-pressed={previewLang === l}
                      className={`rounded-md px-2 py-1 ${previewLang === l ? 'bg-raised text-fg' : 'text-muted'}`}
                      onClick={() => setPreviewLang(l)}
                    >
                      {l === 'en' ? ct('english') : ct('arabic')}
                    </button>
                  ))}
              </div>
              {previewSrc ? (
                <a href={previewSrc} target="_blank" rel="noopener" className="text-xs text-muted hover:text-gold">
                  {ct('preview.open')}
                </a>
              ) : null}
            </div>
            <div className="relative flex-1">
              {previewSrc ? (
                <PreviewFrame
                  src={previewSrc}
                  version={version}
                  device="desktop"
                  title={ct('preview.title')}
                  sectionIds={[]}
                  selectedId={null}
                  onNavigate={() => undefined}
                  onSelect={() => undefined}
                />
              ) : open ? (
                <p className="text-sm text-muted">{open.key === null ? ct('preview.save') : ct('preview.none')}</p>
              ) : null}
            </div>
          </section>
        </div>
      </div>
      <MediaLibrary
        siteId={site.id}
        t={t}
        open={picking !== null}
        kind={picking?.kind}
        onPick={(path) => picking?.onPick(path)}
        onClose={() => setPicking(null)}
      />
    </BuilderContext.Provider>
  );
}

function ListItem({
  active,
  title,
  sub,
  data,
  onClick,
}: {
  active: boolean;
  title: string;
  sub: string;
  data: string;
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        data-item-key={data}
        aria-current={active || undefined}
        className={`grid w-full gap-0.5 rounded-lg border px-3 py-2 text-start transition ${active ? 'border-gold bg-gold/10' : 'border-transparent hover:bg-raised'}`}
        onClick={onClick}
      >
        <span className="truncate text-sm font-medium">{title}</span>
        {sub ? <span className="truncate text-xs text-muted">{sub}</span> : null}
      </button>
    </li>
  );
}

function SaveNote({ state, dirty, count, ct }: { state: SaveState; dirty: boolean; count: number; ct: CT }) {
  const [text, tone] =
    state === 'saving'
      ? [ct('edit.saving'), 'text-muted']
      : state === 'invalid'
        ? [ct('edit.invalid', { n: count }), 'text-danger']
        : state === 'error'
          ? [ct('edit.error'), 'text-danger']
          : state === 'conflict'
            ? [ct('edit.conflict'), 'text-danger']
            : dirty
              ? [ct('edit.unsaved'), 'text-gold']
              : state === 'saved'
                ? [ct('edit.saved'), 'text-muted']
                : ['', ''];
  return (
    <span role="status" className={`text-xs ${tone}`} data-save-state={dirty && state === 'idle' ? 'dirty' : state}>
      {text}
    </span>
  );
}

function SyncPanel({
  sync,
  busy,
  ct,
  lang,
  onRun,
}: {
  sync: SyncState;
  busy: boolean;
  ct: CT;
  lang: Lang;
  onRun: (action: 'send' | 'resend') => void;
}) {
  // A site whose changes were never tried yet (state null, or synced before these changes) has changes to send.
  const state = !sync.erpConfigured
    ? 'no-erp'
    : sync.pending === 0
      ? 'synced'
      : sync.state === null || sync.state === 'synced'
        ? 'pending'
        : sync.state;
  const time = sync.syncedAt
    ? new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(sync.syncedAt),
      )
    : '';
  const [label, tone, help] =
    state === 'no-erp'
      ? [ct('erp.noErp'), 'bg-muted', sync.pending ? ct('erp.noErpHelp', { n: sync.pending }) : '']
      : state === 'synced'
        ? [time ? ct('erp.syncedAt', { time }) : ct('erp.synced'), 'bg-ok', '']
        : state === 'waiting'
          ? [ct('erp.waiting'), 'bg-gold', ct('erp.waitingHelp', { n: sync.pending })]
          : state === 'failed'
            ? [ct('erp.failed'), 'bg-danger', sync.error ?? '']
            : state === 'pending'
              ? [ct('erp.pending', { n: sync.pending }), 'bg-gold', '']
              : [ct('erp.retrying'), 'bg-gold', sync.error ?? ''];
  return (
    <div
      className="ms-auto flex flex-wrap items-center gap-2 text-xs"
      data-erp-state={state}
      data-erp-pending={sync.pending}
    >
      <span className="font-semibold text-muted">{ct('erp.title')}</span>
      <span className="inline-flex items-center gap-1.5" title={help || undefined}>
        <span className={`inline-block size-2 rounded-full ${tone}`} />
        {label}
      </span>
      {sync.pending && state !== 'no-erp' && state !== 'pending' ? (
        <span className="text-muted">{ct('erp.pending', { n: sync.pending })}</span>
      ) : null}
      {sync.erpConfigured ? (
        <>
          <button
            type="button"
            className="btn-ghost !px-2.5 !py-1 text-xs"
            disabled={busy || sync.pending === 0}
            data-erp-send
            onClick={() => onRun('send')}
          >
            {busy ? ct('erp.sending') : ct('erp.send')}
          </button>
          <button
            type="button"
            className="text-xs text-muted hover:text-gold disabled:opacity-40"
            disabled={busy}
            data-erp-resend
            onClick={() => onRun('resend')}
          >
            {ct('erp.resend')}
          </button>
        </>
      ) : null}
    </div>
  );
}
