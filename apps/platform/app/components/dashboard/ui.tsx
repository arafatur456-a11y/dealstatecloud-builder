'use client';
/** Small parts the dashboard's pages are made of. */
import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { LocalizedText } from '@dsb/schema';
import { useDash } from './context';

export const control =
  'h-10 w-full rounded-lg border border-line bg-raised px-3 text-sm text-fg outline-none transition placeholder:text-muted/70 focus:border-gold focus:ring-2 focus:ring-gold/30 aria-invalid:border-danger';
export const quiet =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-line px-3 py-1.5 text-sm font-medium text-fg transition hover:border-gold hover:text-gold-strong focus-visible:outline-2 focus-visible:outline-gold disabled:opacity-50';
export const strong =
  'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-ink transition hover:bg-gold-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-60';
export const danger =
  'text-sm text-danger hover:underline focus-visible:outline-2 focus-visible:outline-danger disabled:opacity-50';

export function Head({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {text ? <p className="mt-1 max-w-2xl text-sm text-muted">{text}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

export function Panel({
  title,
  text,
  children,
  className = '',
  ...rest
}: { title?: string; text?: string; children: ReactNode } & Omit<React.HTMLAttributes<HTMLElement>, 'title'>) {
  return (
    <section className={`rounded-xl border border-line bg-panel/90 p-4 sm:p-5 ${className}`} {...rest}>
      {title ? <h2 className="text-base font-semibold">{title}</h2> : null}
      {text ? <p className="mt-1 max-w-2xl text-sm text-muted">{text}</p> : null}
      <div className={title || text ? 'mt-4' : ''}>{children}</div>
    </section>
  );
}

export function Empty({ text, children }: { text: string; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line px-6 py-12 text-center" data-empty>
      <p className="mx-auto max-w-md text-sm text-muted">{text}</p>
      {children ? <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export type Tone = 'good' | 'warn' | 'bad' | 'plain';
const TONES: Record<Tone, string> = {
  good: 'border-ok/50 text-ok',
  warn: 'border-gold/50 text-gold-strong',
  bad: 'border-danger/50 text-danger',
  plain: 'border-line text-muted',
};
export function Badge({ tone = 'plain', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs ${TONES[tone]}`}>
      {children}
    </span>
  );
}

export function Labelled({
  label,
  help,
  error,
  children,
  className = '',
}: {
  label: string;
  help?: string;
  error?: string;
  children: (id: string) => ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      {children(id)}
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : help ? (
        <p className="text-xs text-muted">{help}</p>
      ) : null}
    </div>
  );
}

/** English and Arabic of one short text, side by side. */
export function BothTexts({
  value,
  onChange,
  name,
  max = 80,
}: {
  value: LocalizedText;
  onChange: (next: LocalizedText) => void;
  name: string;
  max?: number;
}) {
  const { d } = useDash();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {(['en', 'ar'] as const).map((lang) => (
        <input
          key={lang}
          dir={lang === 'ar' ? 'rtl' : 'ltr'}
          lang={lang}
          className={control}
          value={value[lang]}
          maxLength={max}
          aria-label={`${name} · ${d(lang === 'en' ? 'english' : 'arabic')}`}
          placeholder={d(lang === 'en' ? 'english' : 'arabic')}
          onChange={(e) => onChange({ ...value, [lang]: e.target.value })}
        />
      ))}
    </div>
  );
}

/** A dialog for one record's form. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { d } = useDash();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      data-sheet
      aria-label={title}
      className="m-auto max-h-[92dvh] w-[min(46rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-line bg-panel p-0 text-fg backdrop:bg-black/60"
      onCancel={(e) => {
        // The photo library's own dialog closes inside this one.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-panel px-5 py-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        <button type="button" className={quiet} onClick={onClose}>
          {d('close')}
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

export function Tabs<K extends string>({
  tabs,
  current,
  onPick,
}: {
  tabs: { id: K; label: string; count?: number }[];
  current: K;
  onPick: (id: K) => void;
}) {
  return (
    <div className="mb-5 flex gap-1 overflow-x-auto border-b border-line" role="tablist">
      {tabs.map(({ id, label, count }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={current === id}
          data-tab={id}
          className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-gold ${
            current === id ? 'border-gold font-semibold text-fg' : 'border-transparent text-muted hover:text-fg'
          }`}
          onClick={() => onPick(id)}
        >
          {label}
          {count === undefined ? null : <span className="ms-1.5 text-xs text-muted">{count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Asks before leaving with changes that are not saved. */
export function useLeaveGuard(dirty: boolean) {
  const { d } = useDash();
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    // Links inside the app do not unload the page.
    const click = (e: MouseEvent) => {
      const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || link.target === '_blank' || link.hasAttribute('download') || e.ctrlKey || e.metaKey) return;
      if (!window.confirm(d('unsaved'))) {
        e.preventDefault();
        e.stopPropagation();
      } else window.removeEventListener('beforeunload', unload);
    };
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', click, true);
    };
  }, [dirty, d]);
}

/** Ctrl+S or ⌘S saves the open form. */
export function useSaveKey(save: () => void) {
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        latest.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function SaveBar({
  dirty,
  saving,
  onSave,
  children,
}: {
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  children?: ReactNode;
}) {
  const { d } = useDash();
  return (
    <div className="sticky bottom-0 z-20 -mx-1 mt-5 flex flex-wrap items-center gap-3 border-t border-line bg-ink px-1 py-3">
      <button type="button" data-save className={strong} disabled={saving || !dirty} onClick={onSave}>
        {d(saving ? 'saving' : 'save')}
      </button>
      {children}
    </div>
  );
}
