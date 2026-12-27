import { all } from '../core';

/**
 * Language switch. Both languages are prerendered, so the switch is a link to the sibling page
 * (<a data-lang-switch hreflang="ar" href="/ar/...">). The cross-fade comes from CSS cross-document
 * view transitions; this module remembers the choice and keeps the visitor at the same place on the page.
 */
const SCROLL_KEY = 'dsb:lang-scroll';
export const LANG_KEY = 'dsb:lang';

interface SavedScroll {
  target: string;
  ratio: number;
}

function scrollRatio(win: Window): number {
  const max = win.document.documentElement.scrollHeight - win.innerHeight;
  return max > 0 ? win.scrollY / max : 0;
}

export function initLanguage(win: Window = window): void {
  const doc = win.document;
  for (const link of all<HTMLAnchorElement>('a[data-lang-switch]', doc)) {
    link.addEventListener('click', () => {
      // Keep the filters (/en/properties/?purpose=rent → /ar/properties/?purpose=rent). The place on the page
      // comes back from the scroll position below, so an anchor followed earlier is not carried over.
      const target = new URL(link.href, win.location.href);
      if (!target.search && win.location.search) {
        target.search = win.location.search;
        link.href = target.href;
      }
      try {
        // A cookie too, for servers that pick the language (NEXT_LOCALE is the name Next.js reads).
        win.document.cookie = `NEXT_LOCALE=${link.hreflang}; path=/; max-age=31536000; SameSite=Lax`;
        win.localStorage.setItem(LANG_KEY, link.hreflang);
        const saved: SavedScroll = { target: new URL(link.href, win.location.href).pathname, ratio: scrollRatio(win) };
        win.sessionStorage.setItem(SCROLL_KEY, JSON.stringify(saved));
      } catch {
        // Storage can be blocked (private mode); switching still works.
      }
    });
  }
  restoreScroll(win);
}

function restoreScroll(win: Window): void {
  let saved: SavedScroll | null = null;
  try {
    saved = JSON.parse(win.sessionStorage.getItem(SCROLL_KEY) ?? 'null') as SavedScroll | null;
    win.sessionStorage.removeItem(SCROLL_KEY);
  } catch {
    return;
  }
  if (!saved || saved.target !== win.location.pathname || win.location.hash) return;
  const ratio = saved.ratio;
  // After layout (fonts and images can change the height), jump without smooth scrolling.
  win.requestAnimationFrame(() => {
    const max = win.document.documentElement.scrollHeight - win.innerHeight;
    win.scrollTo({ top: Math.round(max * ratio), behavior: 'instant' as ScrollBehavior });
  });
}
