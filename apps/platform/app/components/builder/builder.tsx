'use client';
/**
 * The visual builder. The page itself is in the middle: click a text, photo or section to edit it in the panel,
 * double-click a text to type on the page, drag widgets and sections where they belong. Everything here changes
 * one JSON config (pages → sections → elements); the canvas, the panel and the sections drawer all show it.
 */
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PageKey, SectionInstance, SiteConfig, SiteContent, TemplateManifest } from '@dsb/schema';
import { builderT } from '../../../lib/builder-i18n';
import {
  getAt,
  moveItem,
  pagePath,
  pathKey,
  problemsAt,
  setAt,
  siteFieldGroups,
  siteFieldValue,
  type Path,
} from '../../../lib/builder-model';
import {
  addWidget,
  dropSection,
  duplicateSection,
  editItems,
  setElement,
  targetOf,
  type DropPlace,
  type Selection,
} from '../../../lib/editor-model';
import type { Lang } from '../../../lib/i18n';
import type { SectionStarters } from '../../../lib/section-starters';
import { COLUMNS, WIDGETS, type Widget } from '../../../lib/widget-catalog';
import { Canvas, type CanvasHandle, type Device } from './canvas';
import type { Hit, OverlayText, Payload, SectionAction } from './canvas-overlay';
import { Boundary } from './boundary';
import { BuilderContext, type BuilderEnv, type MediaKind } from './context';
import { Field } from './fields';
import { FirstHint } from './first-hint';
import { Icon } from './icons';
import { Inspector, type ItemAction } from './inspector';
import type { DesignChoice } from './template-switcher';
import { TopBar } from './top-bar';
import { useEditor } from './use-editor';
import { ownWidget, WidgetLibrary } from './widget-library';

// Loaded when they are first opened, so that the page to edit comes first.
// Loaded after the page itself, then fetched quietly, so that they open at once.
const parts = {
  media: () => import('./media-library'),
  navigator: () => import('./navigator'),
  designs: () => import('./template-switcher'),
};
const MediaLibrary = dynamic(() => parts.media().then((m) => m.MediaLibrary));
const Navigator = dynamic(() => parts.navigator().then((m) => m.Navigator));
const TemplateSwitcher = dynamic(() => parts.designs().then((m) => m.TemplateSwitcher));

interface Props {
  site: { id: string; revision: number; templateId: string };
  manifest: TemplateManifest;
  config: SiteConfig;
  content: SiteContent;
  lang: Lang;
  /** Sample content for new sections, by type. */
  starters: SectionStarters;
  /** Font families that can be chosen. */
  fonts: string[];
  designs: DesignChoice[];
  /** Photo search is set up on the server. */
  photoSearch: boolean;
}

type Picking = { onPick: (path: string) => void; kind: MediaKind };

/** The page a detail page's own content comes from; a note says where to edit it. */
const NOTES = {
  project: 'page.detailNote',
  agent: 'page.agentNote',
  country: 'page.countryNote',
  destination: 'page.destinationNote',
  insight: 'page.insightNote',
} as const;

const inField = (target: EventTarget | null) => {
  const el = target as Element | null;
  return Boolean(el?.closest?.('input, textarea, select, [contenteditable]'));
};

