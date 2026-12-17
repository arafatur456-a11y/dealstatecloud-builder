'use client';
/**
 * The live preview: two same-origin frames. A new version loads in the hidden one, takes over the scroll
 * position and replaces the visible one once painted, so saving never flashes a blank page.
 */
import { useEffect, useRef, useState } from 'react';

export type Device = 'desktop' | 'tablet' | 'phone';
const WIDTH: Record<Device, string> = { desktop: '100%', tablet: '820px', phone: '390px' };

const SELECTED_STYLE = `@view-transition{navigation:none}[data-dsb-selected]{outline:2px solid #e2b34c!important;outline-offset:-2px}[data-dsb-hover]{outline:1px dashed rgb(226 179 76/.7)!important;outline-offset:-1px;cursor:pointer}`;
/** After an edit the page is shown as it is, without replaying the entrance animations. */
const SETTLED_STYLE = `[data-reveal],[data-intro]{transition:none!important;animation:none!important}`;

interface Props {
  /** Address inside the preview to show, e.g. /preview/abc/en/about/ */
  src: string;
  /** Changes after every save: reload the current address. */
  version: number;
  device: Device;
  title: string;
  /** Section ids of the page shown; clicks on them select the section. */
  sectionIds: string[];
  selectedId: string | null;
  onNavigate: (pathname: string) => void;
  onSelect: (sectionId: string) => void;
}

export function PreviewFrame({ src, version, device, title, sectionIds, selectedId, onNavigate, onSelect }: Props) {
  const frames = [useRef<HTMLIFrameElement>(null), useRef<HTMLIFrameElement>(null)];
  const [front, setFront] = useState(0);
  /** Version shown in the visible frame (read by the QA script). */
  const [shownVersion, setShownVersion] = useState(version);
  const pendingVersion = useRef(version);
  const frontRef = useRef(0);
  const shown = useRef({ src: '', version: -1 });
  const pending = useRef<{ settled: boolean } | null>(null);
  const ids = useRef(sectionIds);
  const handlers = useRef({ onNavigate, onSelect });
  useEffect(() => {
    ids.current = sectionIds;
    handlers.current = { onNavigate, onSelect };
  });

  // Load src (navigation) or the same page again (new version) into the hidden frame.
  useEffect(() => {
    const first = shown.current.version === -1;
    const sameVersion = shown.current.version === version;
    if (!first && sameVersion && shown.current.src === src) return;
    const current = frames[frontRef.current]!.current;
    let url = src;
    let settled = false;
    if (!first && sameVersion === false && shown.current.src === src && current?.contentWindow) {
      // A save: keep the page the visitor is on (they may have followed a link inside the preview).
      const loc = current.contentWindow.location;
      url = loc.pathname + loc.search;
      settled = true;
    }
    shown.current = { src, version };
    const back = frames[1 - frontRef.current]!.current;
    if (first) {
      frames[0]!.current!.src = url;
      return;
    }
    pending.current = { settled };
    pendingVersion.current = version;
    back!.src = url;
    // frames are stable refs
  }, [src, version]);

  function decorate(frame: HTMLIFrameElement, settled: boolean) {
    const doc = frame.contentDocument;
    if (!doc) return;
    const style = doc.createElement('style');
    style.textContent = SELECTED_STYLE + (settled ? SETTLED_STYLE : '');
    doc.head?.appendChild(style);
    if (settled) doc.querySelectorAll('[data-reveal]').forEach((el) => el.classList.add('is-visible'));
    const sectionOf = (target: EventTarget | null) => {
      let el = target instanceof (frame.contentWindow as unknown as typeof window).Element ? (target as Element) : null;
      while (el && !(el.id && ids.current.includes(el.id))) el = el.parentElement;
      return el;
    };
    doc.addEventListener('click', (e) => {
      const el = sectionOf(e.target);
      if (el) handlers.current.onSelect(el.id);
    });
    let hovered: Element | null = null;
    doc.addEventListener('mouseover', (e) => {
      const el = sectionOf(e.target);
      if (el === hovered) return;
      hovered?.removeAttribute('data-dsb-hover');
      hovered = el;
      el?.setAttribute('data-dsb-hover', '');
    });
  }

  function handleLoad(index: number) {
    const frame = frames[index]!.current!;
    const win = frame.contentWindow;
    if (!win || win.location.href === 'about:blank') return;
    if (index === frontRef.current && pending.current === null) {
      // The visible frame navigated (a link inside the preview, or the first load).
      decorate(frame, false);
      handlers.current.onNavigate(win.location.pathname);
      return;
    }
    if (index !== frontRef.current && pending.current) {
      const { settled } = pending.current;
      pending.current = null;
      decorate(frame, settled);
      const old = frames[frontRef.current]!.current;
      const oldWin = old?.contentWindow;
      if (settled && oldWin && oldWin.location.pathname === win.location.pathname) win.scrollTo(0, oldWin.scrollY);
      frontRef.current = index;
      setFront(index);
      setShownVersion(pendingVersion.current);
      handlers.current.onNavigate(win.location.pathname);
    }
  }

  // Outline the selected section and bring it into view.
  useEffect(() => {
    const doc = frames[front]!.current?.contentDocument;
    if (!doc) return;
    doc.querySelectorAll('[data-dsb-selected]').forEach((el) => el.removeAttribute('data-dsb-selected'));
    if (!selectedId) return;
    const el = doc.getElementById(selectedId);
    if (!el) return;
    el.setAttribute('data-dsb-selected', '');
    const rect = el.getBoundingClientRect();
    const view = doc.defaultView!;
    if (rect.bottom < 0 || rect.top > view.innerHeight) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    // frames are stable refs
  }, [selectedId, front, version]);

  return (
    <div
      data-preview
      data-version={shownVersion}
      className="relative mx-auto h-full transition-[width] duration-300"
      style={{ width: WIDTH[device], maxWidth: '100%' }}
    >
      {[0, 1].map((index) => (
        <iframe
          key={index}
          ref={frames[index]}
          title={title}
          data-preview-frame={index === front ? 'front' : 'back'}
          aria-hidden={index !== front}
          tabIndex={index === front ? 0 : -1}
          onLoad={() => handleLoad(index)}
          className={`absolute inset-0 size-full rounded-lg border border-line bg-white ${index === front ? 'z-10' : 'pointer-events-none z-0 opacity-0'}`}
        />
      ))}
    </div>
  );
}
