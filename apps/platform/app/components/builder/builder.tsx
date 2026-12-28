'use client';
/**
 * The visual builder: sections of each page (add, reorder, show/hide, delete), every field of the design in
 * English and Arabic side by side, site settings, a media library, undo/redo, autosave and a live preview.
 */
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  validateSite,
  type PageKey,
  type Problem,
  type SectionInstance,
  type SiteConfig,
  type SiteContent,
  type TemplateManifest,
} from '@dsb/schema';
import { builderT, type BuilderKey } from '../../../lib/builder-i18n';
import {
  addableSections,
  getAt,
  moveItem,
  newSection,
  newUid,
  pageFromPath,
  pagePath,
  pathKey,
  problemsAt,
  setAt,
  siteFieldGroups,
  siteFieldValue,
  type Path,
} from '../../../lib/builder-model';
import type { Lang } from '../../../lib/i18n';
import { BuilderContext, useBuilder, type BuilderEnv } from './context';
import { Field } from './fields';
import { MediaLibrary } from './media-library';
import { PreviewFrame, type Device } from './preview-frame';

interface Props {
  site: { id: string; erpSiteId: string; revision: number };
  manifest: TemplateManifest;
  config: SiteConfig;
  content: SiteContent;
  lang: Lang;
}

/* ---------- edit history ---------- */

interface History {
  config: SiteConfig;
  past: SiteConfig[];
  future: SiteConfig[];
  lastKey: string | null;
  lastAt: number;
}

type Action =
  | { type: 'set'; path: Path; value: unknown; key: string | null }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'replace'; config: SiteConfig };

const HISTORY = 100;
/** Typing in one field within this time is one undo step. */
const COALESCE_MS = 1200;

function reducer(state: History, action: Action): History {
  switch (action.type) {
    case 'set': {
      const config = setAt(state.config, action.path, action.value);
      if (config === state.config) return state;
      const now = Date.now();
      if (action.key && action.key === state.lastKey && now - state.lastAt < COALESCE_MS)
        return { ...state, config, lastAt: now };
      return {
        config,
        past: [...state.past.slice(-(HISTORY - 1)), state.config],
        future: [],
        lastKey: action.key,
        lastAt: now,
      };
    }
    case 'undo': {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      return {
        config: previous,
        past: state.past.slice(0, -1),
        future: [state.config, ...state.future],
        lastKey: null,
        lastAt: 0,
      };
    }
    case 'redo': {
      const [next, ...rest] = state.future;
      if (!next) return state;
      return { config: next, past: [...state.past, state.config], future: rest, lastKey: null, lastAt: 0 };
    }
    case 'replace':
      return { config: action.config, past: [], future: [], lastKey: null, lastAt: 0 };
  }
}

type SaveState = 'saved' | 'pending' | 'saving' | 'invalid' | 'conflict' | 'error';
const SAVE_DELAY = 600;

/* ---------- the builder ---------- */

