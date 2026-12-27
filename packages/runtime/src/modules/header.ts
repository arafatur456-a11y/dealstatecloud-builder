import { all } from '../core';

/**
 * Sticky header that turns to glass once the page scrolls, and the mobile menu toggle:
 * <button data-nav-toggle aria-controls="site-nav" aria-expanded="false">.
 */
export function initHeader(win: Window = window): void {
  const doc = win.document;
  const header = doc.querySelector<HTMLElement>('[data-header]');
  if (header) {
    let ticking = false;
    const update = () => {
      header.classList.toggle('is-scrolled', win.scrollY > 24);
      ticking = false;
    };
    win.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          win.requestAnimationFrame(update);
        }
      },
      { passive: true },
    );
    update();
  }

  // Menu items that are a filter of a page (Buy → /properties/?purpose=sale): current when that filter is on.
  const query = new URLSearchParams(win.location.search);
  for (const link of all<HTMLAnchorElement>('a[data-nav-query]', doc)) {
    const [key = '', value = ''] = (link.dataset.navQuery ?? '').split('=');
    const samePage = new URL(link.href, win.location.href).pathname === win.location.pathname;
    if (samePage && key && query.get(key) === value) link.setAttribute('aria-current', 'page');
  }

  for (const toggle of all<HTMLButtonElement>('[data-nav-toggle]', doc)) {
    const menu = doc.getElementById(toggle.getAttribute('aria-controls') ?? '');
    if (!menu) continue;
    const setOpen = (open: boolean) => {
      toggle.setAttribute('aria-expanded', String(open));
      menu.classList.toggle('is-open', open);
      doc.documentElement.classList.toggle('nav-open', open);
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (event) => {
      if ((event.target as Element).closest('a')) setOpen(false);
    });
    doc.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
  }
}
