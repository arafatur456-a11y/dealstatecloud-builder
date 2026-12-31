'use client';
/** What every part of the dashboard shares: the site, the language, calls to the server and short messages. */
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Problem, SiteConfig, SiteContent } from '@dsb/schema';
import { builderT } from '../../../lib/builder-i18n';
import { dashKey, dashT, type DT } from '../../../lib/dashboard/i18n';
import type { Lang } from '../../../lib/i18n';
import { BuilderContext, type BuilderEnv, type MediaKind } from '../builder/context';
import { MediaLibrary } from '../builder/media-library';

export interface Reply {
  ok: boolean;
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each endpoint answers with its own shape
  body: any;
}
type Tone = 'ok' | 'bad';
interface Dash {
  siteId: string;
  lang: Lang;
  d: DT;
  photoSearch: boolean;
  toast: (text: string, tone?: Tone) => void;
  /** Calls the dashboard's API; what went wrong is said, except for problems a form shows itself (422). */
  send: (path: string, method: string, body?: unknown) => Promise<Reply>;
}

const Context = createContext<Dash | null>(null);

export function useDash(): Dash {
  const value = useContext(Context);
  if (!value) throw new Error('outside the dashboard');
  return value;
}

export function DashProvider({
  siteId,
  lang,
  photoSearch,
  children,
}: {
  siteId: string;
  lang: Lang;
  photoSearch: boolean;
  children: ReactNode;
}) {
  const [message, setMessage] = useState<{ text: string; tone: Tone; id: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const value = useMemo<Dash>(() => {
    const d = dashT(lang);
    const toast: Dash['toast'] = (text, tone = 'ok') => {
      clearTimeout(timer.current);
      setMessage({ text, tone, id: Date.now() });
      timer.current = setTimeout(() => setMessage(null), tone === 'ok' ? 4000 : 9000);
    };
    const send: Dash['send'] = async (path, method, body) => {
      const response = await fetch(`/api/sites/${siteId}/${path}`, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      }).catch(() => null);
      if (!response) {
        toast(d('error.network'), 'bad');
        return { ok: false, status: 0, body: {} };
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 422)
        toast(
          d(response.status === 409 ? 'error.conflict' : response.status === 429 ? 'error.limit' : 'error.generic'),
          'bad',
        );
      return { ok: response.ok, status: response.status, body: data };
    };
    return { siteId, lang, d, photoSearch, toast, send };
  }, [siteId, lang, photoSearch]);

  return (
    <Context.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-50 px-4">
        {message ? (
          <p
            key={message.id}
            data-toast={message.tone}
            className={`pointer-events-auto mx-auto w-fit max-w-lg rounded-xl border bg-raised px-4 py-2.5 text-sm shadow-[0_12px_40px_rgb(0_0_0/0.5)] ${
              message.tone === 'ok' ? 'border-ok/50 text-ok' : 'border-danger/60 text-danger'
            }`}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </Context.Provider>
  );
}

/** Lets the visual builder's field editors work on a dashboard page: photos, links, problems per field. */
export function EditScope({
  config,
  content,
  problems,
  children,
}: {
  config: SiteConfig;
  content: SiteContent;
  problems: Problem[];
  children: ReactNode;
}) {
  const { siteId, lang, photoSearch } = useDash();
  const t = useMemo(() => builderT(lang), [lang]);
  const [picking, setPicking] = useState<{ onPick: (path: string) => void; kind: MediaKind } | null>(null);
  const pickMedia = useCallback(
    (onPick: (path: string) => void, kind: MediaKind = 'image') => setPicking({ onPick, kind }),
    [],
  );
  const env: BuilderEnv = { siteId, lang, t, config, content, problems, anchors: [], pickMedia };
  return (
    <BuilderContext.Provider value={env}>
      {children}
      <MediaLibrary
        siteId={siteId}
        t={t}
        open={picking !== null}
        kind={picking?.kind ?? 'image'}
        photoSearch={photoSearch}
        onPick={(path) => {
          picking?.onPick(path);
          setPicking(null);
        }}
        onClose={() => setPicking(null)}
      />
    </BuilderContext.Provider>
  );
}

export const errorText = (d: DT, code: string | undefined) =>
  code ? d(dashKey(`error.${code}`, 'error.generic')) : '';
