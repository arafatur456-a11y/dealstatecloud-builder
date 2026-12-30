'use client';
/**
 * The media library dialog: pick an image (or a PDF brochure), upload new ones (large photos are resized
 * first), delete unused ones.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { BT } from '../../../lib/builder-i18n';
import { mediaUrl, type MediaKind } from './context';
import { PhotoSearch } from './photo-search';

interface MediaItem {
  path: string;
  size: number;
  source: 'site' | 'design';
}

const MAX_SIDE = 2400;
const MAX_BYTES = 3.8 * 1024 * 1024;
const ACCEPT: Record<MediaKind, string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'],
  pdf: ['application/pdf'],
};
const isPdf = (path: string) => /\.pdf$/i.test(path);

/** Photos larger than the site ever shows are scaled down in the browser before upload (also keeps under 4 MB). */
async function prepare(file: File): Promise<Blob> {
  if (file.type === 'application/pdf' || file.type === 'image/gif' || file.type === 'image/avif') return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MAX_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
  let blob = await encode(0.86);
  if (blob && blob.size > MAX_BYTES) blob = await encode(0.7);
  return blob ?? file;
}

export function MediaLibrary({
  siteId,
  t,
  open,
  kind = 'image',
  photoSearch = false,
  onPick,
  onClose,
}: {
  siteId: string;
  t: BT;
  open: boolean;
  kind?: MediaKind;
  /** Offer a search for free photos (needs a key on the server, see lib/unsplash.ts). */
  photoSearch?: boolean;
  onPick: (path: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/sites/${siteId}/media`, { cache: 'no-store' });
    if (res.ok) setItems(((await res.json()) as { items: MediaItem[] }).items);
  }, [siteId]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setError(null);
      void load();
    } else if (!open && el.open) el.close();
  }, [open, load]);

  async function upload(files: FileList | File[]) {
    setError(null);
    let last: string | null = null;
    for (const file of Array.from(files)) {
      if (!ACCEPT[kind].includes(file.type)) {
        setError(kind === 'pdf' ? t('media.error.typePdf') : t('media.error.type'));
        continue;
      }
      setBusy(file.name);
      const body = new FormData();
      const blob = await prepare(file);
      body.append('file', blob, blob === file ? file.name : file.name.replace(/\.[^.]*$/, '') + '.webp');
      const res = await fetch(`/api/sites/${siteId}/media`, { method: 'POST', body }).catch(() => null);
      if (res?.ok) last = ((await res.json()) as { item: MediaItem }).item.path;
      else {
        const code = res ? (((await res.json().catch(() => ({}))) as { error?: string }).error ?? '') : '';
        setError(
          code === 'type'
            ? kind === 'pdf'
              ? t('media.error.typePdf')
              : t('media.error.type')
            : code === 'size'
              ? t('media.error.size')
              : code === 'quota'
                ? t('media.error.quota')
                : t('media.error.generic'),
        );
      }
    }
    setBusy(null);
    await load();
    return last;
  }

  async function remove(item: MediaItem) {
    if (!confirm(t('media.deleteConfirm'))) return;
    const res = await fetch(`/api/sites/${siteId}/media?path=${encodeURIComponent(item.path)}`, { method: 'DELETE' });
    const body = (await res.json().catch(() => ({}))) as { result?: string };
    if (body.result === 'in-use') setError(t('media.inUse'));
    await load();
  }

  const shown = items?.filter((i) => isPdf(i.path) === (kind === 'pdf')) ?? [];
  const own = shown.filter((i) => i.source === 'site');
  const design = shown.filter((i) => i.source === 'design');

  const grid = (list: MediaItem[], deletable: boolean) => (
    <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
      {list.map((item) => (
        <li key={item.path} className="group relative">
          <button
            type="button"
            className="block w-full overflow-hidden rounded-lg border border-line bg-ink text-start transition hover:border-gold focus-visible:border-gold"
            data-media={item.path}
            onClick={() => {
              onPick(item.path);
              onClose();
            }}
          >
            {isPdf(item.path) ? (
              <span className="grid aspect-[4/3] w-full place-items-center text-2xl font-bold text-gold">PDF</span>
            ) : (
              // library thumbnails come from an API route
              <img
                src={mediaUrl(siteId, item.path)}
                alt=""
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            )}
            <span className="block truncate px-2 py-1 text-[11px] text-muted" dir="ltr">
              {item.path.split('/').pop()}
            </span>
          </button>
          {deletable ? (
            <button
              type="button"
              title={t('media.delete')}
              aria-label={t('media.delete')}
              className="absolute top-1 end-1 hidden size-7 place-items-center rounded-full bg-ink/90 text-danger group-hover:grid focus-visible:grid"
              onClick={() => remove(item)}
            >
              ×
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onCancel={onClose}
      aria-label={t('media.title')}
      className="m-auto w-[min(56rem,calc(100vw-2rem))] rounded-2xl border border-line bg-panel p-0 text-fg backdrop:bg-black/60"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={async (e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.files.length) await upload(e.dataTransfer.files);
      }}
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">{kind === 'pdf' ? t('media.titlePdf') : t('media.title')}</h2>
        <button type="button" className="btn-ghost !px-3 !py-1.5 text-sm" onClick={onClose}>
          {t('close')}
        </button>
      </div>
      <div className="grid max-h-[70vh] gap-5 overflow-y-auto p-5">
        <div
          className={`grid gap-2 rounded-xl border-2 border-dashed p-4 text-center transition ${dragging ? 'border-gold bg-gold/10' : 'border-line'}`}
        >
          <label className="btn mx-auto cursor-pointer">
            {t('media.upload')}
            <input
              type="file"
              accept={ACCEPT[kind].join(',')}
              multiple
              className="sr-only"
              data-upload
              onChange={async (e) => {
                const files = e.target.files;
                if (files?.length) await upload(files);
                e.target.value = '';
              }}
            />
          </label>
          <p className="text-xs text-muted">{kind === 'pdf' ? t('media.dropPdf') : t('media.drop')}</p>
          {busy ? (
            <p role="status" className="text-sm text-gold">
              {t('media.uploading', { name: busy })}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          ) : null}
        </div>
        {photoSearch && kind === 'image' ? (
          <PhotoSearch
            siteId={siteId}
            t={t}
            onPick={(path) => {
              onPick(path);
              onClose();
            }}
          />
        ) : null}
        <section className="grid gap-2">
          <h3 className="text-sm font-semibold text-muted">{t('media.yours')}</h3>
          {own.length ? grid(own, true) : <p className="text-sm text-muted">{t('media.none')}</p>}
        </section>
        {design.length ? (
          <section className="grid gap-2">
            <h3 className="text-sm font-semibold text-muted">{t('media.design')}</h3>
            {grid(design, false)}
          </section>
        ) : null}
      </div>
    </dialog>
  );
}
