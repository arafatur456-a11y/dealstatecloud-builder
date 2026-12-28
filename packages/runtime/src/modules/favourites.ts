import { all } from '../core';

/**
 * Saved homes, kept in this browser only (localStorage; no account, nothing sent anywhere).
 * <button data-fav="slug" aria-pressed="false"> toggles a home; [data-fav-count] shows how many are saved.
 * A list [data-fav-list] holding every home as [data-fav-item="slug"] shows only the saved ones, and
 * [data-fav-empty] when there are none.
 */
export const FAV_KEY = 'dsb:favourites';

export function toggled(list: readonly string[], slug: string): string[] {
  return list.includes(slug) ? list.filter((s) => s !== slug) : [...list, slug];
}

export function initFavourites(root: ParentNode = document, win: Window = window): void {
  const doc = win.document;
  const read = (): string[] => {
    try {
      const value = JSON.parse(win.localStorage.getItem(FAV_KEY) ?? '[]') as unknown;
      return Array.isArray(value) ? value.filter((s): s is string => typeof s === 'string').slice(0, 200) : [];
    } catch {
      return [];
    }
  };
  let saved = read();
  const show = () => {
    for (const button of all<HTMLButtonElement>('[data-fav]', doc))
      button.setAttribute('aria-pressed', String(saved.includes(button.dataset.fav ?? '')));
    for (const count of all('[data-fav-count]', doc)) {
      count.textContent = new Intl.NumberFormat(doc.documentElement.lang === 'ar' ? 'ar-SA' : 'en-US').format(
        saved.length,
      );
      count.hidden = saved.length === 0;
    }
    for (const list of all('[data-fav-list]', doc)) {
      let shown = 0;
      for (const item of all('[data-fav-item]', list)) {
        item.hidden = !saved.includes(item.dataset.favItem ?? '');
        if (!item.hidden) shown += 1;
      }
      for (const empty of all('[data-fav-empty]', list.parentElement ?? list)) empty.hidden = shown > 0;
    }
  };
  for (const button of all<HTMLButtonElement>('[data-fav]', root)) {
    if (button.dataset.favReady) continue;
    button.dataset.favReady = '1';
    button.addEventListener('click', (event) => {
      event.preventDefault();
      saved = toggled(read(), button.dataset.fav ?? '');
      try {
        win.localStorage.setItem(FAV_KEY, JSON.stringify(saved));
      } catch {
        // Storage blocked: the heart still answers for this page.
      }
      show();
    });
  }
  win.addEventListener('storage', (event) => {
    if (event.key === FAV_KEY) {
      saved = read();
      show();
    }
  });
  show();
}
