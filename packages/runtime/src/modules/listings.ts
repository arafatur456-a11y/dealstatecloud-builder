import { all, formatNumber, t, type PageContext } from '../core';

/** Values a filter form can hold; empty strings mean "any". */
export interface ListingFilter {
  purpose: string;
  type: string;
  city: string;
  /** Minimum bedrooms */
  beds: number;
  /** Minimum bathrooms */
  baths?: number;
  /** Maximum price in SAR (0 = any) */
  price: number;
  /** Minimum floor area in m² (0 = any) */
  area?: number;
  /** A feature key the listing must have, e.g. "sea_view" (waterfront) */
  feature?: string;
  q: string;
}

export interface ListingItem {
  purpose: string;
  type: string;
  city: string;
  beds: number;
  baths?: number;
  price: number;
  area: number;
  /** Feature keys from data-features. */
  features?: string[];
  order: number;
  text: string;
}

export function matches(item: ListingItem, filter: ListingFilter): boolean {
  if (filter.purpose && item.purpose !== filter.purpose) return false;
  if (filter.type && item.type !== filter.type) return false;
  if (filter.city && item.city !== filter.city) return false;
  if (filter.beds && item.beds < filter.beds) return false;
  if (filter.baths && (item.baths ?? 0) < filter.baths) return false;
  if (filter.price && item.price > filter.price) return false;
  if (filter.area && item.area < filter.area) return false;
  if (filter.feature && !(item.features ?? []).includes(filter.feature)) return false;
  if (filter.q && !item.text.includes(filter.q.trim().toLowerCase())) return false;
  return true;
}

export function compare(sort: string): (a: ListingItem, b: ListingItem) => number {
  switch (sort) {
    case 'price_asc':
      return (a, b) => a.price - b.price || a.order - b.order;
    case 'price_desc':
      return (a, b) => b.price - a.price || a.order - b.order;
    case 'area_desc':
      return (a, b) => b.area - a.area || a.order - b.order;
    default:
      return (a, b) => a.order - b.order;
  }
}

const FILTER_KEYS = ['purpose', 'type', 'city', 'beds', 'baths', 'price', 'area', 'feature', 'q', 'sort'] as const;

/**
 * Listings search: [data-listings] holding a form [data-filters] (selects/inputs named purpose, type, city,
 * beds, baths, price, area, feature, q, sort; a checkbox counts only when ticked), a list [data-results] of [data-item] elements carrying the same values as data
 * attributes, a count [data-results-count] and an empty state [data-empty]. Filters start from the address
 * (?purpose=rent&city=…), so a search form on another page can link here, and are written back to it.
 */
export function initListings(ctx: PageContext, root: ParentNode = document, win: Window = window): void {
  for (const box of all('[data-listings]', root)) {
    const form = box.querySelector<HTMLFormElement>('form[data-filters]');
    const list = box.querySelector<HTMLElement>('[data-results]');
    if (!form || !list) continue;
    const count = box.querySelector<HTMLElement>('[data-results-count]');
    const empty = box.querySelector<HTMLElement>('[data-empty]');
    const entries = all('[data-item]', list).map((el, index) => {
      const d = el.dataset;
      const item: ListingItem = {
        purpose: d.purpose ?? '',
        type: d.type ?? '',
        city: d.city ?? '',
        beds: Number(d.beds ?? 0),
        baths: Number(d.baths ?? 0),
        price: Number(d.price ?? 0),
        area: Number(d.area ?? 0),
        features: (d.features ?? '').split(' ').filter(Boolean),
        order: index,
        text: (el.textContent ?? '').toLowerCase(),
      };
      return { el, item };
    });

    const params = new URLSearchParams(win.location.search);
    for (const key of FILTER_KEYS) {
      const value = params.get(key);
      const field = form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement | null;
      if (!value || !field) continue;
      if (field instanceof HTMLInputElement && field.type === 'checkbox') field.checked = field.value === value;
      else field.value = value;
    }

    const read = () => {
      const data = new FormData(form);
      const text = (name: string) => String(data.get(name) ?? '');
      return {
        filter: {
          purpose: text('purpose'),
          type: text('type'),
          city: text('city'),
          beds: Number(text('beds')) || 0,
          baths: Number(text('baths')) || 0,
          price: Number(text('price')) || 0,
          area: Number(text('area')) || 0,
          feature: text('feature'),
          q: text('q'),
        } satisfies ListingFilter,
        sort: text('sort'),
      };
    };

    const update = (writeUrl: boolean) => {
      const { filter, sort } = read();
      let shown = 0;
      for (const { el, item } of entries) {
        const ok = matches(item, filter);
        el.hidden = !ok;
        if (ok) shown += 1;
      }
      for (const { el } of [...entries].sort((a, b) => compare(sort)(a.item, b.item))) list.append(el);
      if (count)
        count.textContent = t(ctx, shown === 1 ? 'listings.one' : 'listings.count', {
          count: formatNumber(shown, ctx),
        });
      if (empty) empty.hidden = shown > 0;
      box.dataset.results = String(shown);
      if (writeUrl) {
        const next = new URLSearchParams();
        for (const key of FILTER_KEYS) {
          const field = form.elements.namedItem(key) as HTMLInputElement | null;
          if (field?.value && !(field.type === 'checkbox' && !field.checked)) next.set(key, field.value);
        }
        const query = next.toString();
        win.history.replaceState(null, '', `${win.location.pathname}${query ? `?${query}` : ''}${win.location.hash}`);
      }
    };

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      update(true);
    });
    form.addEventListener('change', () => update(true));
    form.addEventListener('input', (event) => {
      if ((event.target as HTMLElement).matches('input[type="search"]')) update(true);
    });
    form.addEventListener('reset', () => setTimeout(() => update(true)));
    update(false);
  }
}

/**
 * Click-to-load map: [data-map] with data-src (an embeddable map address) and a button [data-map-load].
 * Nothing is fetched from the map provider until the visitor asks for it.
 */
export function initMaps(root: ParentNode = document): void {
  for (const box of all('[data-map]', root)) {
    const button = box.querySelector<HTMLButtonElement>('[data-map-load]');
    const src = box.dataset.src;
    if (!button || !src) continue;
    button.addEventListener('click', () => {
      const frame = document.createElement('iframe');
      frame.src = src;
      frame.title = box.dataset.title ?? '';
      frame.loading = 'lazy';
      frame.referrerPolicy = 'no-referrer';
      // The frame goes on the box itself: the load button's wrapper is hidden once the map is loaded.
      box.classList.add('is-loaded');
      box.append(frame);
      button.remove();
      frame.focus();
    });
  }
}