export function Builder({
  site,
  manifest,
  config: initial,
  content,
  lang,
  starters,
  fonts,
  designs,
  photoSearch,
}: Props) {
  const t = useMemo(() => builderT(lang), [lang]);
  const editor = useEditor(site, initial, content, manifest, t);
  const { config, problems, change, set } = editor;

  /* --- what is shown --- */
  const pages = manifest.pages.filter((p) => config.pages[p]);
  const [page, setPage] = useState<PageKey>(pages[0] ?? 'home');
  const [pageLang, setPageLang] = useState<'en' | 'ar'>(config.site.languages.default);
  useEffect(() => {
    // Without a network they are fetched when opened.
    const timer = setTimeout(() => Object.values(parts).forEach((load) => void load().catch(() => undefined)), 800);
    return () => clearTimeout(timer);
  }, []);
  const [device, setDevice] = useState<Device>('desktop');
  const [tab, setTab] = useState<'widgets' | 'site'>('widgets');
  const [siteGroup, setSiteGroup] = useState<string | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [designOpen, setDesignOpen] = useState(false);
  /** Dialogs that were opened once stay in the page, so that closing them is smooth. */
  const [used, setUsed] = useState({ media: false, design: false });
  const [publishing, setPublishing] = useState(false);
  /** Set by "add above / below": where the next widget from the panel goes. */
  const [addAt, setAddAt] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: boolean } | null>(null);
  const canvas = useRef<CanvasHandle>(null);
  const dragging = useRef<Payload | null>(null);
  const lastSection = useRef<string | null>(null);

  const path = pagePath(page, content);
  const sections = useMemo(() => config.pages[page]?.sections ?? [], [config, page]);
  const sectionsPath = useMemo<Path>(() => ['pages', page, 'sections'], [page]);
  const defs = useMemo(() => new Map(manifest.sections.map((d) => [d.type, d])), [manifest]);
  const groups = useMemo(() => siteFieldGroups(manifest), [manifest]);
  const swatches = useMemo(() => {
    const colors = { ...(manifest.tokens.colors as Record<string, string>), ...config.brand.colors };
    return [...new Set(Object.values(colors).filter((c) => /^#[0-9a-f]{6}$/i.test(c)))].slice(0, 8);
  }, [manifest, config.brand.colors]);

  const index = selection ? sections.findIndex((s) => s.uid === selection.uid) : -1;
  const section = index === -1 ? null : sections[index]!;
  const def = section ? defs.get(section.type) : undefined;
  // What was selected may be gone (undo, a removed item): then its section, or nothing, is.
  const active = useMemo<Selection | null>(() => {
    if (!selection || !section || !def) return null;
    if (selection.key === undefined) return selection;
    return targetOf(config, [...sectionsPath, index], section, def, selection.key) ? selection : { uid: section.uid };
  }, [selection, section, def, config, sectionsPath, index]);

  const select = useCallback((next: Selection | null) => {
    setSelection(next);
    if (next) {
      lastSection.current = next.uid;
      setPanelOpen(true);
      setAddAt(null);
    }
  }, []);
  const choosePage = (next: PageKey) => {
    setPage(next);
    setSelection(null);
    setAddAt(null);
  };

  /* --- media library --- */
  const [picking, setPicking] = useState<Picking | null>(null);
  const pickMedia = useCallback((onPick: (path: string) => void, kind: MediaKind = 'image') => {
    setUsed((u) => ({ ...u, media: true }));
    setPicking({ onPick, kind });
  }, []);

  /* --- edits --- */
  const setSections = useCallback(
    (next: SectionInstance[], key: string | null = null) =>
      change((c) => ({ ...c, pages: { ...c.pages, [page]: { ...c.pages[page], sections: next } } }), key),
    [change, page],
  );
  /** Changes one section as it is now (several changes may come before the next render). */
  const editSection = useCallback(
    (uid: string, edit: (section: SectionInstance) => SectionInstance, key: string | null) =>
      change((c) => {
        const current = c.pages[page]?.sections ?? [];
        return {
          ...c,
          pages: {
            ...c.pages,
            [page]: { ...c.pages[page], sections: current.map((s) => (s.uid === uid ? edit(s) : s)) },
          },
        };
      }, key),
    [change, page],
  );

  /** A short message; `undo` when it is about the change just made. */
  const said = useRef(false);
  const say = useCallback((text: string, undo = false) => {
    said.current = undo;
    setToast({ text, undo });
  }, []);
  useEffect(() => {
    // Its "undo" is for that change only: gone with the next one.
    if (said.current) said.current = false;
    else setToast((shown) => (shown?.undo ? null : shown));
  }, [config]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const openLibrary = (at: number | null) => {
    setSelection(null);
    setTab('widgets');
    setPanelOpen(true);
    setAddAt(at);
  };

  const onAction = (action: SectionAction, uid: string) => {
    const at = sections.findIndex((s) => s.uid === uid);
    if (at === -1) return;
    switch (action) {
      case 'add-above':
        return openLibrary(at);
      case 'add-below':
        return openLibrary(at + 1);
      case 'up':
      case 'down': {
        const to = action === 'up' ? at - 1 : at + 1;
        if (!sections[to]) return;
        setSections(moveItem(sections, at, to));
        return select({ uid });
      }
      case 'duplicate': {
        if (!defs.get(sections[at]!.type)?.repeatable) return say(t('section.once'));
        const next = duplicateSection(sections, at);
        setSections(next);
        return select({ uid: next[at + 1]!.uid });
      }
      case 'delete':
        setSections(sections.filter((s) => s.uid !== uid));
        setSelection((s) => (s?.uid === uid ? null : s));
        return say(t('section.deleted'), true);
    }
  };

  const onItem = (action: ItemAction, list: string, at: number) => {
    if (!section || !def) return;
    const result = editItems(section, def, list, at, action);
    if (result.section === section) return;
    setSections(sections.map((s) => (s === section ? result.section : s)));
    const field = active?.key?.split('.')[2];
    select(
      result.index === null
        ? { uid: section.uid }
        : { uid: section.uid, key: [list, result.index, field].filter((p) => p !== undefined).join('.') },
    );
    if (action === 'delete') say(t('item.deleted'), true);
  };

  const findWidget = (id: string): Widget | null => {
    const own = id.startsWith('own:') ? defs.get(id.slice(4)) : undefined;
    return own ? ownWidget(own) : (WIDGETS.find((w) => w.id === id) ?? null);
  };
  const add = (widget: Widget, place: DropPlace) => {
    const added = addWidget(widget, place, sections, page, manifest, config, starters);
    if (!added) return say(t('library.notHere'));
    setSections(added.sections);
    select(added.selection);
  };
  /** A click in the panel: where "add above" or "add below" asked for it, else under the section last worked on. */
  const addFromPanel = (widget: Widget) => {
    const last = sections.findIndex((s) => s.uid === lastSection.current);
    const at = addAt ?? (last === -1 ? sections.length : last + 1);
    const near = sections[at - 1];
    // Another heading or button after one just added goes into the same block.
    if (widget.element && near?.type === COLUMNS && addAt === null)
      return add(widget, { kind: 'column', uid: near.uid, column: 1, before: null });
    add(widget, { kind: 'section', index: at });
  };

  const onDrop = (payload: Payload, place: DropPlace) => {
    if ('section' in payload) {
      if (place.kind !== 'section') return;
      setSections(dropSection(sections, payload.section, place.index));
      return select({ uid: payload.section });
    }
    const widget = findWidget(payload.widget);
    if (widget) add(widget, place);
  };

  const elementOf = (hit: Hit) => {
    const at = sections.findIndex((s) => s.uid === hit.uid);
    const hitSection = sections[at];
    const hitDef = hitSection && defs.get(hitSection.type);
    if (!hitSection || !hitDef || hit.key === undefined) return null;
    const target = targetOf(config, [...sectionsPath, at], hitSection, hitDef, hit.key);
    return target ? { section: hitSection, def: hitDef, target } : null;
  };

  const changePhoto = (hit: Hit) => {
    const found = elementOf(hit);
    if (!found || !hit.key) return;
    const { uid, key } = hit;
    select({ uid, key });
    pickMedia((file) => editSection(uid, (s) => setElement(s, found.def, key, file), null));
  };

  /** Typing on the page. */
  const typeOnPage = (hit: Hit) => {
    const found = elementOf(hit);
    if (!found || !hit.mark || hit.key === undefined) return;
    const { target } = found;
    const { uid, key } = hit;
    const { def: field } = target;
    if (field.kind !== 'text' && field.kind !== 'richtext' && field.kind !== 'link') return;
    const isLink = field.kind === 'link';
    const words = isLink ? (target.value as { label: unknown }).label : target.value;
    const localized = field.localized;
    const value = localized ? ((words as Record<string, string> | undefined)?.[pageLang] ?? '') : String(words ?? '');
    const inner = [...(isLink ? ['label'] : []), ...(localized ? [pageLang] : [])];
    const write = (text: string) => {
      const step = `${uid}/${key}:typing`;
      if (key.startsWith('@forms.')) change((c) => setAt(c, [...target.path, ...inner], text), step);
      else editSection(uid, (s) => setElement(s, found.def, [key, ...inner].join('.'), text), step);
    };
    select({ uid, key });
    canvas.current?.startInline(hit, {
      value,
      max: isLink ? 60 : field.max,
      lines: field.kind === 'richtext' || (field.kind === 'text' && field.multiline),
      onInput: write,
      onEnd: (text) => write(text ?? value),
    });
  };

  /* --- keyboard, on the page and around it --- */
  const onKey = (e: KeyboardEvent) => {
    const command = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();
    if (command && !e.altKey && (key === 'z' || key === 'y')) {
      e.preventDefault();
      if (key === 'y' || e.shiftKey) editor.redo();
      else editor.undo();
      return;
    }
    if (command && key === 's') {
      e.preventDefault();
      void editor.flush();
      return;
    }
    if (inField(e.target) || document.querySelector('dialog[open]') || !active) return;
    const [list, at] = active.key?.split('.') ?? [];
    const item = at !== undefined && /^\d+$/.test(at) ? Number(at) : null;
    const isList = item !== null && def?.fields[list!]?.kind === 'list';
    if (e.key === 'Escape') select(active.key === undefined ? null : { uid: active.uid });
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (isList) onItem('delete', list!, item);
      else if (active.key === undefined) onAction('delete', active.uid);
      else return;
    } else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      const way = e.key === 'ArrowUp' ? 'up' : 'down';
      if (isList) onItem(way, list!, item);
      else onAction(way, active.uid);
    } else if (command && key === 'd') {
      if (isList) onItem('duplicate', list!, item);
      else onAction('duplicate', active.uid);
    } else return;
    e.preventDefault();
  };
  const keys = useRef(onKey);
  useEffect(() => {
    keys.current = onKey;
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  /* --- leaving --- */
  const publish = async () => {
    setPublishing(true);
    if (await editor.flush()) window.location.href = `/sites/${site.id}/publish`;
    else setPublishing(false);
  };

  const openDesigns = () => {
    setUsed((u) => ({ ...u, design: true }));
    setDesignOpen(true);
  };

  const env: BuilderEnv = {
    siteId: site.id,
    lang,
    t,
    config,
    content,
    problems,
    anchors: sections.map((s) => s.uid),
    narrow: pageLang,
    pickMedia,
  };
  const overlayText: OverlayText = {
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    sectionName: (uid) => defs.get(sections.find((s) => s.uid === uid)?.type ?? '')?.label[lang] ?? uid,
    editText: t('canvas.editText'),
    changePhoto: t('canvas.changePhoto'),
    editButton: t('canvas.editButton'),
    editItem: t('canvas.editItem'),
    empty: t('canvas.empty'),
    drag: t('section.drag'),
    actions: {
      'add-above': t('section.addAbove'),
      'add-below': t('section.addBelow'),
      up: t('section.up'),
      down: t('section.down'),
      duplicate: t('section.duplicate'),
      delete: t('section.delete'),
    },
  };
  const group = siteGroup ? groups.find((g) => g.id === siteGroup) : undefined;
  const note = page in NOTES ? t(NOTES[page as keyof typeof NOTES]) : null;
  const design = designs.find((d) => d.id === site.templateId);

  return (
    <BuilderContext.Provider value={env}>
      <div
        className="fixed inset-0 z-40 grid grid-rows-[auto_1fr] bg-ink"
        data-builder
        data-version={editor.version}
        data-page={page}
        data-selected={active ? `${active.uid}${active.key === undefined ? '' : `/${active.key}`}` : ''}
      >
        <TopBar
          t={t}
          editor={editor}
          brand={config.brand.name[lang] || config.brand.name.en}
          design={design?.name[lang] ?? site.templateId}
          onDesign={openDesigns}
          page={page}
          pages={pages}
          onPage={choosePage}
          device={device}
          onDevice={setDevice}
          languages={config.site.languages.enabled}
          pageLang={pageLang}
          onLang={setPageLang}
          panelOpen={panelOpen}
          onPanel={() => setPanelOpen((v) => !v)}
          navigatorOpen={navigatorOpen}
          onNavigator={() => setNavigatorOpen((v) => !v)}
          previewUrl={`/preview/${site.id}/${pageLang}/${path ?? ''}`}
          dashboard={`/sites/${site.id}/dashboard`}
          onPublish={publish}
          publishing={publishing}
        />

        <div className="relative flex min-h-0 flex-col-reverse lg:flex-row">
          {/* panel: widgets and settings, or what is selected */}
          <aside
            aria-label={t('panel.title')}
            data-panel
            aria-hidden={!panelOpen}
            inert={!panelOpen}
            className={`flex min-h-0 flex-col overflow-hidden border-line bg-panel transition-[width,height] duration-300 motion-reduce:transition-none lg:h-auto lg:border-e ${panelOpen ? 'h-1/2 border-t lg:w-[19.5rem] lg:border-t-0' : 'h-0 lg:w-0 lg:border-e-0'}`}
          >
            <div className="flex min-h-0 w-full flex-1 flex-col lg:w-[19.5rem]">
              {active && section && def ? (
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <Boundary
                    message={t('part.failed')}
                    retry={t('canvas.retry')}
                    resetKey={`${active.uid}/${active.key ?? ''}`}
                  >
                    <Inspector
                      // A new element opens on its content.
                      key={`${active.uid}/${active.key ?? ''}`}
                      section={section}
                      sectionPath={[...sectionsPath, index]}
                      def={def}
                      selection={active}
                      fonts={fonts}
                      swatches={swatches}
                      taken={sections.filter((s) => s !== section).map((s) => s.uid)}
                      onSelect={select}
                      onSection={(next, key) =>
                        setSections(
                          sections.map((s) => (s === section ? next : s)),
                          key,
                        )
                      }
                      onConfig={(at, value) => set(at, value)}
                      onAction={(action) => onAction(action, section.uid)}
                      onItem={onItem}
                    />
                  </Boundary>
                </div>
              ) : (
                <>
                  <div className="flex border-b border-line" role="tablist">
                    {(['widgets', 'site'] as const).map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        data-tab={id}
                        className="flex flex-1 items-center justify-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted aria-selected:border-gold aria-selected:text-fg"
                        onClick={() => setTab(id)}
                      >
                        <Icon name={id === 'widgets' ? 'plus' : 'settings'} className="size-4" />
                        {t(`tab.${id}`)}
                      </button>
                    ))}
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto p-4">
                    {tab === 'widgets' ? (
                      <WidgetLibrary
                        manifest={manifest}
                        page={page}
                        sections={sections}
                        place={
                          addAt === null
                            ? null
                            : sections[addAt - 1]
                              ? t('library.below', { name: overlayText.sectionName(sections[addAt - 1]!.uid) })
                              : t('library.top')
                        }
                        onCancelPlace={() => setAddAt(null)}
                        onAdd={addFromPanel}
                        onDrag={(payload) => {
                          dragging.current = payload;
                        }}
                      />
                    ) : group ? (
                      <div className="grid gap-5">
                        <button
                          type="button"
                          className="justify-self-start text-sm text-muted hover:text-gold"
                          data-back
                          onClick={() => setSiteGroup(null)}
                        >
                          <span aria-hidden className="inline-block rtl:rotate-180">
                            ←
                          </span>{' '}
                          {t('tab.site')}
                        </button>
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
                    ) : (
                      <ul className="grid gap-2">
                        {groups.map((g) => (
                          <li key={g.id}>
                            <button
                              type="button"
                              data-site-group={g.id}
                              className="flex w-full items-center justify-between rounded-xl border border-line bg-raised/50 px-4 py-3 text-start hover:border-gold"
                              onClick={() => setSiteGroup(g.id)}
                            >
                              <span className="font-medium">{g.label[lang]}</span>
                              {g.fields.some((f) => problemsAt(problems, f.path).length > 0) ? (
                                <span className="size-2 rounded-full bg-danger" title={t('section.problems')} />
                              ) : null}
                              <span aria-hidden className="text-muted rtl:rotate-180">
                                ›
                              </span>
                            </button>
                          </li>
                        ))}
                        <li className="md:hidden">
                          <button type="button" className="btn-ghost w-full text-sm" onClick={openDesigns}>
                            {t('design.title')}
                          </button>
                        </li>
                      </ul>
                    )}
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* the page */}
          <main className="relative min-h-0 min-w-0 flex-1 bg-[#0b0d12] p-2 lg:p-3" aria-label={t('preview.title')}>
            {editor.backup ? (
              <div
                role="alert"
                data-backup
                className="absolute inset-x-3 top-3 z-20 mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-gold bg-panel px-4 py-3 text-sm shadow-2xl"
              >
                <p className="flex-1">{t('backup.found')}</p>
                <button type="button" className="btn !px-3 !py-1.5 text-sm" onClick={editor.restore}>
                  {t('backup.restore')}
                </button>
                <button type="button" className="text-muted hover:text-fg" onClick={editor.discard}>
                  {t('backup.discard')}
                </button>
              </div>
            ) : null}
            {path === null ? (
              <p className="grid h-full place-items-center text-sm text-muted">{t('ref.empty')}</p>
            ) : (
              <Boundary message={t('part.failed')} retry={t('canvas.retry')} resetKey={`${pageLang}/${path}`}>
                <Canvas
                  ref={canvas}
                  siteId={site.id}
                  lang={pageLang}
                  path={path}
                  device={device}
                  title={t('preview.title')}
                  config={config}
                  valid={editor.valid}
                  saved={{ config: editor.savedConfig, version: editor.version }}
                  sections={sections}
                  selection={active}
                  text={overlayText}
                  dragging={dragging}
                  onDrag={(payload) => {
                    dragging.current = payload;
                  }}
                  onSelect={(hit) => select(hit.key === undefined ? { uid: hit.uid } : { uid: hit.uid, key: hit.key })}
                  onFrame={(part) => {
                    setSelection(null);
                    setPanelOpen(true);
                    setTab('site');
                    setSiteGroup(part === 'header' ? 'brand' : 'contact');
                  }}
                  onInline={typeOnPage}
                  onPhoto={changePhoto}
                  onAction={onAction}
                  onDrop={onDrop}
                  onKey={onKey}
                  revision={editor.revision}
                  words={{
                    loading: t('canvas.loading'),
                    slow: t('canvas.slow'),
                    failed: t('canvas.failed'),
                    retry: t('canvas.retry'),
                    sectionFailed: t('canvas.sectionFailed'),
                  }}
                />
              </Boundary>
            )}
            <FirstHint t={t} />
            {toast ? (
              <div
                role="status"
                data-toast
                className="absolute inset-x-3 bottom-4 z-30 mx-auto flex w-fit max-w-full items-center gap-4 rounded-xl border border-line bg-raised px-4 py-2.5 text-sm shadow-2xl"
              >
                {toast.text}
                {toast.undo ? (
                  <button
                    type="button"
                    className="font-semibold text-gold"
                    onClick={() => {
                      editor.undo();
                      setToast(null);
                    }}
                  >
                    {t('undo')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </main>
          {navigatorOpen ? (
            <Navigator
              sections={sections}
              defs={defs}
              sectionsPath={sectionsPath}
              selected={active?.uid ?? null}
              note={note}
              onSelect={(uid) => {
                select({ uid });
                canvas.current?.reveal({ uid });
              }}
              onAction={onAction}
              onToggle={(uid, enabled) => editSection(uid, (s) => ({ ...s, enabled }), null)}
              onDrop={(uid, at) => setSections(dropSection(sections, uid, at))}
              onAdd={() => openLibrary(sections.length)}
              onClose={() => setNavigatorOpen(false)}
            />
          ) : null}
        </div>
      </div>
      {used.media ? (
        <MediaLibrary
          siteId={site.id}
          t={t}
          open={picking !== null}
          kind={picking?.kind}
          photoSearch={photoSearch}
          onPick={(file) => picking?.onPick(file)}
          onClose={() => setPicking(null)}
        />
      ) : null}
      {used.design ? (
        <TemplateSwitcher
          siteId={site.id}
          current={site.templateId}
          designs={designs}
          lang={lang}
          t={t}
          open={designOpen}
          onClose={() => setDesignOpen(false)}
          prepare={async () => ((await editor.flush()) ? editor.revision() : null)}
        />
      ) : null}
    </BuilderContext.Provider>
  );
}
