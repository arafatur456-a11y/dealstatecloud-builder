/**
 * What the builder draws over the page: outlines of the section and element under the pointer, the bar with a
 * section's actions, the "change photo" button and the line where a dragged widget will land. It lives in a shadow
 * root next to the page's body, so neither the design's styles nor the Arabic page's direction reach it.
 */
import type { ColumnWidget } from '../../../lib/widget-catalog';
import type { DropPlace, Selection } from '../../../lib/editor-model';

export type SectionAction = 'add-above' | 'add-below' | 'up' | 'down' | 'duplicate' | 'delete';
export type ElementKind = 'text' | 'image' | 'button' | 'item';

export interface Hit {
  uid: string;
  key?: string;
  kind?: ElementKind;
  /** The element on the page. */
  el?: Element;
  /** The mark of the text under the pointer, for typing on the page. */
  mark?: Comment;
  /** The section's background photo, when the pointer is on nothing else. */
  backdrop?: string;
}

/** What is being dragged, shared by the panel and the page (the browser hides it until the drop). */
export type Payload = { widget: string; element?: ColumnWidget } | { section: string };

export interface OverlayText {
  dir: 'ltr' | 'rtl';
  sectionName: (uid: string) => string;
  editText: string;
  changePhoto: string;
  editButton: string;
  editItem: string;
  empty: string;
  actions: Record<SectionAction, string>;
  drag: string;
}

export interface OverlayEvents {
  onSelect: (hit: Hit) => void;
  onFrame: (part: 'header' | 'footer') => void;
  onInline: (hit: Hit) => void;
  onPhoto: (hit: Hit) => void;
  onAction: (action: SectionAction, uid: string) => void;
  onDrop: (payload: Payload, place: DropPlace) => void;
  onDrag: (payload: Payload | null) => void;
  onKey: (event: KeyboardEvent) => void;
  payload: () => Payload | null;
  /** The page's sections in order, as the builder has them (some may be hidden on the page). */
  order: () => string[];
}

