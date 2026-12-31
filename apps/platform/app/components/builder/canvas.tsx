'use client';
/**
 * The page being edited: the design itself in a frame, with the builder's outlines and buttons over it. The page is
 * drawn by the server from the config as it is being edited, and only what changed is updated.
 */
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { sectionStylesCss, type SectionInstance, type SiteConfig } from '@dsb/schema';
import type { DropPlace, Selection } from '../../../lib/editor-model';
import { CanvasOverlay, type Hit, type OverlayText, type Payload, type SectionAction } from './canvas-overlay';
import {
  numberFrame,
  patchPage,
  readPage,
  sectionRanges,
  between,
  marksIn,
  showText,
  type Drawn,
} from './canvas-patch';
import { CanvasCover } from './canvas-cover';
import { startInline, type InlineOptions } from './inline-edit';

export type Device = 'desktop' | 'tablet' | 'phone';
const WIDTH: Record<Exclude<Device, 'desktop'>, number> = { tablet: 820, phone: 390 };
/** Below this width designs show their tablet layout, so a narrower window shows the desktop page smaller. */
const DESKTOP = 1280;
/** After the last keystroke; the panel's own texts show at once (showText). */
const DRAW_DELAY = 90;

const EDIT_STYLE = `[data-reveal],[data-intro]{transition:none!important;animation:none!important}
html{scroll-behavior:auto!important}
[data-dsb-section]{cursor:default}
[data-dsb-attr*="src="],[data-dsb-section] a,[data-dsb-section] button{cursor:pointer}
[data-dsb-empty]{min-height:90px;display:grid;place-items:center;background:repeating-linear-gradient(45deg,#8882 0 10px,#8881 10px 20px);font:500 15px/1.4 system-ui,sans-serif;color:inherit}
[data-dsb-empty]::after{content:var(--dsb-empty)}
[data-dsb-failed]::after{content:var(--dsb-failed)}
img[data-dsb-broken]{min-height:120px;min-width:120px;background:repeating-linear-gradient(45deg,#8883 0 10px,#8881 10px 20px)}
[data-dsb-col]:empty,[data-dsb-col]:not(:has([data-dsb-item])){min-height:80px;outline:1px dashed #8888;outline-offset:-1px}
[data-dsb-item]:is(figure):empty{min-height:120px;outline:1px dashed #8888}`;

/** Endless movement (tickers) stands still, so that what moves can be clicked. */
const holdStill = (doc: Document) => {
  for (const animation of doc.getAnimations())
    if (animation.effect?.getComputedTiming().iterations === Infinity) animation.pause();
};

/** The page's own scripts have run: it can be edited, even while its photos are still coming. */
function pageReady(win: Window | null | undefined): win is Window & { __dsbSource?: string; __dsbRevision?: number } {
  if (!win || win.location.href === 'about:blank') return false;
  if (win.document.readyState === 'complete') return true;
  const [timing] = win.performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return Boolean(timing && timing.domContentLoadedEventEnd > 0);
}

/** A photo that cannot be shown gets a striped place, so that it can still be clicked and changed. */
function watchPhotos(doc: Document) {
  const mark = (target: EventTarget | null, broken: boolean) => {
    if ((target as Element | null)?.tagName === 'IMG')
      (target as HTMLImageElement).toggleAttribute('data-dsb-broken', broken);
  };
  doc.addEventListener('error', (e) => mark(e.target, true), true);
  doc.addEventListener('load', (e) => mark(e.target, false), true);
  for (const img of doc.images) if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) mark(img, true);
}

/** How often to look whether the page is there, and when to say that it takes long. */
const LOOK_EVERY = 40;
const SLOW_AFTER = 12_000;

export interface CanvasHandle {
  showText: (uid: string, mark: string, value: string) => void;
  startInline: (hit: Hit, options: InlineOptions) => void;
  reveal: (selection: Selection) => void;
}

