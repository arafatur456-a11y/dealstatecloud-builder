/**
 * Updates the page in the canvas to a newly drawn version without reloading it: only sections that changed are
 * touched, and a section in which only words changed keeps its elements. The page's scripts have altered the live
 * page (sliders, menus), so versions are compared with each other as they were drawn, never with the live page.
 */

export interface Drawn {
  doc: Document;
  /** Section id → its HTML. */
  sections: Map<string, string>;
}

type Range_ = { start: Comment; end: Comment };

const parser = () => new DOMParser();

function comments(root: Node): Comment[] {
  const doc = root.ownerDocument ?? (root as Document);
  const walker = doc.createTreeWalker(root, 128 /* SHOW_COMMENT */);
  const out: Comment[] = [];
  while (walker.nextNode()) out.push(walker.currentNode as Comment);
  return out;
}

/** The places of the sections in a page, by id. */
export function sectionRanges(doc: Document): Map<string, Range_> {
  const main = doc.getElementById('main');
  const open = new Map<string, Comment>();
  const out = new Map<string, Range_>();
  if (!main) return out;
  for (const node of main.childNodes) {
    if (node.nodeType !== 8) continue;
    const [, kind, uid] = /^dsb-(start|end):(.+)$/.exec((node as Comment).data) ?? [];
    if (!uid) continue;
    if (kind === 'start') open.set(uid, node as Comment);
    else if (open.has(uid)) out.set(uid, { start: open.get(uid)!, end: node as Comment });
  }
  return out;
}

export function between({ start, end }: Range_): ChildNode[] {
  const out: ChildNode[] = [];
  for (let node = start.nextSibling; node && node !== end; node = node.nextSibling) out.push(node);
  return out;
}

const serialize = (nodes: ChildNode[]) =>
  nodes.map((n) => (n.nodeType === 1 ? (n as Element).outerHTML : (n.nodeValue ?? ''))).join('');

export function readPage(html: string): Drawn {
  const doc = parser().parseFromString(html, 'text/html');
  const sections = new Map<string, string>();
  for (const [uid, range] of sectionRanges(doc)) sections.set(uid, serialize(between(range)));
  return { doc, sections };
}

/** The words that differ between two versions of a section, or null when more than words changed. */
function changedWords(before: ChildNode[], after: ChildNode[]): Map<number, string> | null {
  const out = new Map<number, string>();
  let count = 0;
  const same = (a: Node, b: Node, marked: number | null): boolean => {
    if (a.nodeType !== b.nodeType) return false;
    if (a.nodeType === 3) {
      if (a.nodeValue === b.nodeValue) return true;
      if (marked === null) return false;
      out.set(marked, b.nodeValue ?? '');
      return true;
    }
    if (a.nodeType === 8) return a.nodeValue === b.nodeValue;
    const [x, y] = [a as Element, b as Element];
    if (x.tagName !== y.tagName || x.attributes.length !== y.attributes.length) return false;
    for (const { name, value } of x.attributes) if (y.getAttribute(name) !== value) return false;
    return lists([...x.childNodes], [...y.childNodes]);
  };
  const lists = (a: ChildNode[], b: ChildNode[]): boolean => {
    if (a.length !== b.length) return false;
    return a.every((node, i) => {
      const previous = a[i - 1];
      const isMarked = previous?.nodeType === 8 && previous.nodeValue?.startsWith('dsb:');
      const ok = same(node, b[i]!, isMarked ? count - 1 : null);
      if (node.nodeType === 8 && node.nodeValue?.startsWith('dsb:')) count += 1;
      return ok;
    });
  };
  // Marks are counted in document order, so a mark's number is known when its text comes.
  return lists(before, after) ? out : null;
}

/** Marks (comments that name a field) inside nodes, in document order. */
export function marksIn(nodes: Node[]): Comment[] {
  return nodes
    .flatMap((node) => (node.nodeType === 8 ? [node as Comment] : node.nodeType === 1 ? comments(node) : []))
    .filter((c) => c.data.startsWith('dsb:'));
}