const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.layer{position:absolute;inset:0 auto auto 0;width:0;height:0;z-index:2147483646;font:600 calc(12px*var(--z,1))/1.2 system-ui,'IBM Plex Sans Arabic',sans-serif}
.box{position:absolute;pointer-events:none;display:none;transition:opacity .12s}
.box.on{display:block}
.section{border:1px solid rgb(226 179 76/.75)}
.section.selected{border:2px solid #e2b34c}
.element{border:2px dashed #3f8cff;border-radius:2px}
.element.selected{border-style:solid}
.badge{position:absolute;inset-inline-start:-2px;bottom:100%;padding:0.25em 0.583em;background:#1d63d8;color:#fff;border-radius:0.333em 0.333em 0 0;white-space:nowrap;font-size:.92em}
.badge.in{bottom:auto;top:0;border-radius:0 0 0.333em 0}
.bar{position:absolute;display:none;align-items:center;gap:1px;padding:0.25em;background:#1a1e27;color:#f3f4f7;border:1px solid #e2b34c;border-radius:0.75em;box-shadow:0 0.667em 2.0em rgb(0 0 0/.35);pointer-events:auto;white-space:nowrap}
.bar.on{display:flex}
.bar button{all:unset;box-sizing:border-box;display:grid;place-items:center;min-width:2.333em;height:2.333em;border-radius:0.5em;cursor:pointer;color:inherit}
.bar button:hover{background:#313848}
.bar button:focus-visible,.photo:focus-visible{outline:2px solid #e2b34c;outline-offset:1px}
.bar button[disabled]{opacity:.35;pointer-events:none}
.bar button[data-act=delete]:hover{background:#7a2620}
.bar .name{display:flex;align-items:center;gap:0.5em;padding:0 0.667em;height:2.333em;cursor:grab;max-width:15.833em;overflow:hidden}
.bar .name span{overflow:hidden;text-overflow:ellipsis}
.bar svg{width:1.333em;height:1.333em;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.photo{all:unset;position:absolute;display:none;align-items:center;gap:0.5em;padding:0.667em 1.0em;background:#1a1e27;color:#f3f4f7;border:1px solid #e2b34c;border-radius:0.667em;cursor:pointer;pointer-events:auto;white-space:nowrap;box-shadow:0 0.667em 2.0em rgb(0 0 0/.35)}
.photo.on{display:flex}
.photo:hover{background:#e2b34c;color:#12151c}
.line{position:absolute;display:none;height:4px;background:#3f8cff;border-radius:2px;pointer-events:none;box-shadow:0 0 0 2px rgb(255 255 255/.7)}
.line.on{display:block}
`;
const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const ICONS: Record<SectionAction, string> = {
  'add-above': icon('M12 14V4M7 9h10M4 20h16'),
  'add-below': icon('M12 10v10M7 15h10M4 4h16'),
  up: icon('M12 19V5M6 11l6-6 6 6'),
  down: icon('M12 5v14M6 13l6 6 6-6'),
  duplicate: icon('M9 9h11v11H9zM5 15H4V4h11v1'),
  delete: icon('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13'),
};
const GRIP = icon('M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01');
const CAMERA = `<svg viewBox="0 0 24 24" width="1.35em" height="1.35em" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 100-8 4 4 0 000 8z"/></svg>`;

type Rect = { left: number; top: number; right: number; bottom: number; width: number; height: number };
const holds = (r: Rect, x: number, y: number, slack = 0) =>
  x >= r.left - slack && x <= r.right + slack && y >= r.top - slack && y <= r.bottom + slack;
const area = (r: Rect) => r.width * r.height;

/** The key a page element carries for a section: the photo's for pictures, else its first. */
function keyOf(el: Element, uid: string): string | null {
  const ids = (el.getAttribute('data-dsb-s') ?? '').split(' ').filter((id) => id.startsWith(`${uid}/`));
  return ids.length ? ids[0]!.slice(uid.length + 1) : null;
}
/** The field in an element's src (or its CSS background). */
function photoKey(el: Element): string | null {
  const found = /(?:^|\s)(?:src|style)=(\S+)/.exec(el.getAttribute('data-dsb-attr') ?? '');
  return found ? found[1]!.replace(/~.*$/, '') : null;
}

export class CanvasOverlay {
  private readonly host: HTMLElement;
  private readonly root: ShadowRoot;
  private readonly win: Window & typeof globalThis;
  private hover: Hit | null = null;
  private selected: Selection | null = null;
  private frame = 0;
  private readonly stop = new AbortController();
  private paused = false;

  constructor(
    private readonly doc: Document,
    private readonly text: OverlayText,
    private readonly on: OverlayEvents,
  ) {
    this.win = doc.defaultView as Window & typeof globalThis;
    this.host = doc.createElement('div');
    this.host.setAttribute('data-dsb-overlay', '');
    this.host.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;z-index:2147483646';
    this.root = this.host.attachShadow({ mode: 'open' });
    const acts = (['add-above', 'add-below', 'up', 'down', 'duplicate', 'delete'] as const)
      .map(
        (a) =>
          `<button type="button" data-act="${a}" title="${text.actions[a]}" aria-label="${text.actions[a]}">${ICONS[a]}</button>`,
      )
      .join('');
    this.root.innerHTML = `<style>${CSS}</style><div class="layer"><div class="box section" data-o="hover-section"></div><div class="box section selected" data-o="section"></div><div class="box element" data-o="hover-element" dir="${text.dir}"><span class="badge"></span></div><div class="box element selected" data-o="element"></div><button type="button" class="photo" data-o="photo" dir="${text.dir}">${CAMERA}${text.changePhoto}</button><div class="line" data-o="line"></div><div class="bar" data-o="bar" role="toolbar" dir="${text.dir}"><div class="name" draggable="true" title="${text.drag}" data-o="grip">${GRIP}<span></span></div>${acts}</div></div>`;
    doc.documentElement.append(this.host);
    this.listen();
  }

  destroy(): void {
    this.stop.abort();
    this.host.remove();
  }

  /** The page is shown smaller than it is: the bar and buttons grow by as much, to stay readable. */
  zoom(scale: number): void {
    this.host.style.setProperty('--z', String(1 / (scale || 1)));
    this.draw();
  }

  /** No outlines while someone types on the page. */
  pause(on: boolean): void {
    this.paused = on;
    this.draw();
  }

  select(selection: Selection | null): void {
    this.selected = selection;
    this.draw();
  }

  /** Redraws after the page changed. */
  update(): void {
    if (this.hover?.el && !this.hover.el.isConnected) this.hover = null;
    this.draw();
  }

  section(uid: string): Element | null {
    return this.doc.querySelector(`[data-dsb-section="${uid}"]`);
  }

  element({ uid, key }: Selection): Element | null {
    const section = this.section(uid);
    if (!section || key === undefined) return section;
    const own =
      section.querySelector(`[data-dsb-s~="${uid}/${key}"]`) ??
      (section.matches(`[data-dsb-s~="${uid}/${key}"]`) ? section : null);
    if (own) return own;
    const [list, index] = key.split('.');
    return (
      (list === 'items' ? section.querySelector(`[data-dsb-item="${index}"]`) : null) ??
      section.querySelector(`[data-dsb-s*="${uid}/${key}."]`)
    );
  }

  reveal(selection: Selection): boolean {
    const el = this.element(selection) ?? this.section(selection.uid);
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    // Enough of it below the design's own header, which may stay at the top.
    const seen = Math.min(rect.bottom, this.win.innerHeight) - Math.max(rect.top, 90);
    if (seen < Math.min(rect.height, 120))
      this.win.scrollTo({ top: rect.top + this.win.scrollY - 90, behavior: 'smooth' });
    return true;
  }

  /* ---------- finding what is under the pointer ---------- */

  hit(x: number, y: number, target: EventTarget | null): Hit | null {
    const start = target instanceof this.win.Element ? target : null;
    const stack = this.doc.elementsFromPoint(x, y);
    const section =
      start?.closest('[data-dsb-section]') ?? stack.map((el) => el.closest('[data-dsb-section]')).find(Boolean) ?? null;
    if (!section) return null;
    const uid = section.getAttribute('data-dsb-section')!;

    // 1. Words under the pointer, also where a link or a cover lies on top of them. Where texts lie over each other
    // (stacked cards), the topmost; the page's own order of what is on top says which that is.
    let best: { mark: Comment; depth: number; size: number } | null = null;
    const walker = this.doc.createTreeWalker(section, 128);
    while (walker.nextNode()) {
      const mark = walker.currentNode as Comment;
      if (!mark.data.startsWith('dsb:')) continue;
      const parent = mark.parentElement!;
      if (!holds(parent.getBoundingClientRect(), x, y, 6)) continue;
      const range = this.doc.createRange();
      range.setStartAfter(mark);
      let end: Node | null = mark.nextSibling;
      while (end && !(end.nodeType === 8 && (end as Comment).data === '/dsb')) end = end.nextSibling;
      if (!end) continue;
      range.setEndBefore(end);
      if (![...range.getClientRects()].some((r) => holds(r, x, y, 4))) continue;
      if (!this.visible(parent)) continue;
      const at = stack.indexOf(parent);
      const depth = at === -1 ? stack.length : at;
      const size = area(range.getBoundingClientRect());
      if (!best || depth < best.depth || (depth === best.depth && size < best.size)) best = { mark, depth, size };
    }
    if (best) {
      const field = best.mark.data.slice(4);
      const key = field.replace(/~.*$/, '');
      const el = best.mark.parentElement!;
      const kind = field.endsWith('~label') || el.closest('button') ? 'button' : 'text';
      const link = kind === 'button' ? el.closest(`[data-dsb-s~="${uid}/${key}"]`) : null;
      return { uid, key, kind, el: outermost(link ?? el, uid, key), mark: best.mark };
    }

    // 2. The topmost element that shows a field: a button, a photo.
    const whole = area(section.getBoundingClientRect());
    let backdrop: string | undefined;
    const pictures = [...section.querySelectorAll('[data-dsb-attr*="src="],[data-dsb-attr*="style="]')];
    const inStack = new Set(stack);
    const found = [...stack, ...pictures.filter((el) => !inStack.has(el))];
    for (const el of found) {
      if (!section.contains(el)) continue;
      const rect = el.getBoundingClientRect();
      if (!holds(rect, x, y)) continue;
      const photo = photoKey(el);
      if (photo) {
        if (!this.visible(el)) continue;
        if (area(rect) > whole * 0.7) backdrop ??= photo;
        else return { uid, key: photo, kind: 'image', el };
        continue;
      }
      if (!el.matches('a,button')) continue;
      const key = keyOf(el, uid);
      if (key) return { uid, key, kind: 'button', el };
    }

    // 3. An element of a column that shows nothing marked (empty space, a line).
    const item = stack.map((el) => el.closest('[data-dsb-item]')).find((el) => el && section.contains(el));
    if (item) return { uid, key: `items.${item.getAttribute('data-dsb-item')}`, kind: 'item', el: item };
    return { uid, ...(backdrop ? { backdrop } : {}) };
  }

  /** Not for texts in closed questions, other tabs or slides, which keep a place on the page without being seen. */
  private visible(el: Element): boolean {
    return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  }

  /** Where a dragged widget or section would land. */
  private place(x: number, y: number, payload: Payload): { place: DropPlace; line: Rect } | null {
    const { scrollX, scrollY } = this.win;
    if ('element' in payload && payload.element) {
      const column = this.doc
        .elementsFromPoint(x, y)
        .map((el) => el.closest('[data-dsb-col]'))
        .find(Boolean);
      if (column) {
        const uid = column.closest('[data-dsb-section]')!.getAttribute('data-dsb-section')!;
        const items = [...column.querySelectorAll('[data-dsb-item]')];
        const next = items.find((el) => {
          const r = el.getBoundingClientRect();
          return y < r.top + r.height / 2;
        });
        const box = column.getBoundingClientRect();
        const last = items[items.length - 1]?.getBoundingClientRect();
        const at = next ? next.getBoundingClientRect().top - 6 : last ? last.bottom + 4 : box.top + 4;
        return {
          place: {
            kind: 'column',
            uid,
            column: Number(column.getAttribute('data-dsb-col')),
            before: next ? Number(next.getAttribute('data-dsb-item')) : null,
          },
          line: rectAt(box.left + scrollX, at + scrollY, box.width),
        };
      }
    }
    const order = this.on.order();
    const shown = order
      .map((uid, index) => ({ index, rect: this.section(uid)?.getBoundingClientRect() }))
      .filter((s): s is { index: number; rect: DOMRect } => Boolean(s.rect));
    const width = this.doc.documentElement.clientWidth;
    if (!shown.length) {
      const main = this.doc.getElementById('main')?.getBoundingClientRect();
      return { place: { kind: 'section', index: order.length }, line: rectAt(0, (main?.top ?? 0) + scrollY, width) };
    }
    const next = shown.find(({ rect }) => y < rect.top + rect.height / 2);
    const last = shown[shown.length - 1]!;
    return {
      place: { kind: 'section', index: next ? next.index : last.index + 1 },
      line: rectAt(0, (next ? next.rect.top : last.rect.bottom) + scrollY - 2, width),
    };
  }

  /* ---------- events ---------- */

  private listen(): void {
    const { doc, win } = this;
    const { signal } = this.stop;
    const own = (e: Event) => e.composedPath().includes(this.host);
    const capture = { capture: true, signal };

    win.addEventListener(
      'pointermove',
      (e) => {
        if (own(e) || this.paused) return;
        this.hover = this.hit(e.clientX, e.clientY, e.target);
        this.draw();
      },
      { signal, passive: true },
    );
    doc.documentElement.addEventListener(
      'pointerleave',
      () => {
        this.hover = null;
        this.draw();
      },
      { signal },
    );
    win.addEventListener(
      'click',
      (e) => {
        if (own(e) || (e.target as Element).closest?.('[data-dsb-inline]')) return;
        const target = e.target as Element;
        // Links and forms do nothing here; sliders, tabs and questions still work.
        if (target.closest?.('a[href], button[type=submit], button:not([type]), input[type=submit]')) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
        const hit = this.hit(e.clientX, e.clientY, target);
        if (hit) this.on.onSelect(hit);
        else if (target.closest?.('footer')) this.on.onFrame('footer');
        else if (target.closest?.('header, nav')) this.on.onFrame('header');
      },
      capture,
    );
    win.addEventListener(
      'dblclick',
      (e) => {
        if (own(e) || (e.target as Element).closest?.('[data-dsb-inline]')) return;
        const hit = this.hit(e.clientX, e.clientY, e.target);
        if (!hit?.mark) return;
        e.preventDefault();
        this.on.onInline(hit);
      },
      capture,
    );
    win.addEventListener('submit', (e) => e.preventDefault(), capture);
    win.addEventListener('keydown', (e) => this.on.onKey(e), { signal });

    win.addEventListener(
      'dragover',
      (e) => {
        const payload = this.on.payload();
        if (!payload) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'section' in payload ? 'move' : 'copy';
        if (e.clientY < 70) win.scrollBy(0, -18);
        else if (e.clientY > win.innerHeight - 70) win.scrollBy(0, 18);
        this.showLine(this.place(e.clientX, e.clientY, payload)?.line ?? null);
      },
      { signal },
    );
    win.addEventListener(
      'dragleave',
      (e) => {
        if (!e.relatedTarget) this.showLine(null);
      },
      { signal },
    );
    win.addEventListener(
      'drop',
      (e) => {
        const payload = this.on.payload();
        this.showLine(null);
        if (!payload) return;
        e.preventDefault();
        const found = this.place(e.clientX, e.clientY, payload);
        this.on.onDrag(null);
        if (found) this.on.onDrop(payload, found.place);
      },
      { signal },
    );

    win.addEventListener('scroll', () => this.draw(), { signal, passive: true, capture: true });
    win.addEventListener('resize', () => this.draw(), { signal });
    const sizes = new win.ResizeObserver(() => this.draw());
    sizes.observe(doc.body);
    signal.addEventListener('abort', () => sizes.disconnect());

    this.part('bar').addEventListener('click', (e) => {
      const act = (e.target as Element).closest('[data-act]')?.getAttribute('data-act') as SectionAction | null;
      const uid = this.part('bar').dataset.uid;
      if (act && uid) this.on.onAction(act, uid);
      else if (uid) this.on.onSelect({ uid });
    });
    this.part('grip').addEventListener('dragstart', (e) => {
      const uid = this.part('bar').dataset.uid;
      if (!uid || !e.dataTransfer) return;
      e.dataTransfer.setData('text/plain', '');
      e.dataTransfer.effectAllowed = 'move';
      this.on.onDrag({ section: uid });
    });
    this.part('grip').addEventListener('dragend', () => {
      this.showLine(null);
      this.on.onDrag(null);
    });
    this.part('photo').addEventListener('click', () => {
      const { uid, key } = this.part('photo').dataset;
      if (uid && key) this.on.onPhoto({ uid, key, kind: 'image' });
    });
  }

  /* ---------- drawing ---------- */

  private part(name: string): HTMLElement {
    return this.root.querySelector(`[data-o="${name}"]`)!;
  }

  showLine(line: Rect | null): void {
    const el = this.part('line');
    el.classList.toggle('on', line !== null);
    if (line) Object.assign(el.style, { left: `${line.left}px`, top: `${line.top}px`, width: `${line.width}px` });
  }

  private draw(): void {
    if (this.frame) return;
    this.frame = this.win.requestAnimationFrame(() => {
      this.frame = 0;
      this.paint();
    });
  }

  private frameBox(name: string, el: Element | null): DOMRect | null {
    const box = this.part(name);
    const rect = el?.getBoundingClientRect() ?? null;
    box.classList.toggle('on', rect !== null);
    if (rect)
      Object.assign(box.style, {
        left: `${rect.left + this.win.scrollX}px`,
        top: `${rect.top + this.win.scrollY}px`,
        width: `${rect.width}px`,
        height: `${Math.max(rect.height, 4)}px`,
      });
    return rect;
  }

  private paint(): void {
    const { hover, selected, win } = this;
    const idle = !this.paused;
    const hoverSection = idle && hover ? this.section(hover.uid) : null;
    const chosen = selected ? this.section(selected.uid) : null;
    this.frameBox('section', idle ? chosen : null);
    this.frameBox('hover-section', hoverSection !== chosen ? hoverSection : null);
    const chosenElement = idle && selected?.key !== undefined ? this.element(selected) : null;
    this.frameBox('element', chosenElement !== chosen ? chosenElement : null);

    const over = idle && hover?.el ? hover.el : null;
    const rect = this.frameBox('hover-element', over !== chosenElement ? over : null);
    if (rect && hover) {
      const badge = this.part('hover-element').firstElementChild!;
      const { editText, changePhoto, editButton, editItem } = this.text;
      badge.textContent = { text: editText, image: changePhoto, button: editButton, item: editItem }[
        hover.kind ?? 'item'
      ];
      badge.classList.toggle('in', rect.top < 24);
    }

    /* the section's bar */
    const bar = this.part('bar');
    const uid = idle ? (hover?.uid ?? selected?.uid) : undefined;
    const barSection = uid ? this.section(uid) : null;
    bar.classList.toggle('on', barSection !== null);
    const page = this.doc.documentElement.clientWidth;
    if (barSection && uid) {
      if (bar.dataset.uid !== uid) bar.dataset.uid = uid;
      bar.querySelector('.name span')!.textContent = this.text.sectionName(uid);
      const order = this.on.order();
      const at = order.indexOf(uid);
      (bar.querySelector('[data-act=up]') as HTMLButtonElement).disabled = at <= 0;
      (bar.querySelector('[data-act=down]') as HTMLButtonElement).disabled = at === order.length - 1;
      const box = barSection.getBoundingClientRect();
      // On the section's top edge, clear of its texts; at the top of the screen while the section goes on below.
      const height = bar.offsetHeight;
      const top = Math.min(Math.max(box.top - height + 2, 6), Math.max(box.bottom - height - 6, 6));
      const width = bar.offsetWidth;
      const left = Math.min(Math.max(box.left + box.width / 2 - width / 2, 4), Math.max(page - width - 4, 4));
      Object.assign(bar.style, { left: `${left + win.scrollX}px`, top: `${top + win.scrollY}px` });
    }

    /* change photo */
    const photo = this.part('photo');
    const picture =
      idle && hover?.kind === 'image'
        ? { uid: hover.uid, key: hover.key!, el: hover.el!, corner: false }
        : idle && hover?.backdrop && !hover.key
          ? { uid: hover.uid, key: hover.backdrop, el: this.section(hover.uid)!, corner: true }
          : null;
    photo.classList.toggle('on', picture !== null);
    if (picture) {
      photo.dataset.uid = picture.uid;
      photo.dataset.key = picture.key;
      const box = picture.el.getBoundingClientRect();
      const bottom = Math.min(box.bottom, win.innerHeight);
      const [w, h] = [photo.offsetWidth, photo.offsetHeight];
      const left = picture.corner ? box.right - w - 16 : box.left + box.width / 2 - w / 2;
      const top = picture.corner ? bottom - h - 16 : (Math.max(box.top, 0) + bottom) / 2 - h / 2;
      Object.assign(photo.style, {
        left: `${Math.min(Math.max(left, 4), page - w - 4) + win.scrollX}px`,
        top: `${top + win.scrollY}px`,
      });
    }
  }
}

const rectAt = (left: number, top: number, width: number): Rect => ({
  left,
  top,
  width,
  height: 4,
  right: left + width,
  bottom: top + 4,
});

/** The outermost element that stands for a field (a label inside its button is the button). */
function outermost(el: Element, uid: string, key: string): Element {
  let found = el;
  for (let node = el.parentElement; node && !node.hasAttribute('data-dsb-section'); node = node.parentElement)
    if (node.matches(`[data-dsb-s~="${uid}/${key}"]`)) found = node;
  return found;
}
