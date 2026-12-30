'use client';
/** Gives the site another design. The pages as they are now are kept, and come back with the present design. */
import { useEffect, useRef, useState } from 'react';
import type { LocalizedText } from '@dsb/schema';
import type { BT } from '../../../lib/builder-i18n';
import type { Lang } from '../../../lib/i18n';

export interface DesignChoice {
  id: string;
  name: LocalizedText;
  /** The site had this design before; its pages come back. */
  kept: boolean;
}

export function TemplateSwitcher({
  siteId,
  current,
  designs,
  lang,
  t,
  open,
  onClose,
  prepare,
}: {
  siteId: string;
  current: string;
  designs: DesignChoice[];
  lang: Lang;
  t: BT;
  open: boolean;
  onClose: () => void;
  /** Stores pending changes first; the site's revision, or null when that failed. */
  prepare: () => Promise<number | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = dialog.current;
    if (open && !el?.open) {
      setChosen(null);
      setError(false);
      el?.showModal();
    } else if (!open && el?.open) el.close();
  }, [open]);

  async function apply() {
    if (!chosen) return;
    setBusy(true);
    setError(false);
    const revision = await prepare();
    const res =
      revision === null
        ? null
        : await fetch(`/api/sites/${siteId}/template`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ templateId: chosen, revision }),
          }).catch(() => null);
    if (res?.ok) window.location.reload();
    else {
      setBusy(false);
      setError(true);
    }
  }
  const pick = designs.find((d) => d.id === chosen);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={t('design.title')}
      data-design-dialog
      className="m-auto w-[min(60rem,calc(100vw-2rem))] rounded-2xl border border-line bg-panel p-0 text-fg backdrop:bg-black/60"
    >
      <div className="border-b border-line px-5 py-3">
        <h2 className="text-lg font-semibold">{t('design.title')}</h2>
        <p className="text-sm text-muted">{t('design.help')}</p>
      </div>
      <ul className="grid max-h-[60vh] grid-cols-2 gap-3 overflow-y-auto p-5 md:grid-cols-3">
        {designs.map((design) => (
          <li key={design.id}>
            <button
              type="button"
              data-design={design.id}
              disabled={design.id === current || busy}
              aria-pressed={chosen === design.id}
              className="w-full overflow-hidden rounded-xl border-2 border-line text-start transition hover:border-gold/60 disabled:opacity-60 aria-pressed:border-gold"
              onClick={() => setChosen(design.id)}
            >
              <img
                src={`/thumbnails/${design.id}.jpg`}
                alt=""
                loading="lazy"
                className="aspect-[8/5] w-full bg-ink object-cover object-top"
              />
              <span className="flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium">
                {design.name[lang]}
                {design.id === current ? <small className="text-ok">{t('design.current')}</small> : null}
                {design.kept ? <small className="text-gold">{t('design.kept')}</small> : null}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line px-5 py-3">
        <p role={error ? 'alert' : undefined} className={`me-auto text-sm ${error ? 'text-danger' : 'text-muted'}`}>
          {error ? t('design.failed') : pick ? t(pick.kept ? 'design.back' : 'design.fresh') : ''}
        </p>
        <button type="button" className="btn-ghost !py-2 text-sm" disabled={busy} onClick={onClose}>
          {t('cancel')}
        </button>
        <button
          type="button"
          className="btn !py-2 text-sm"
          data-apply-design
          disabled={!chosen || busy}
          onClick={apply}
        >
          {busy ? t('design.busy') : t('design.apply')}
        </button>
      </div>
    </dialog>
  );
}
