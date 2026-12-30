'use client';
/** One friendly line for the first visit: how editing works. */
import { useEffect, useState } from 'react';
import type { BT } from '../../../lib/builder-i18n';
import { Icon } from './icons';

const KEY = 'dsb:builder-hint';

export function FirstHint({ t }: { t: BT }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setOpen(localStorage.getItem(KEY) !== 'done');
    } catch {
      setOpen(true);
    }
  }, []);
  if (!open) return null;
  return (
    <div
      role="note"
      data-first-hint
      className="absolute inset-x-3 bottom-4 z-10 mx-auto flex max-w-xl items-center gap-3 rounded-xl border border-gold bg-panel px-4 py-3 text-sm shadow-2xl"
    >
      <p className="flex-1">{t('hint.text')}</p>
      <button
        type="button"
        className="btn !px-3 !py-1.5 text-sm"
        onClick={() => {
          setOpen(false);
          try {
            localStorage.setItem(KEY, 'done');
          } catch {
            // Shown again next time.
          }
        }}
      >
        <Icon name="check" className="size-4" />
        {t('hint.ok')}
      </button>
    </div>
  );
}