export function Builder({ site, manifest, config: initial, content, lang }: Props) {
  const t = useMemo(() => builderT(lang), [lang]);
  const [history, dispatch] = useReducer(reducer, {
    config: initial,
    past: [],
    future: [],
    lastKey: null,
    lastAt: 0,
  });
  const { config } = history;

  /* --- page, preview, selection --- */
  const pages = manifest.pages.filter((p) => config.pages[p]);
  const [page, setPage] = useState<PageKey>(pages[0] ?? 'home');
  const [previewLang, setPreviewLang] = useState<'en' | 'ar'>(config.site.languages.default);
  const [previewPath, setPreviewPath] = useState(pagePath(pages[0] ?? 'home', content) ?? '');
  const [device, setDevice] = useState<Device>('desktop');
  const [tab, setTab] = useState<'sections' | 'site'>('sections');
  const [selected, setSelected] = useState<string | null>(null);
  const [siteGroup, setSiteGroup] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const base = `/preview/${site.id}`;

  const choosePage = (next: PageKey) => {
    setPage(next);
    setSelected(null);
    setPreviewPath(pagePath(next, content) ?? '');
  };

  const onNavigate = useCallback(
    (pathname: string) => {
      const match = pathname.match(new RegExp(`^${base}/(en|ar)/(.*)$`));
      if (!match) return;
      const [, l, rest] = match as unknown as [string, 'en' | 'ar', string];
      setPreviewLang(l);
      setPreviewPath(rest);
      const next = pageFromPath(rest);
      setPage((current) => {
        if (current !== next) setSelected(null);
        return manifest.pages.includes(next) ? next : current;
      });
    },
    [base, manifest.pages],
  );

  /* --- validation and autosave --- */
  const localProblems = useMemo(() => {
    const result = validateSite({ config, content }, manifest, 'draft');
    return result.ok ? [] : result.problems;
  }, [config, content, manifest]);
  const [serverProblems, setServerProblems] = useState<Problem[]>([]);
  const problems = localProblems.length ? localProblems : serverProblems;

  const [saveState, setSaveState] = useState<SaveState>('saved');
  const configRef = useRef(config);
  const savedRef = useRef(initial);
  const revisionRef = useRef(site.revision);
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const problemsRef = useRef(localProblems);
  useEffect(() => {
    configRef.current = config;
    problemsRef.current = localProblems;
  });

  const save = useCallback(async () => {
    if (inFlight.current) return;
    const sending = configRef.current;
    if (sending === savedRef.current) {
      setSaveState('saved');
      return;
    }
    if (problemsRef.current.length) {
      setSaveState('invalid');
      return;
    }
    inFlight.current = true;
    setSaveState('saving');
    let next: SaveState = 'error';
    try {
      const res = await fetch(`/api/sites/${site.id}/config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: revisionRef.current, config: sending }),
      });
      const body = (await res.json().catch(() => ({}))) as { revision?: number; problems?: Problem[] };
      if (res.ok && typeof body.revision === 'number') {
        revisionRef.current = body.revision;
        savedRef.current = sending;
        setServerProblems([]);
        setVersion((v) => v + 1);
        next = configRef.current === sending ? 'saved' : 'pending';
      } else if (res.status === 409) next = 'conflict';
      else if (res.status === 422) {
        setServerProblems(body.problems ?? []);
        next = 'invalid';
      } else if (res.status === 401) window.location.href = '/sign-in';
    } catch {
      next = 'error';
    }
    inFlight.current = false;
    setSaveState(next);
    if (next === 'pending') timer.current = setTimeout(save, SAVE_DELAY);
    if (next === 'error') timer.current = setTimeout(save, 3000);
  }, [site.id]);

  useEffect(() => {
    if (saveState === 'conflict') return;
    clearTimeout(timer.current);
    if (config === savedRef.current) {
      if (!inFlight.current) setSaveState('saved');
      return;
    }
    if (!inFlight.current) setSaveState(localProblems.length ? 'invalid' : 'pending');
    timer.current = setTimeout(save, SAVE_DELAY);
    return () => clearTimeout(timer.current);
    // runs on every edit
  }, [config]);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (configRef.current !== savedRef.current) {
        e.preventDefault();
        e.returnValue = t('save.leave');
      }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [t]);

  /* --- undo / redo --- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) dispatch({ type: 'undo' });
      else if ((key === 'z' && e.shiftKey) || key === 'y') dispatch({ type: 'redo' });
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  /* --- media library --- */
  const [picking, setPicking] = useState<((path: string) => void) | null>(null);
  const pickMedia = useCallback((onPick: (path: string) => void) => setPicking(() => onPick), []);

  /* --- edits --- */
  const set = useCallback(
    (path: Path, value: unknown, coalesce = true) =>
      dispatch({ type: 'set', path, value, key: coalesce ? pathKey(path) : null }),
    [],
  );
  const sections = config.pages[page]?.sections ?? [];
  const sectionsPath: Path = ['pages', page, 'sections'];
  const setSections = (next: SectionInstance[]) => set(sectionsPath, next, false);

  const env: BuilderEnv = {
    siteId: site.id,
    lang,
    t,
    config,
    content,
    problems,
    anchors: sections.map((s) => s.uid),
    pickMedia,
  };

  const selectedIndex = sections.findIndex((s) => s.uid === selected);
  const selectedSection = selectedIndex >= 0 ? sections[selectedIndex]! : null;
  const defs = useMemo(() => new Map(manifest.sections.map((d) => [d.type, d])), [manifest]);
  const groups = useMemo(() => siteFieldGroups(manifest), [manifest]);
  const src = `${base}/${previewLang}/${previewPath}`;
  const detailWithoutContent = pagePath(page, content) === null;

  return (
    <BuilderContext.Provider value={env}>
      <div
        className="fixed inset-0 z-40 grid grid-rows-[auto_1fr] bg-ink"
        data-builder
        data-version={version}
        data-page={page}
      >
        {/* top bar */}
        <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2 text-sm">
          <Link href="/dashboard" className="btn-ghost !px-3 !py-1.5">
            <span aria-hidden className="inline-block rtl:rotate-180">
              ←
            </span>
            {t('back')}
          </Link>
          <strong className="hidden truncate px-1 text-base font-semibold md:block md:max-w-56">
            {config.brand.name[lang] || config.brand.name.en}
          </strong>
          <label className="flex items-center gap-1.5">
            <span className="text-muted">{t('page')}</span>
            <select
              className="rounded-lg border border-line bg-raised px-2 py-1.5"
              value={page}
              data-page-select
              onChange={(e) => choosePage(e.target.value as PageKey)}
            >
              {pages.map((p) => (
                <option key={p} value={p}>
                  {t(`page.${p}` as BuilderKey)}
                </option>
              ))}
            </select>
          </label>
          <div className="flex rounded-lg border border-line p-0.5" role="group" aria-label={t('preview.lang')}>
            {config.site.languages.enabled.map((l) => (
              <button
                key={l}
                type="button"
                aria-pressed={previewLang === l}
                data-preview-lang={l}
                className="rounded-md px-2.5 py-1 aria-pressed:bg-raised aria-pressed:text-gold"
                onClick={() => setPreviewLang(l)}
              >
                {l === 'en' ? 'EN' : 'عربي'}
              </button>
            ))}
          </div>
          <div className="hidden rounded-lg border border-line p-0.5 sm:flex" role="group">
            {(['desktop', 'tablet', 'phone'] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={device === d}
                data-device={d}
                className="rounded-md px-2.5 py-1 aria-pressed:bg-raised aria-pressed:text-gold"
                onClick={() => setDevice(d)}
              >
                {t(`preview.${d}`)}
              </button>
            ))}
          </div>
          <div className="ms-auto flex flex-wrap items-center gap-1">
            <button
              type="button"
              className="rounded-lg px-2.5 py-1.5 hover:bg-raised disabled:opacity-40"
              disabled={!history.past.length}
              data-undo
              title={`${t('undo')} (Ctrl+Z)`}
              aria-label={t('undo')}
              onClick={() => dispatch({ type: 'undo' })}
            >
              <span aria-hidden className="inline-block rtl:-scale-x-100">
                ↶
              </span>{' '}
              <span className="hidden xl:inline">{t('undo')}</span>
            </button>
            <button
              type="button"
              className="rounded-lg px-2.5 py-1.5 hover:bg-raised disabled:opacity-40"
              disabled={!history.future.length}
              data-redo
              title={`${t('redo')} (Ctrl+Shift+Z)`}
              aria-label={t('redo')}
              onClick={() => dispatch({ type: 'redo' })}
            >
              <span aria-hidden className="inline-block rtl:-scale-x-100">
                ↷
              </span>{' '}
              <span className="hidden xl:inline">{t('redo')}</span>
            </button>
            <SaveStatus state={saveState} t={t} />
            <a href={src} target="_blank" rel="noopener" className="btn-ghost hidden !px-3 !py-1.5 md:inline-flex">
              {t('preview.open')}
            </a>
          </div>
        </header>

        <div className="grid min-h-0 grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[26rem_1fr] lg:grid-rows-1">
          {/* side panel */}
          <aside className="flex min-h-0 flex-col border-line bg-panel lg:border-e">
            <div className="flex border-b border-line" role="tablist">
              {(['sections', 'site'] as const).map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  data-tab={id}
                  className="flex-1 border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-muted aria-selected:border-gold aria-selected:text-fg"
                  onClick={() => setTab(id)}
                >
                  {t(`tab.${id}`)}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              {tab === 'sections' ? (
                selectedSection ? (
                  <SectionEditor
                    section={selectedSection}
                    path={[...sectionsPath, selectedIndex]}
                    def={defs.get(selectedSection.type)}
                    onBack={() => setSelected(null)}
                    set={set}
                  />
                ) : (
                  <>
                    {page === 'project' ? <p className="mb-3 text-xs text-muted">{t('page.detailNote')}</p> : null}
                    {page === 'agent' ? <p className="mb-3 text-xs text-muted">{t('page.agentNote')}</p> : null}
                    {page === 'country' ? <p className="mb-3 text-xs text-muted">{t('page.countryNote')}</p> : null}
                    {page === 'destination' || page === 'insight' ? (
                      <p className="mb-3 text-xs text-muted">{t(`page.${page}Note`)}</p>
                    ) : null}
                    <SectionList
                      sections={sections}
                      manifest={manifest}
                      page={page}
                      problemsBase={sectionsPath}
                      onSelect={setSelected}
                      onChange={setSections}
                    />
                  </>
                )
              ) : siteGroup ? (
                (() => {
                  const group = groups.find((g) => g.id === siteGroup)!;
                  return (
                    <div className="grid gap-5">
                      <BackButton label={t('tab.site')} onClick={() => setSiteGroup(null)} />
                      <h2 className="text-lg font-semibold">{group.label[lang]}</h2>
                      {group.fields.map((field) => (
                        <Field
                          key={pathKey(field.path)}
                          def={field.def}
                          path={field.path}
                          value={getAt(config, field.path)}
                          tokenDefault={field.tokenDefault}
                          onChange={(v) => set(field.path, siteFieldValue(field, v))}
                        />
                      ))}
                    </div>
                  );
                })()
              ) : (
                <ul className="grid gap-2">
                  {groups.map((group) => {
                    const bad = group.fields.some((f) => problemsAt(problems, f.path).length > 0);
                    return (
                      <li key={group.id}>
                        <button
                          type="button"
                          data-site-group={group.id}
                          className="flex w-full items-center justify-between rounded-xl border border-line bg-raised/50 px-4 py-3 text-start hover:border-gold"
                          onClick={() => setSiteGroup(group.id)}
                        >
                          <span className="font-medium">{group.label[lang]}</span>
                          {bad ? (
                            <span className="size-2 rounded-full bg-danger" title={t('section.problems')} />
                          ) : null}
                          <span aria-hidden className="text-muted rtl:rotate-180">
                            ›
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </aside>

          {/* preview */}
          <main className="relative min-h-0 bg-[#0b0d12] p-3" aria-label={t('preview.title')}>
            {detailWithoutContent ? null : (
              <PreviewFrame
                src={src}
                version={version}
                device={device}
                title={t('preview.title')}
                sectionIds={sections.map((s) => s.uid)}
                selectedId={selected}
                onNavigate={onNavigate}
                onSelect={(uid) => {
                  setTab('sections');
                  setSelected(uid);
                }}
              />
            )}
          </main>
        </div>
      </div>
      <MediaLibrary
        siteId={site.id}
        t={t}
        open={picking !== null}
        onPick={(path) => picking?.(path)}
        onClose={() => setPicking(null)}
      />
    </BuilderContext.Provider>
  );
}

function SaveStatus({ state, t }: { state: SaveState; t: ReturnType<typeof builderT> }) {
  if (state === 'conflict')
    return (
      <span role="alert" className="flex items-center gap-2 px-2 text-danger" data-save-state={state}>
        {t('save.conflict')}
        <button type="button" className="underline" onClick={() => window.location.reload()}>
          {t('save.reload')}
        </button>
      </span>
    );
  const color = state === 'saved' ? 'text-ok' : state === 'invalid' || state === 'error' ? 'text-danger' : 'text-muted';
  return (
    <span role="status" className={`px-2 whitespace-nowrap ${color}`} data-save-state={state}>
      {t(`save.${state}`)}
    </span>
  );
}

function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="justify-self-start text-sm text-muted hover:text-gold" onClick={onClick} data-back>
      <span aria-hidden className="inline-block rtl:rotate-180">
        ←
      </span>{' '}
      {label}
    </button>
  );
}

/* ---------- section list ---------- */

function summary(section: SectionInstance, lang: Lang): string {
  for (const key of ['title', 'headline', 'eyebrow']) {
    const value = section.data[key] as Record<string, string> | undefined;
    if (value && typeof value === 'object' && (value[lang] || value.en)) return value[lang] || value.en || '';
  }
  return '';
}

function SectionList({
  sections,
  manifest,
  page,
  problemsBase,
  onSelect,
  onChange,
}: {
  sections: SectionInstance[];
  manifest: TemplateManifest;
  page: PageKey;
  problemsBase: Path;
  onSelect: (uid: string) => void;
  onChange: (next: SectionInstance[]) => void;
}) {
  const { t, lang, config, problems } = useBuilder();
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const defs = new Map(manifest.sections.map((d) => [d.type, d]));
  const addable = addableSections(manifest, page, sections);

  return (
    <div className="grid gap-3">
      {sections.length === 0 ? <p className="text-sm text-muted">{t('sections.empty')}</p> : null}
      <ol className="grid gap-2" data-section-list>
        {sections.map((section, index) => {
          const def = defs.get(section.type);
          const bad = problemsAt(problems, [...problemsBase, index]).length > 0;
          return (
            <li
              key={section.uid}
              data-section={section.uid}
              draggable
              onDragStart={() => setDragFrom(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragFrom !== null) onChange(moveItem(sections, dragFrom, index));
                setDragFrom(null);
              }}
              className={`group flex items-center gap-2 rounded-xl border bg-raised/50 px-2 py-2 ${bad ? 'border-danger/60' : 'border-line'} ${section.enabled ? '' : 'opacity-60'}`}
            >
              <span className="cursor-grab px-1 text-muted select-none" title={t('section.drag')} aria-hidden>
                ⋮⋮
              </span>
              <button
                type="button"
                className="min-w-0 flex-1 text-start"
                data-edit-section={section.uid}
                onClick={() => onSelect(section.uid)}
              >
                <span className="block truncate text-sm font-medium">
                  {def?.label[lang] ?? section.type}
                  {bad ? (
                    <span className="ms-1.5 inline-block size-2 rounded-full bg-danger" title={t('section.problems')} />
                  ) : null}
                  {section.enabled ? null : <span className="ms-1.5 text-xs text-muted">({t('section.hidden')})</span>}
                </span>
                <span className="block truncate text-xs text-muted">{summary(section, lang)}</span>
              </button>
              <label className="flex items-center" title={t('section.show')}>
                <span className="sr-only">{t('section.show')}</span>
                <input
                  type="checkbox"
                  className="size-4 accent-gold"
                  checked={section.enabled}
                  data-toggle-section={section.uid}
                  onChange={(e) =>
                    onChange(sections.map((s, i) => (i === index ? { ...s, enabled: e.target.checked } : s)))
                  }
                />
              </label>
              <div className="flex flex-col">
                <button
                  type="button"
                  className="rounded px-1 text-xs leading-4 hover:bg-raised disabled:opacity-30"
                  title={t('section.up')}
                  aria-label={t('section.up')}
                  data-move-up={section.uid}
                  disabled={index === 0}
                  onClick={() => onChange(moveItem(sections, index, index - 1))}
                >
                  ▲
                </button>
                <button
                  type="button"
                  className="rounded px-1 text-xs leading-4 hover:bg-raised disabled:opacity-30"
                  title={t('section.down')}
                  aria-label={t('section.down')}
                  data-move-down={section.uid}
                  disabled={index === sections.length - 1}
                  onClick={() => onChange(moveItem(sections, index, index + 1))}
                >
                  ▼
                </button>
              </div>
              <details className="relative">
                <summary
                  className="cursor-pointer list-none rounded px-1.5 py-1 text-muted hover:bg-raised"
                  aria-label="…"
                >
                  ⋯
                </summary>
                <div className="absolute end-0 z-10 mt-1 grid w-44 rounded-lg border border-line bg-panel p-1 text-sm shadow-xl">
                  {def?.repeatable ? (
                    <button
                      type="button"
                      className="rounded px-2 py-1.5 text-start hover:bg-raised"
                      onClick={(e) => {
                        (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
                        const copy = {
                          ...structuredClone(section),
                          uid: newUid(
                            section.type,
                            sections.map((s) => s.uid),
                          ),
                        };
                        onChange([...sections.slice(0, index + 1), copy, ...sections.slice(index + 1)]);
                      }}
                    >
                      {t('section.duplicate')}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rounded px-2 py-1.5 text-start text-danger hover:bg-raised"
                    data-delete-section={section.uid}
                    onClick={(e) => {
                      (e.currentTarget.closest('details') as HTMLDetailsElement).open = false;
                      if (confirm(t('section.deleteConfirm'))) onChange(sections.filter((_, i) => i !== index));
                    }}
                  >
                    {t('section.delete')}
                  </button>
                </div>
              </details>
            </li>
          );
        })}
      </ol>
      <div className="grid gap-2">
        <button
          type="button"
          className="btn-ghost w-full !py-2 text-sm"
          aria-expanded={adding}
          data-add-section
          onClick={() => setAdding((v) => !v)}
        >
          + {t('sections.add')}
        </button>
        {adding ? (
          <div className="grid gap-1 rounded-xl border border-line bg-raised/40 p-2" data-addable>
            <p className="px-2 py-1 text-xs text-muted">
              {addable.length ? t('sections.addTitle') : t('sections.none')}
            </p>
            {addable.map((def) => (
              <button
                key={def.type}
                type="button"
                data-add-type={def.type}
                className="rounded-lg px-3 py-2 text-start hover:bg-raised"
                onClick={() => {
                  const section = newSection(def, sections, config);
                  onChange([...sections, section]);
                  setAdding(false);
                  onSelect(section.uid);
                }}
              >
                <span className="block text-sm font-medium">{def.label[lang]}</span>
                {def.description ? <span className="block text-xs text-muted">{def.description[lang]}</span> : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* ---------- section editor ---------- */

function SectionEditor({
  section,
  path,
  def,
  onBack,
  set,
}: {
  section: SectionInstance;
  path: Path;
  def: TemplateManifest['sections'][number] | undefined;
  onBack: () => void;
  set: (path: Path, value: unknown, coalesce?: boolean) => void;
}) {
  const { t, lang } = useBuilder();
  return (
    <div className="grid gap-5" data-section-editor={section.uid}>
      <BackButton label={t('section.backToList')} onClick={onBack} />
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{def?.label[lang] ?? section.type}</h2>
        <label className="flex items-center gap-2 text-sm text-muted">
          <input
            type="checkbox"
            className="size-4 accent-gold"
            checked={section.enabled}
            onChange={(e) => set([...path, 'enabled'], e.target.checked, false)}
          />
          {t('section.show')}
        </label>
      </div>
      {def?.description ? <p className="-mt-3 text-sm text-muted">{def.description[lang]}</p> : null}
      {def
        ? Object.entries(def.fields).map(([key, field]) => (
            <Field
              key={`${section.uid}-${key}`}
              def={field}
              value={key in section.data ? section.data[key] : def.defaults[key]}
              path={[...path, 'data', key]}
              onChange={(v) => set([...path, 'data', key], v)}
            />
          ))
        : null}
    </div>
  );
}
