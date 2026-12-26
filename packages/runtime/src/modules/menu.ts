import { all } from '../core';

/**
 * Disclosure menus such as the language picker:
 * <div data-menu><button data-menu-trigger aria-expanded="false" aria-controls="x">…</button><ul id="x" hidden>…</ul></div>.
 * Opens on click (ArrowDown opens and focuses the first item). It closes on a second click, Escape (focus goes
 * back to the button), a click outside, focus moving away, or choosing an item.
 */
export function initMenus(root: ParentNode = document, win: Window = window): void {
  const doc = win.document;
  for (const menu of all('[data-menu]', root)) {
    if (menu.dataset.menuReady) continue;
    const trigger = menu.querySelector<HTMLButtonElement>('[data-menu-trigger]');
    const panel = trigger ? doc.getElementById(trigger.getAttribute('aria-controls') ?? '') : null;
    if (!trigger || !panel) continue;
    menu.dataset.menuReady = '1';
    const items = () => all<HTMLElement>('a[href], button:not([disabled])', panel);
    const isOpen = () => trigger.getAttribute('aria-expanded') === 'true';
    const setOpen = (open: boolean, focus: 'first' | 'trigger' | null = null) => {
      trigger.setAttribute('aria-expanded', String(open));
      panel.hidden = !open;
      menu.classList.toggle('is-open', open);
      if (open && focus === 'first') items()[0]?.focus();
      if (!open && focus === 'trigger') trigger.focus();
    };
    trigger.addEventListener('click', () => setOpen(!isOpen()));
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setOpen(true, 'first');
      }
    });
    panel.addEventListener('keydown', (event) => {
      const list = items();
      const index = list.indexOf(doc.activeElement as HTMLElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        list[(index + step + list.length) % list.length]?.focus();
      }
    });
    panel.addEventListener('click', (event) => {
      if ((event.target as Element).closest('a, button')) setOpen(false);
    });
    menu.addEventListener('focusout', (event) => {
      const next = event.relatedTarget as Node | null;
      if (isOpen() && next && !menu.contains(next)) setOpen(false);
    });
    doc.addEventListener('click', (event) => {
      if (isOpen() && !menu.contains(event.target as Node)) setOpen(false);
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) setOpen(false, 'trigger');
    });
  }
}