function patchWords(live: ChildNode[], before: ChildNode[], words: Map<number, string>): boolean {
  const marks = marksIn(live);
  const drawn = marksIn(before);
  // The page's scripts may have copied parts of the section (endless sliders).
  if (marks.length !== drawn.length || marks.some((m, i) => m.data !== drawn[i]!.data)) return false;
  const texts = [...words].map(([at, value]) => ({ node: marks[at]!.nextSibling, value }));
  if (texts.some(({ node }) => node?.nodeType !== 3)) return false;
  for (const { node, value } of texts) if (node!.nodeValue !== value) node!.nodeValue = value;
  return true;
}

/** Copies nodes into the live page: scripts run, and pictures already shown are kept so they do not blink. */
function adopt(doc: Document, nodes: ChildNode[], old: ChildNode[]): ChildNode[] {
  const pictures = old.flatMap((n) => (n.nodeType === 1 ? [...(n as Element).querySelectorAll('img')] : []));
  return nodes.map((node) => {
    const copy = doc.importNode(node, true) as ChildNode;
    if (copy.nodeType !== 1) return copy;
    const root = copy as Element;
    for (const img of root.querySelectorAll('img')) {
      const at = pictures.findIndex((p) => p.complete && p.getAttribute('src') === img.getAttribute('src'));
      if (at === -1) {
        // Drawn at once instead of when scrolled to: the person is looking at it.
        img.removeAttribute('loading');
        continue;
      }
      const [shown] = pictures.splice(at, 1);
      for (const { name } of [...shown!.attributes]) if (!img.hasAttribute(name)) shown!.removeAttribute(name);
      for (const { name, value } of [...img.attributes])
        if (name !== 'loading' && shown!.getAttribute(name) !== value) shown!.setAttribute(name, value);
      img.replaceWith(shown!);
    }
    for (const script of root.querySelectorAll('script')) {
      const fresh = doc.createElement('script');
      for (const { name, value } of [...script.attributes]) fresh.setAttribute(name, value);
      fresh.textContent = script.textContent;
      script.replaceWith(fresh);
    }
    return copy;
  });
}

const refresh = (doc: Document, nodes: ChildNode[]) => {
  const { dsb } = doc.defaultView as unknown as { dsb?: { refresh: (root: ParentNode) => void } };
  for (const node of nodes) {
    if (node.nodeType !== 1) continue;
    const el = node as HTMLElement;
    // The scripts look inside what they are given; a section can itself be what they look for.
    const box = doc.createElement('div');
    if (el.matches('[data-reveal]')) el.classList.add('is-visible');
    box.style.display = 'contents';
    el.replaceWith(box);
    box.append(el);
    dsb?.refresh(box);
    box.replaceWith(el);
  }
};

/** Everything on the page outside the sections: header, footer, floating buttons. */
const frameOf = (doc: Document) =>
  [...doc.body.children].filter((el) => el.id !== 'main' && !el.matches('script, .skip-link'));

/** Numbers the parts around the sections, so they are found again once the page's scripts have added others. */
export function numberFrame(live: Document, drawn: Drawn): void {
  const own = [...live.body.children];
  let at = 0;
  frameOf(drawn.doc).forEach((part, index) => {
    const found = own.findIndex((el, i) => i >= at && el.tagName === part.tagName && !el.matches('script, #main'));
    const key = part.getAttribute('class')?.split(' ')[0];
    const better = own.findIndex(
      (el, i) => i >= at && el.tagName === part.tagName && key && el.classList.contains(key),
    );
    const hit = better !== -1 ? better : found;
    if (hit === -1) return;
    own[hit]!.setAttribute('data-dsb-part', String(index));
    at = hit + 1;
  });
}

/**
 * Brings the live page from one drawn version to the next. `busy` is a section being typed in: it stays as it is,
 * and keeps its old version in the result so that a later call still sees the difference.
 */
