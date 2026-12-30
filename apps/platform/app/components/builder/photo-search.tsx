'use client';
/** Free photos from Unsplash. Searches go through the platform; a chosen photo is copied into the site's media. */
import { useState } from 'react';
import type { BT } from '../../../lib/builder-i18n';
import type { UnsplashPhoto } from '../../../lib/unsplash';

export function PhotoSearch({ siteId, t, onPick }: { siteId: string; t: BT; onPick: (path: string) => void }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ query: string; page: number; photos: UnsplashPhoto[]; more: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const failed = (status: number | undefined) => setError(t(status === 429 ? 'photos.busy' : 'photos.failed'));

  async function search(words: string, page: number) {
    if (!words.trim()) return;
    setBusy('search');
    setError(null);
    const params = new URLSearchParams({ q: words.trim(), page: String(page) });
    const res = await fetch(`/api/sites/${siteId}/unsplash?${params}`).catch(() => null);
    setBusy(null);
    if (!res?.ok) return failed(res?.status);
    const body = (await res.json()) as { photos: UnsplashPhoto[]; more: boolean };
    setResult((old) => ({
      query: words,
      page,
      more: body.more,
      photos: page > 1 && old ? [...old.photos, ...body.photos] : body.photos,
    }));
  }

  async function use(photo: UnsplashPhoto) {
    setBusy(photo.id);
    setError(null);
    const res = await fetch(`/api/sites/${siteId}/unsplash`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: photo.id }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return failed(res?.status);
    onPick(((await res.json()) as { item: { path: string } }).item.path);
  }

  return (
    <section className="grid gap-3" data-photo-search>
      <h3 className="text-sm font-semibold text-muted">
        {t('photos.title')} <span className="font-normal">· {t('photos.source')}</span>
      </h3>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void search(query, 1);
        }}
      >
        <input
          type="search"
          className="input !py-2 text-sm"
          aria-label={t('photos.search')}
          placeholder={t('photos.search')}
          value={query}
          maxLength={80}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button type="submit" className="btn !py-2 text-sm" disabled={busy !== null}>
          {t('photos.go')}
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {result && !result.photos.length ? <p className="text-sm text-muted">{t('photos.none')}</p> : null}
      {result?.photos.length ? (
        <>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {result.photos.map((photo) => (
              <li key={photo.id}>
                <button
                  type="button"
                  data-photo={photo.id}
                  disabled={busy !== null}
                  className="relative block w-full overflow-hidden rounded-lg border border-line transition hover:border-gold disabled:opacity-60"
                  onClick={() => void use(photo)}
                >
                  <img src={photo.thumb} alt={photo.alt} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  {busy === photo.id ? (
                    <span role="status" className="absolute inset-0 grid place-items-center bg-ink/70 text-xs">
                      {t('photos.adding')}
                    </span>
                  ) : null}
                </button>
                <a
                  href={photo.authorUrl}
                  target="_blank"
                  rel="noopener"
                  className="mt-1 block truncate text-[11px] text-muted hover:text-gold"
                >
                  {t('photos.by', { name: photo.author })}
                </a>
              </li>
            ))}
          </ul>
          {result.more ? (
            <button
              type="button"
              className="btn-ghost justify-self-center !py-1.5 text-sm"
              disabled={busy !== null}
              onClick={() => void search(result.query, result.page + 1)}
            >
              {t('photos.more')}
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