interface Props {
  ref?: Ref<CanvasHandle>;
  siteId: string;
  lang: 'en' | 'ar';
  /** Address inside the language, e.g. "about/". */
  path: string;
  device: Device;
  title: string;
  config: SiteConfig;
  /** The config can be drawn (no field is wrong). */
  valid: boolean;
  /** What the last save stored, and its number: shown as data-version once the page shows exactly that. */
  saved: { config: SiteConfig; version: number };
  /** The site's version on the server after the last save. */
  revision: () => number;
  sections: SectionInstance[];
  selection: Selection | null;
  text: OverlayText;
  dragging: { current: Payload | null };
  onDrag: (payload: Payload | null) => void;
  onSelect: (hit: Hit) => void;
  onFrame: (part: 'header' | 'footer') => void;
  onInline: (hit: Hit) => void;
  onPhoto: (hit: Hit) => void;
  onAction: (action: SectionAction, uid: string) => void;
  onDrop: (payload: Payload, place: DropPlace) => void;
  onKey: (event: KeyboardEvent) => void;
  words: { loading: string; slow: string; failed: string; retry: string; sectionFailed: string };
}

export function Canvas(props: Props) {
  const { siteId, lang, path, device, title, config, valid, saved, sections, selection } = props;
  const base = `/preview/${siteId}/~edit`;
  const frame = useRef<HTMLIFrameElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const overlay = useRef<CanvasOverlay | null>(null);
  const drawn = useRef<Drawn | null>(null);
  const css = useRef('');
  const inline = useRef<{ uid: string; stop: () => void } | null>(null);
  const waiting = useRef<Selection | null>(null);
  /** The selection comes from a click on the page: what was clicked is in view, so the page stays put. */
  const clicked = useRef(false);
  const [shown, setShown] = useState<{ config: SiteConfig; at: string } | null>(null);
  const [ready, setReady] = useState({ address: '', load: 0 });
  /** The page did not come (an error, or signed out); `attempt` opens it again in a new frame. */
  const [trouble, setTrouble] = useState<{ address: string; kind: 'slow' | 'failed' } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const setUpDoc = useRef<Document | null>(null);
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  /* ---------- size ---------- */

  const [room, setRoom] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setRoom({ width, height });
    });
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  // On a phone-sized screen the desktop page is shown as wide as the screen instead of tiny.
  const width = device !== 'desktop' ? WIDTH[device] : room.width < 700 ? room.width : Math.max(room.width, DESKTOP);
  const scale = width > 0 ? Math.min(1, room.width / width) : 1;

  const zoom = useRef(1);
  useEffect(() => {
    zoom.current = scale;
    overlay.current?.zoom(scale);
  }, [scale]);

  /* ---------- the look settings, applied here at once ---------- */

  const applyLook = useCallback(() => {
    const doc = frame.current?.contentDocument;
    if (!doc?.head) return;
    let style = doc.head.querySelector<HTMLStyleElement>('style[data-dsb-look]');
    if (!style) {
      style = doc.createElement('style');
      style.setAttribute('data-dsb-look', '');
      doc.head.append(style);
    }
    const next = sectionStylesCss(
      latest.current.sections,
      (ref) => (ref.startsWith('https://') ? ref : `${base}/${ref}`),
      // Hidden on this device: faded, so that it can still be found and shown again.
      'opacity:.3!important',
    );
    if (style.textContent !== next) style.textContent = next;
  }, [base]);
  useEffect(() => {
    applyLook();
    overlay.current?.update();
  }, [sections, applyLook]);

  /* ---------- loading a page ---------- */

  const address = `${lang}/${path}`;
  const src = `${base}/${address}?elementor-preview=1`;

  /** Prepares a page for editing, once per page. */
  const setUp = () => {
    const win = frame.current?.contentWindow;
    if (!pageReady(win) || setUpDoc.current === win.document) return;
    const doc = win.document;
    setUpDoc.current = doc;
    const at = win.location.pathname.slice(base.length + 1);
    if (!win.__dsbSource) {
      // An error page, or the sign-in page.
      setTrouble({ address, kind: 'failed' });
      return;
    }
    setTrouble(null);
    overlay.current?.destroy();
    inline.current = null;
    drawn.current = readPage(`<!doctype html>${win.__dsbSource}`);
    drawn.current.doc.querySelectorAll('[data-dsb-source]').forEach((s) => s.remove());
    numberFrame(doc, drawn.current);
    css.current = doc.querySelector('style[data-dsb-sheet]')?.getAttribute('data-dsb-sheet') ?? '';
    const style = doc.createElement('style');
    style.setAttribute('data-dsb-css', '');
    style.textContent = EDIT_STYLE;
    doc.head.append(style);
    doc.documentElement.style.setProperty('--dsb-empty', JSON.stringify(latest.current.text.empty));
    doc.documentElement.style.setProperty('--dsb-failed', JSON.stringify(latest.current.words.sectionFailed));
    watchPhotos(doc);
    applyLook();
    const on = <K extends keyof Props>(name: K) =>
      ((...args: unknown[]) => (latest.current[name] as (...a: unknown[]) => void)(...args)) as Props[K];
    overlay.current = new CanvasOverlay(
      doc,
      { ...latest.current.text, sectionName: (uid) => latest.current.text.sectionName(uid) },
      {
        onSelect: (hit) => {
          clicked.current = true;
          latest.current.onSelect(hit);
        },
        onFrame: on('onFrame'),
        onInline: on('onInline'),
        onPhoto: on('onPhoto'),
        onAction: on('onAction'),
        onDrop: on('onDrop'),
        onDrag: on('onDrag'),
        onKey: on('onKey'),
        payload: () => latest.current.dragging.current,
        order: () => latest.current.sections.map((s) => s.uid),
      },
    );
    holdStill(doc);
    overlay.current.zoom(zoom.current);
    overlay.current.select(latest.current.selection);
    // The page as saved is already the page as it should be, unless something was changed meanwhile.
    const { saved: stored, revision, config: now } = latest.current;
    const same = win.__dsbRevision === revision() && now === stored.config;
    setShown(same ? { config: now, at: address } : null);
    setReady((r) => ({ address: at, load: r.load + 1 }));
  };
  const setUpRef = useRef(setUp);
  useEffect(() => {
    setUpRef.current = setUp;
  });

  // The frame starts loading with the editor's HTML, often before this code runs: its load event may be long gone.
  // So the page is looked at instead of waited for.
  useEffect(() => {
    setTrouble(null);
    const started = Date.now();
    const look = () => {
      let at: string | undefined;
      try {
        setUpRef.current();
        at = frame.current?.contentWindow?.location.pathname.replace(/\/$/, '');
      } catch (error) {
        // The browser's own error page (no connection) may not even be looked at. Stays until "try again".
        clearInterval(timer);
        console.error('[canvas]', error);
        setTrouble({ address, kind: 'failed' });
        return;
      }
      if (
        setUpDoc.current &&
        setUpDoc.current === frame.current?.contentDocument &&
        at === src.split('?')[0]!.replace(/\/$/, '')
      )
        clearInterval(timer);
      else if (Date.now() - started > SLOW_AFTER) setTrouble((now) => now ?? { address, kind: 'slow' });
    };
    const timer: ReturnType<typeof setInterval> = setInterval(look, LOOK_EVERY);
    look();
    return () => clearInterval(timer);
  }, [address, src, attempt]);

  const onLoad = () => {
    try {
      setUp();
    } catch {
      setTrouble({ address, kind: 'failed' });
      return;
    }
    const doc = frame.current?.contentDocument;
    if (doc && doc === setUpDoc.current) {
      holdStill(doc);
      overlay.current?.update();
    }
  };

  /* ---------- drawing changes ---------- */

  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef<AbortController | null>(null);

  const draw = useCallback(async () => {
    const { config: sending, lang: l, path: p } = latest.current;
    const at = `${l}/${p}`;
    request.current?.abort();
    const abort = new AbortController();
    request.current = abort;
    try {
      const res = await fetch(`/api/sites/${siteId}/canvas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: sending, lang: l, path: p, css: css.current }),
        signal: abort.signal,
      });
      if (!res.ok) {
        if (res.status >= 500) timer.current = setTimeout(draw, 2000);
        return;
      }
      const body = (await res.json()) as { html: string; cssPath: string; css?: string };
      const doc = frame.current?.contentDocument;
      if (abort.signal.aborted || !doc || !drawn.current) return;
      if (body.css !== undefined) {
        // In place of the old stylesheet, so that the order of the rules stays; no request, no flash.
        const old = doc.head.querySelector('link[rel=stylesheet],style[data-dsb-sheet]');
        const sheet = doc.createElement('style');
        sheet.setAttribute('data-dsb-sheet', '');
        sheet.textContent = body.css;
        old?.replaceWith(sheet);
        css.current = body.cssPath;
      }
      const next = readPage(body.html);
      next.doc.querySelectorAll('[data-dsb-source]').forEach((s) => s.remove());
      const busy = inline.current?.uid ?? null;
      if (!patchPage(doc, drawn.current, next, busy)) {
        // The page's scripts changed it beyond what can be matched: load it again as saved.
        frame.current!.contentWindow!.location.reload();
        return;
      }
      drawn.current = next;
      applyLook();
      holdStill(doc);
      overlay.current?.update();
      if (waiting.current && overlay.current?.reveal(waiting.current)) waiting.current = null;
      setShown({ config: sending, at });
    } catch (error) {
      if ((error as Error).name !== 'AbortError') timer.current = setTimeout(draw, 2000);
    }
  }, [siteId, applyLook]);

  const loaded = ready.address.replace(/\/$/, '') === address.replace(/\/$/, '');
  useEffect(() => {
    if (!loaded || !valid) return;
    if (shown && shown.config === config && shown.at === address) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(draw, shown ? DRAW_DELAY : 0);
    return () => clearTimeout(timer.current);
    // drawn again when the config or the page changes
  }, [config, valid, loaded, address, draw, shown, ready]);
  useEffect(
    () => () => {
      request.current?.abort();
      overlay.current?.destroy();
    },
    [],
  );

  /* ---------- selection ---------- */

  useEffect(() => {
    overlay.current?.select(selection);
    const inView = clicked.current;
    clicked.current = false;
    if (!selection || inView) return;
    // Something just added is not drawn yet: shown when it is.
    waiting.current = overlay.current?.reveal(selection) ? null : selection;
  }, [selection]);

  useImperativeHandle(props.ref, () => ({
    showText(uid, mark, value) {
      const doc = frame.current?.contentDocument;
      if (doc) showText(doc, uid, mark, value);
    },
    startInline(hit, options) {
      const doc = frame.current?.contentDocument;
      if (!doc || !hit.mark) return;
      let { mark } = hit;
      if (!mark.isConnected) {
        // The page was updated between the click and now.
        const range = sectionRanges(doc).get(hit.uid);
        const again = range && marksIn(between(range)).find((m) => m.data === mark.data);
        if (!again) return;
        mark = again;
      }
      inline.current?.stop();
      overlay.current?.pause(true);
      const stop = startInline(mark, {
        ...options,
        onEnd: (value) => {
          inline.current = null;
          overlay.current?.pause(false);
          options.onEnd(value);
          // Draw the section as it now is, also when nothing changed.
          clearTimeout(timer.current);
          timer.current = setTimeout(draw, 0);
        },
      });
      inline.current = { uid: hit.uid, stop };
    },
    reveal(target) {
      overlay.current?.reveal(target);
    },
  }));

  const current = shown?.config === saved.config && shown.at === address;
  const lastVersion = useRef(-1);
  if (current) lastVersion.current = saved.version;

  return (
    <div
      ref={area}
      data-preview
      // Not ready (-1) while another page opens.
      data-version={current ? saved.version : shown?.at === address ? lastVersion.current : -1}
      data-at={shown?.at ?? ''}
      className="relative size-full overflow-hidden"
    >
      <iframe
        key={attempt}
        ref={frame}
        src={src}
        title={title}
        data-preview-frame="front"
        onLoad={onLoad}
        // Grows and shrinks between screen sizes, but opens at its size.
        className={`absolute top-0 left-1/2 rounded-lg border-0 bg-white shadow-[0_12px_50px_rgb(0_0_0/0.45)] ${ready.load ? 'transition-[width,height,transform] duration-300 ease-out motion-reduce:transition-none' : ''}`}
        style={{
          width: `${width}px`,
          height: `${scale > 0 ? room.height / scale : room.height}px`,
          transform: `translateX(-50%) scale(${scale})`,
          transformOrigin: 'top center',
        }}
      />
      {loaded ? null : (
        <CanvasCover
          words={props.words}
          trouble={trouble?.address === address ? trouble.kind : null}
          onRetry={() => {
            setUpDoc.current = null;
            setTrouble(null);
            setAttempt((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