export function patchPage(live: Document, before: Drawn, after: Drawn, busy: string | null): boolean {
  const main = live.getElementById('main');
  const places = sectionRanges(live);
  if (!main || [...before.sections.keys()].some((uid) => !places.has(uid))) return false;

  /* head */
  const styleOf_ = (doc: Document) =>
    doc.head.querySelector('style:not([data-dsb-css]):not([data-dsb-look]):not([data-dsb-sheet])');
  const [oldStyle, newStyle] = [styleOf_(live), styleOf_(after.doc)];
  if (oldStyle && newStyle && oldStyle.textContent !== newStyle.textContent)
    oldStyle.textContent = newStyle.textContent;
  if (live.title !== after.doc.title) live.title = after.doc.title;
  const digits = after.doc.documentElement.dataset.digits;
  if (digits) live.documentElement.dataset.digits = digits;

  /* header, footer */
  const [oldFrame, newFrame] = [frameOf(before.doc), frameOf(after.doc)];
  if (oldFrame.length !== newFrame.length) return false;
  newFrame.forEach((part, index) => {
    if (part.outerHTML === oldFrame[index]!.outerHTML) return;
    const shown = live.querySelector(`[data-dsb-part="${index}"]`);
    if (!shown) return;
    const [fresh] = adopt(live, [part], [shown]) as [Element];
    // States the scripts set (a header that turned solid on scroll) stay.
    for (const name of shown.classList) if (!oldFrame[index]!.classList.contains(name)) fresh.classList.add(name);
    fresh.setAttribute('data-dsb-part', String(index));
    shown.replaceWith(fresh);
    refresh(live, [fresh]);
  });

  /* sections */
  const next = sectionRanges(after.doc);
  const old = sectionRanges(before.doc);
  for (const [uid, range] of places)
    if (!next.has(uid)) {
      between(range).forEach((n) => n.remove());
      range.start.remove();
      range.end.remove();
      places.delete(uid);
    }
  let cursor: ChildNode | null = null;
  const fresh: ChildNode[] = [];
  for (const [uid, range] of next) {
    let place = places.get(uid);
    if (!place) {
      place = { start: live.createComment(`dsb-start:${uid}`), end: live.createComment(`dsb-end:${uid}`) };
      const nodes = adopt(live, between(range), []);
      insertAfter(main, cursor, [place.start, ...nodes, place.end]);
      fresh.push(...nodes);
    } else {
      const inPlace = nextPlace(main, cursor);
      if (inPlace !== place.start) insertAfter(main, cursor, [place.start, ...between(place), place.end]);
      const drawn = before.sections.get(uid)!;
      if (uid === busy) after.sections.set(uid, drawn);
      else if (drawn !== after.sections.get(uid)) {
        const shown = between(place);
        const [a, b] = [between(old.get(uid)!), between(range)];
        const words = changedWords(a, b);
        if (!words || !patchWords(shown, a, words)) {
          const nodes = adopt(live, b, shown);
          shown.forEach((n) => n.remove());
          place.end.before(...nodes);
          fresh.push(...nodes);
        }
      }
    }
    cursor = place.end;
  }
  // The busy section's old version is needed as a whole next time.
  if (busy && old.has(busy) && next.has(busy)) {
    const range = next.get(busy)!;
    between(range).forEach((n) => n.remove());
    range.end.before(...between(old.get(busy)!).map((n) => after.doc.importNode(n, true)));
  }
  refresh(live, fresh);
  return true;
}

/** The first section mark after `cursor`. */
function nextPlace(main: Element, cursor: ChildNode | null): ChildNode | null {
  let node = cursor ? cursor.nextSibling : main.firstChild;
  while (node && !(node.nodeType === 8 && (node as Comment).data.startsWith('dsb-start:'))) node = node.nextSibling;
  return node;
}

function insertAfter(main: Element, cursor: ChildNode | null, nodes: ChildNode[]): void {
  if (cursor) cursor.after(...nodes);
  else main.prepend(...nodes);
}

/** Shows a text at once while it is typed in the panel; the drawn version follows. */
export function showText(live: Document, uid: string, mark: string, value: string): void {
  const range = sectionRanges(live).get(uid);
  if (!range || !value) return;
  for (const comment of marksIn(between(range)))
    if (
      comment.data === `dsb:${mark}` &&
      comment.nextSibling?.nodeType === 3 &&
      !comment.parentElement?.closest('[data-dsb-inline]')
    )
      comment.nextSibling.nodeValue = value;
}
