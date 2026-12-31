'use client';
/** Files in and out: listings as CSV, a backup, WordPress and Elementor. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import type { Problem } from '@dsb/schema';
import { dashKey } from '../../../lib/dashboard/i18n';
import type { Option } from '../../../lib/dashboard/model';
import { useDash } from './context';
import { control, Head, Panel, quiet, strong } from './ui';

type Format = 'csv' | 'wordpress' | 'elementor' | 'backup';
const ACCEPT: Record<Format, string> = {
  csv: '.csv,text/csv',
  wordpress: '.xml,text/xml',
  elementor: '.json,application/json',
  backup: '.json,application/json',
};

export function Transfer({ pages }: { pages: Option[] }) {
  const { siteId, lang, d, toast } = useDash();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [format, setFormat] = useState<Format>('csv');
  const [page, setPage] = useState(pages[0]?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<Problem[]>([]);
  const api = `/api/sites/${siteId}/dashboard`;

  const choose = (next: Format) => {
    setFormat(next);
    setProblems([]);
    // The input takes its new file kinds first.
    requestAnimationFrame(() => input.current?.click());
  };
  const send = async (file: File) => {
    if (format === 'elementor') {
      const name = pages.find((p) => p.value === page)?.label ?? page;
      if (!confirm(d('io.confirmPage', { page: name }))) return;
    }
    if (format === 'backup' && !confirm(d('io.confirmBackup'))) return;
    setBusy(true);
    const response = await fetch(`${api}/import?${new URLSearchParams({ format, page })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: file,
    }).catch(() => null);
    const body = (await response?.json().catch(() => ({}))) as {
      key?: string;
      skipped?: number;
      code?: string;
      problems?: Problem[];
    };
    setBusy(false);
    if (!response) return toast(d('error.network'), 'bad');
    if (response.ok) {
      toast(
        [
          format === 'backup' ? d('io.restored') : d('io.done', { n: body.key ?? '' }),
          body.skipped ? d('io.skipped', { n: body.skipped }) : '',
        ].join(' '),
      );
      router.refresh();
    } else if (body.problems?.length) setProblems(body.problems);
    else toast(d(dashKey(`io.${body.code}`, response.status === 429 ? 'error.limit' : 'error.generic')), 'bad');
  };

  const out = [
    ['csv', 'properties'],
    ['wp', 'wordpress'],
    ['backup', 'backup'],
  ] as const;
  const into = [
    ['csv', 'io.importCsv', 'io.importCsvHelp'],
    ['wordpress', 'io.importWp', 'io.importWpHelp'],
    ['elementor', 'io.importEl', 'io.importElHelp'],
    ['backup', 'io.importBackup', 'io.importBackupHelp'],
  ] as const;
  const row = 'flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 text-sm';
  return (
    <div data-page="transfer">
      <Head title={d('nav.transfer')} />
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <Panel title={d('io.export')}>
          <ul className="divide-y divide-line/60">
            {out.map(([id, what]) => (
              <li key={id} className={row}>
                <div className="min-w-48 flex-1">
                  <p className="font-semibold">{d(`io.${id}`)}</p>
                  <p className="text-muted">{d(`io.${id}Help`)}</p>
                </div>
                <a href={`${api}/export?what=${what}`} download className={quiet} data-download={what}>
                  {d('io.download')}
                </a>
              </li>
            ))}
            <li className={row}>
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{d('io.html')}</p>
                <p className="text-muted">{d('io.htmlHelp')}</p>
              </div>
              <Link href={`/sites/${siteId}/publish`} className={quiet}>
                {d('publish')}
              </Link>
            </li>
          </ul>
        </Panel>
        <Panel title={d('io.import')}>
          <input
            ref={input}
            type="file"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            accept={ACCEPT[format]}
            data-import-input
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void send(file);
            }}
          />
          <ul className="divide-y divide-line/60" aria-busy={busy}>
            {into.map(([id, label, help]) => (
              <li key={id} className={row}>
                <div className="min-w-48 flex-1">
                  <p className="font-semibold">{d(label)}</p>
                  <p className="text-muted">{d(help)}</p>
                  {id === 'elementor' ? (
                    <label className="mt-2 flex items-center gap-2">
                      <span className="text-muted">{d('io.page')}</span>
                      <select className={`${control} !w-auto`} value={page} onChange={(e) => setPage(e.target.value)}>
                        {pages.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                </div>
                <button
                  type="button"
                  className={id === 'csv' ? strong : quiet}
                  disabled={busy}
                  data-import={id}
                  onClick={() => choose(id)}
                >
                  {d('io.choose')}
                </button>
              </li>
            ))}
          </ul>
          {problems.length ? (
            <div role="alert" className="mt-3 rounded-lg border border-danger/50 p-3 text-sm" data-import-problems>
              <p className="font-semibold text-danger">{d('io.problems')}</p>
              <ul className="mt-2 grid list-disc gap-1 ps-5">
                {problems.slice(0, 15).map((p, i) => (
                  <li key={i}>{p.message[lang]}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
