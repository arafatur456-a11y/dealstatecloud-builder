'use client';
/** The dashboard's frame: its menu, and the bar with the site's design, preview and live version. */
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { DashKey } from '../../../lib/dashboard/i18n';
import { useDash } from './context';
import { quiet, strong } from './ui';

const GROUPS: { label: DashKey | null; items: [string, DashKey][] }[] = [
  { label: null, items: [['', 'nav.overview']] },
  {
    label: 'nav.listings',
    items: [
      ['properties', 'nav.properties'],
      ['taxonomies', 'nav.taxonomies'],
    ],
  },
  {
    label: 'nav.people',
    items: [
      ['agents', 'nav.agents'],
      ['agencies', 'nav.agencies'],
      ['partners', 'nav.partners'],
      ['reviews', 'nav.reviews'],
    ],
  },
  {
    label: 'nav.business',
    items: [
      ['leads', 'nav.leads'],
      ['packages', 'nav.packages'],
      ['invoices', 'nav.invoices'],
    ],
  },
  {
    label: 'nav.site',
    items: [
      ['settings', 'nav.settings'],
      ['transfer', 'nav.transfer'],
    ],
  },
];

export function DashNav({ newLeads, projects }: { newLeads: number; projects: boolean }) {
  const { siteId, d } = useDash();
  const path = usePathname();
  const base = `/sites/${siteId}/dashboard`;
  const active = (part: string) => (part ? path.startsWith(`${base}/${part}`) : path === base);
  const current = GROUPS.flatMap((g) => g.items).find(([part]) => active(part));
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);

  const list = (
    <div className="grid gap-4">
      {GROUPS.map(({ label, items }) => (
        <div key={label ?? 'top'}>
          {label ? <p className="mb-1 px-3 text-xs text-muted">{d(label)}</p> : null}
          <ul className="grid gap-0.5">
            {items.map(([part, text]) => (
              <li key={part}>
                <Link
                  href={part ? `${base}/${part}` : base}
                  data-nav={part || 'overview'}
                  aria-current={active(part) ? 'page' : undefined}
                  className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm transition focus-visible:outline-2 focus-visible:outline-gold ${
                    active(part) ? 'bg-gold/15 font-semibold text-gold-strong' : 'text-fg hover:bg-raised'
                  }`}
                >
                  {d(text)}
                  {part === 'leads' && newLeads ? (
                    <span className="rounded-full bg-gold px-2 text-xs font-semibold text-ink">{newLeads}</span>
                  ) : null}
                </Link>
              </li>
            ))}
            {label === 'nav.listings' && projects ? (
              <li>
                <Link
                  href={`/sites/${siteId}/content`}
                  className="block rounded-lg px-3 py-2 text-sm hover:bg-raised focus-visible:outline-2 focus-visible:outline-gold"
                >
                  {d('nav.projects')}
                </Link>
              </li>
            ) : null}
          </ul>
        </div>
      ))}
    </div>
  );
  return (
    <nav aria-label={d('nav.menu')} data-dash-nav>
      <details ref={menu} className="rounded-xl border border-line bg-panel lg:hidden">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
          {d('nav.menu')}: {current ? d(current[1]) : ''}
        </summary>
        <div className="border-t border-line p-2">{list}</div>
      </details>
      <div className="sticky top-4 hidden lg:block">{list}</div>
    </nav>
  );
}

export function SiteBar({
  name,
  previewLang,
  domain,
  live,
}: {
  name: string;
  previewLang: 'en' | 'ar';
  domain: string | null;
  live: { published: boolean; changed: boolean; busy: boolean };
}) {
  const { siteId, lang, d, toast } = useDash();
  const router = useRouter();
  const [busy, setBusy] = useState(live.busy);
  const [failed, setFailed] = useState(false);

  // Follows a running update; one that ran out of time is told to go on once.
  useEffect(() => {
    if (!busy) return;
    let resumed = false;
    const timer = setInterval(async () => {
      const response = await fetch(`/api/sites/${siteId}/publish`, { cache: 'no-store' }).catch(() => null);
      const status = (await response?.json().catch(() => null)) as { job?: { status: string } } | null;
      const state = status?.job?.status;
      if (state === 'paused' && !resumed) {
        resumed = true;
        await fetch(`/api/sites/${siteId}/publish`, { method: 'POST', body: '{"resume":true}' }).catch(() => null);
      }
      if (state !== 'done' && state !== 'failed') return;
      clearInterval(timer);
      setBusy(false);
      setFailed(state === 'failed');
      if (state === 'done') toast(d('publish.done'));
      router.refresh();
    }, 1500);
    return () => clearInterval(timer);
  }, [busy, siteId, d, toast, router]);

  const update = async () => {
    setFailed(false);
    const response = await fetch(`/api/sites/${siteId}/publish`, { method: 'POST', body: '{}' }).catch(() => null);
    if (response?.status === 202 || response?.status === 409) return setBusy(true);
    // A ZIP or no server yet: the publish page asks for what is missing.
    router.push(`/sites/${siteId}/publish`);
  };

  return (
    <div className="mb-6 border-b border-line pb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          <Link href="/dashboard" className="text-sm text-muted hover:text-gold">
            <span className="inline-block rtl:rotate-180">←</span> {d('back')}
          </Link>
          <p className="truncate text-xl font-semibold" data-site-name>
            {name}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/sites/${siteId}/edit`} className={strong} title={d('editDesignHint')} data-open-builder>
            {d('editDesign')}
          </Link>
          <a
            href={`/preview/${siteId}/${previewLang}/`}
            target="_blank"
            rel="noopener"
            className={quiet}
            data-live-preview
          >
            {d('livePreview')}
          </a>
          {domain && live.published ? (
            <a href={domain} target="_blank" rel="noopener" className={quiet}>
              {d('viewSite')}
            </a>
          ) : null}
          <Link href={`/sites/${siteId}/publish`} className={quiet} data-publish-link>
            {d('publish')}
          </Link>
        </div>
      </div>
      {busy || failed || !live.published || live.changed ? (
        <div
          className="mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-raised px-3 py-2 text-sm"
          role="status"
          data-live-state={busy ? 'busy' : failed ? 'failed' : live.published ? 'changed' : 'draft'}
          lang={lang}
        >
          <span className={failed ? 'text-danger' : 'text-muted'}>
            {d(
              busy ? 'publish.busy' : failed ? 'publish.failed' : live.published ? 'publish.changed' : 'publish.never',
            )}
          </span>
          {busy ? null : failed ? (
            <Link href={`/sites/${siteId}/publish`} className="font-medium text-gold hover:underline">
              {d('publish.details')}
            </Link>
          ) : live.published ? (
            <button type="button" className="font-medium text-gold hover:underline" data-update-live onClick={update}>
              {d('publish.update')}
            </button>
          ) : (
            <Link href={`/sites/${siteId}/publish`} className="font-medium text-gold hover:underline">
              {d('publish')}
            </Link>
          )}
        </div>
      ) : null}
    </div>
  );
}
