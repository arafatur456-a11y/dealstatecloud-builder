'use client';

/**
 * The publish page: where the site goes (FTP/FTPS, SFTP, Vercel, ZIP), a connection test, Publish with its
 * progress (build → upload → connect), and the live site's connection as its bridge reports it.
 * Passwords, keys and tokens are sent once when saved and never come back: "Saved" stands in for them.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lang } from '../../../lib/i18n';
import type { DeployView, PublishStatus } from '../../../lib/publish';
import { errorKey, publishT, type PublishKey } from '../../../lib/publish-i18n';

type Method = 'ftp' | 'sftp' | 'vercel' | 'zip';
type Form = Record<string, string | number | boolean>;

const METHODS: Method[] = ['ftp', 'sftp', 'vercel', 'zip'];

function defaults(method: Method, domain: string, erpSiteId: string): Form {
  switch (method) {
    case 'ftp':
      return {
        domain,
        host: '',
        port: 21,
        user: '',
        password: '',
        secure: 'tls',
        allowAnyCertificate: false,
        root: 'public_html',
      };
    case 'sftp':
      return {
        domain,
        host: '',
        port: 22,
        user: '',
        auth: 'password',
        password: '',
        privateKey: '',
        passphrase: '',
        root: '',
        resetHostKey: false,
      };
    case 'vercel':
      return { domain: '', project: erpSiteId, teamId: '', token: '' };
    case 'zip':
      return { domain };
  }
}

function formFor(method: Method, deploy: DeployView | null, domain: string, erpSiteId: string): Form {
  const base = defaults(method, domain, erpSiteId);
  if (!deploy || deploy.method !== method) return base;
  const form: Form = { ...base };
  for (const key of Object.keys(base)) {
    const value = deploy.settings[key];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') form[key] = value;
  }
  return form;
}

/** Every field the publish endpoints answer with (each endpoint uses some). */
interface ApiBody {
  error?: string;
  fields?: string[];
  deploy?: DeployView;
  ok?: boolean;
  code?: string;
  detail?: string;
  root?: string;
  entries?: string[];
  project?: { exists: boolean; user: string };
  status?: PublishStatus;
  result?: { ok: boolean; code?: string; detail?: string };
}

async function call(url: string, init?: RequestInit): Promise<{ status: number; body: ApiBody }> {
  const response = await fetch(url, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  return { status: response.status, body: (await response.json().catch(() => ({}))) as ApiBody };
}

const asStatus = (body: ApiBody) => body as unknown as PublishStatus;

export function PublishPanel({
  site,
  initial,
  lang,
}: {
  site: { id: string; erpSiteId: string; name: string };
  initial: PublishStatus;
  lang: Lang;
}) {
  const t = useMemo(() => publishT(lang), [lang]);
  const api = `/api/sites/${site.id}`;
  const [status, setStatus] = useState(initial);
  const startDomain = initial.site.domain ?? '';
  const [method, setMethod] = useState<Method>((initial.deploy?.method as Method) ?? 'ftp');
  const [forms, setForms] = useState<Record<Method, Form>>(
    () =>
      Object.fromEntries(METHODS.map((m) => [m, formFor(m, initial.deploy, startDomain, site.erpSiteId)])) as Record<
        Method,
        Form
      >,
  );
  const form = forms[method];
  const [fieldErrors, setFieldErrors] = useState<Record<string, PublishKey>>({});
  const [busy, setBusy] = useState<null | 'save' | 'test' | 'publish' | 'zip' | 'check' | 'connect'>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string; detail?: string } | null>(null);
  const [options, setOptions] = useState({ full: false, rotateKey: false });
  const resumed = useRef<string | null>(null);

  const stored =
    status.deploy?.method === method ? status.deploy.stored : { password: false, privateKey: false, token: false };
  const job = status.job;
  const running = job && (job.status === 'queued' || job.status === 'running' || job.status === 'paused');

  const set = (key: string, value: string | number | boolean) => {
    setForms((all) => ({ ...all, [method]: { ...all[method], [key]: value } }));
    setFieldErrors((errors) => {
      const { [key]: _gone, ...rest } = errors;
      return rest;
    });
  };

  const refresh = useCallback(async () => {
    const r = await call(`${api}/publish`).catch(() => null);
    if (r?.status === 200) setStatus(asStatus(r.body));
  }, [api]);

  // Follow a running job; a paused one (its time ran out) is resumed once.
  useEffect(() => {
    if (!running) return;
    if (job.status === 'paused' && resumed.current !== `${job.id}:${job.done}`) {
      resumed.current = `${job.id}:${job.done}`;
      void call(`${api}/publish`, { method: 'POST', body: JSON.stringify({ resume: true }) });
    }
    const timer = setTimeout(() => void refresh(), 1000);
    return () => clearTimeout(timer);
  }, [api, job, running, refresh]);

  // The dashboard's pages the browser already fetched still say "not published": fetched again.
  const router = useRouter();
  const finished = job?.status === 'done' ? job.id : null;
  const seen = useRef(finished);
  useEffect(() => {
    if (finished === seen.current) return;
    seen.current = finished;
    router.refresh();
  }, [finished, router]);

  const save = async (): Promise<boolean> => {
    const r = await call(`${api}/deploy`, { method: 'PUT', body: JSON.stringify({ method, ...form }) }).catch(
      () => null,
    );
    if (!r) {
      setNotice({ ok: false, text: t('error.network') });
      return false;
    }
    if (r.status === 200) {
      setStatus((s) => ({ ...s, deploy: r.body.deploy ?? null }));
      setForms((all) => ({
        ...all,
        [method]: { ...all[method], password: '', privateKey: '', passphrase: '', token: '', resetHostKey: false },
      }));
      return true;
    }
    if (r.status === 422) {
      const key: PublishKey = r.body.error === 'secret-required' ? 'field.required' : 'field.invalid';
      setFieldErrors(Object.fromEntries((r.body.fields ?? []).map((f) => [f, key])));
      return false;
    }
    setNotice({ ok: false, text: t(errorKey(r.body.error)) });
    return false;
  };

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    setNotice(null);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  const onSave = () => run('save', async () => void ((await save()) && setNotice({ ok: true, text: t('saved') })));

  const onTest = () =>
    run('test', async () => {
      if (!(await save())) return;
      const r = await call(`${api}/deploy/test`, { method: 'POST' }).catch(() => null);
      const body = r?.body;
      if (!body) return setNotice({ ok: false, text: t('error.network') });
      if (!body.ok) return setNotice({ ok: false, text: t(errorKey(body.code ?? body.error)), detail: body.detail });
      if (body.project)
        setNotice({
          ok: true,
          text: t('testOkVercel', {
            user: body.project.user,
            project: t(body.project.exists ? 'project.exists' : 'project.new'),
          }),
        });
      else setNotice({ ok: true, text: t('testOk', { root: body.root ?? '', n: body.entries?.length ?? 0 }) });
      await refresh();
    });

  const onPublish = () =>
    run('publish', async () => {
      if (!(await save())) return;
      const r = await call(`${api}/publish`, { method: 'POST', body: JSON.stringify(options) }).catch(() => null);
      if (!r) return setNotice({ ok: false, text: t('error.network') });
      if (r.status === 202) {
        setStatus(asStatus(r.body));
        setOptions({ full: false, rotateKey: false });
      } else setNotice({ ok: false, text: t(errorKey(r.body.error)) });
    });

  const onZip = () =>
    run('zip', async () => {
      // The ZIP does not replace the saved FTP/SFTP/Vercel settings.
      const response = await fetch(`${api}/export`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: form.domain }),
      }).catch(() => null);
      if (!response?.ok) {
        const body = (await response?.json().catch(() => ({}))) as ApiBody | undefined;
        if (body?.fields) return setFieldErrors({ domain: 'field.invalid' });
        return setNotice({ ok: false, text: t(errorKey(body?.error ?? 'network')) });
      }
      const blob = await response.blob();
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${site.erpSiteId}-site.zip`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
      await refresh();
    });

  const onConnection = (action: 'check' | 'connect') =>
    run(action, async () => {
      const r = await call(`${api}/connection`, { method: 'POST', body: JSON.stringify({ action }) }).catch(() => null);
      if (!r) return setNotice({ ok: false, text: t('error.network') });
      if (r.body.status) setStatus(r.body.status);
      const result = r.body.result;
      if (r.status !== 200) setNotice({ ok: false, text: t(errorKey(r.body.error)) });
      else if (result && !result.ok)
        setNotice({
          ok: false,
          text: t(errorKey(result.code === 'unreachable' ? 'site-unreachable' : result.code)),
          detail: result.detail,
        });
    });

  const date = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const when = (iso: string | null) => (iso ? date.format(new Date(iso)) : '');

  const connection = status.site.connection;
  const live = status.site.publishedAt || connection;
  const stateKey = (live ? `status.${connection ?? 'not-connected'}` : 'status.never') as PublishKey;
  const tone =
    connection === 'connected'
      ? 'border-ok/50 bg-ok/10 text-ok'
      : live
        ? 'border-danger/40 bg-danger/10 text-danger'
        : 'border-line text-muted';

  const input = (
    key: string,
    label: PublishKey,
    opts: { type?: string; help?: string; placeholder?: string; dir?: 'ltr' } = {},
  ) => (
    <label className="block" data-field={key}>
      <span className="label">{t(label)}</span>
      <input
        className="input"
        type={opts.type ?? 'text'}
        dir={opts.dir ?? 'ltr'}
        value={String(form[key] ?? '')}
        placeholder={opts.placeholder}
        autoComplete={opts.type === 'password' ? 'new-password' : 'off'}
        aria-invalid={fieldErrors[key] ? true : undefined}
        onChange={(e) => set(key, opts.type === 'number' ? Number(e.target.value) : e.target.value)}
      />
      {fieldErrors[key] ? <span className="field-error block">{t(fieldErrors[key]!)}</span> : null}
      {!fieldErrors[key] && opts.help ? <span className="mt-1 block text-xs text-muted">{opts.help}</span> : null}
    </label>
  );

  const secret = (key: 'password' | 'privateKey' | 'token', label: PublishKey, help?: string) =>
    key === 'privateKey' ? (
      <label className="block" data-field={key}>
        <span className="label">{t(label)}</span>
        <textarea
          className="input min-h-28 font-mono text-xs"
          dir="ltr"
          value={String(form[key] ?? '')}
          placeholder={stored.privateKey ? t('field.stored') : '-----BEGIN OPENSSH PRIVATE KEY-----'}
          aria-invalid={fieldErrors[key] ? true : undefined}
          onChange={(e) => set(key, e.target.value)}
        />
        {fieldErrors[key] ? <span className="field-error block">{t(fieldErrors[key]!)}</span> : null}
      </label>
    ) : (
      input(key, label, {
        type: 'password',
        placeholder: stored[key] ? t('field.stored') : '',
        help: stored[key] ? t('field.stored') : help,
      })
    );

  const check = (key: string, label: PublishKey) => (
    <label className="flex items-start gap-2 text-sm" data-field={key}>
      <input
        type="checkbox"
        className="mt-1"
        checked={Boolean(form[key])}
        onChange={(e) => set(key, e.target.checked)}
      />
      <span>{t(label)}</span>
    </label>
  );

  const steps: PublishKey[] = ['step.build', 'step.upload', 'step.connect'];
  const stepIndex = job
    ? job.step === 'done'
      ? 3
      : job.step === 'verify' || job.step === 'sync'
        ? 2
        : steps.indexOf(`step.${job.step}` as PublishKey)
    : -1;

  return (
    <section className="mx-auto grid max-w-4xl gap-6 py-6" data-publish-page>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            prefetch={false}
            href={`/sites/${site.id}/dashboard`}
            className="text-sm text-muted hover:text-gold"
            data-to-dashboard
          >
            <span className="inline-block rtl:rotate-180">←</span> {t('back')}
          </Link>
          <h1 className="mt-1 text-3xl font-semibold">
            {t('title')} · {site.name}
          </h1>
          <p className="mt-1 text-sm text-muted">{t('intro')}</p>
        </div>
      </div>

      <div className="card grid gap-4" data-connection={live ? (connection ?? 'not-connected') : 'never'}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t('status.title')}</h2>
          <span className={`rounded-full border px-3 py-1 text-sm font-medium ${tone}`} data-connection-label>
            {t(stateKey)}
          </span>
        </div>
        {live ? <p className="text-sm text-muted">{t(`${stateKey}Help` as PublishKey)}</p> : null}
        {status.site.domain ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted">{t('field.domain')}</dt>
            <dd>
              <a
                href={status.site.domain}
                target="_blank"
                rel="noopener"
                className="text-gold hover:underline"
                dir="ltr"
              >
                {status.site.domain.replace(/^https:\/\//, '')}
              </a>
            </dd>
            {status.site.publishedAt ? (
              <>
                <dt className="text-muted">{t('status.lastPublished')}</dt>
                <dd>{when(status.site.publishedAt)}</dd>
              </>
            ) : null}
            {status.site.healthCheckedAt ? (
              <>
                <dt className="text-muted">{t('status.lastCheck')}</dt>
                <dd>{when(status.site.healthCheckedAt)}</dd>
              </>
            ) : null}
          </dl>
        ) : null}
        {status.site.changed ? <p className="text-sm text-gold">{t('status.changed')}</p> : null}
        {status.site.health?.queue?.pending ? (
          <p className="text-sm text-muted">{t('status.queue', { n: status.site.health.queue.pending })}</p>
        ) : null}
        {status.site.domain ? (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-ghost !py-1.5 text-sm"
              disabled={busy !== null}
              onClick={() => onConnection('check')}
              data-check
            >
              {busy === 'check' ? t('status.checking') : t('status.check')}
            </button>
            {connection && connection !== 'connected' && connection !== 'no-erp' && status.erpConfigured ? (
              <button
                type="button"
                className="btn-ghost !py-1.5 text-sm"
                disabled={busy !== null}
                onClick={() => onConnection('connect')}
                data-connect
              >
                {busy === 'connect' ? t('status.connecting') : t('status.reconnect')}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="card grid gap-5">
        <h2 className="text-lg font-semibold">{t('method.title')}</h2>
        <div role="radiogroup" className="grid gap-2 sm:grid-cols-4">
          {METHODS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              data-method={m}
              onClick={() => {
                setMethod(m);
                setFieldErrors({});
                setNotice(null);
              }}
              className={`rounded-xl border px-3 py-2.5 text-start transition ${
                method === m ? 'border-gold bg-gold/10' : 'border-line hover:border-gold/60'
              }`}
            >
              <span className="block font-medium">{t(`method.${m}` as PublishKey)}</span>
              <span className="block text-xs text-muted">{t(`method.${m}Help` as PublishKey)}</span>
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {method === 'vercel' ? (
            <>
              {input('project', 'field.project', { help: t('field.projectHelp') })}
              {input('teamId', 'field.teamId')}
              <div className="sm:col-span-2">{secret('token', 'field.token', t('field.tokenHelp'))}</div>
              <div className="sm:col-span-2">
                {input('domain', 'field.vercelDomain', {
                  help: t('field.vercelDomainHelp'),
                  placeholder: 'https://www.example.sa',
                })}
              </div>
            </>
          ) : (
            <div className="sm:col-span-2">
              {input('domain', 'field.domain', { help: t('field.domainHelp'), placeholder: 'https://www.example.sa' })}
            </div>
          )}
          {method === 'ftp' || method === 'sftp' ? (
            <>
              <div className="grid grid-cols-[1fr_6rem] gap-3 sm:col-span-2">
                {input('host', 'field.host', { help: t('field.hostHelp') })}
                {input('port', 'field.port', { type: 'number' })}
              </div>
              {input('user', 'field.user')}
              {method === 'sftp' ? (
                <label className="block" data-field="auth">
                  <span className="label">{t('field.auth')}</span>
                  <select className="input" value={String(form.auth)} onChange={(e) => set('auth', e.target.value)}>
                    <option value="password">{t('auth.password')}</option>
                    <option value="key">{t('auth.key')}</option>
                  </select>
                </label>
              ) : (
                secret('password', 'field.password')
              )}
              {method === 'sftp' && form.auth === 'password' ? secret('password', 'field.password') : null}
              {method === 'sftp' && form.auth === 'key' ? (
                <>
                  <div className="sm:col-span-2">{secret('privateKey', 'field.privateKey')}</div>
                  {input('passphrase', 'field.passphrase', { type: 'password' })}
                </>
              ) : null}
              <div className="sm:col-span-2">
                {input('root', 'field.root', { help: t('field.rootHelp'), placeholder: 'public_html' })}
              </div>
              {method === 'ftp' ? (
                <>
                  <label className="block sm:col-span-2" data-field="secure">
                    <span className="label">{t('field.secure')}</span>
                    <select
                      className="input"
                      value={String(form.secure)}
                      onChange={(e) => set('secure', e.target.value)}
                    >
                      <option value="tls">{t('secure.tls')}</option>
                      <option value="implicit">{t('secure.implicit')}</option>
                      <option value="none">{t('secure.none')}</option>
                    </select>
                  </label>
                  {form.secure !== 'none' ? (
                    <div className="sm:col-span-2">{check('allowAnyCertificate', 'field.anyCert')}</div>
                  ) : null}
                </>
              ) : null}
              {method === 'sftp' && typeof status.deploy?.settings.hostKey === 'string' ? (
                <div className="grid gap-1 sm:col-span-2">
                  <p className="text-xs text-muted" dir="auto">
                    {t('field.hostKey', { key: status.deploy.settings.hostKey })}
                  </p>
                  {check('resetHostKey', 'field.resetHostKey')}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {method === 'zip' ? (
          <div className="grid gap-3 text-sm">
            <p>{t('zip.steps')}</p>
            <p className="text-muted">{t('zip.secret')}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn" disabled={busy !== null} onClick={onZip} data-download>
                {busy === 'zip' ? t('zip.downloading') : t('zip.download')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={busy !== null || !status.site.domain}
                onClick={() => onConnection('connect')}
                data-verify
              >
                {busy === 'connect' ? t('status.connecting') : t('zip.verify')}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-ghost"
                disabled={busy !== null || Boolean(running)}
                onClick={onSave}
                data-save
              >
                {busy === 'save' ? t('saving') : t('save')}
              </button>
              <button
                type="button"
                className="btn-ghost"
                disabled={busy !== null || Boolean(running)}
                onClick={onTest}
                data-test
              >
                {busy === 'test' ? t('testing') : t('test')}
              </button>
            </div>
            <details className="text-sm">
              <summary className="cursor-pointer text-muted">{t('options')}</summary>
              <div className="mt-2 grid gap-2">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={options.full}
                    onChange={(e) => setOptions((o) => ({ ...o, full: e.target.checked }))}
                    data-full
                  />
                  <span>{t('full')}</span>
                </label>
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={options.rotateKey}
                    onChange={(e) => setOptions((o) => ({ ...o, rotateKey: e.target.checked }))}
                    data-rotate
                  />
                  <span>
                    {t('rotate')} <span className="block text-xs text-muted">{t('rotateHelp')}</span>
                  </span>
                </label>
              </div>
            </details>
            <div>
              <button
                type="button"
                className="btn"
                disabled={busy !== null || Boolean(running)}
                onClick={onPublish}
                data-publish
              >
                {status.site.publishedAt ? t('publishChanges') : t('publish')}
              </button>
            </div>
          </div>
        )}

        {notice ? (
          <p
            role="status"
            data-notice={notice.ok ? 'ok' : 'error'}
            className={`rounded-xl border px-4 py-3 text-sm ${notice.ok ? 'border-ok/40 bg-ok/10 text-ok' : 'border-danger/40 bg-danger/10 text-danger'}`}
          >
            {notice.text}
            {notice.detail ? (
              <span className="mt-1 block font-mono text-xs opacity-80" dir="ltr">
                {notice.detail}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      {job && method !== 'zip' ? (
        <div className="card grid gap-4" data-job={job.status} aria-live="polite">
          <ol className="grid gap-2 sm:grid-cols-3">
            {steps.map((key, i) => {
              const done = job.status === 'done' || i < stepIndex;
              const current = i === stepIndex && job.status !== 'done';
              const failed = current && job.status === 'failed';
              return (
                <li
                  key={key}
                  className={`rounded-xl border px-3 py-2 text-sm ${
                    failed
                      ? 'border-danger/50 text-danger'
                      : done
                        ? 'border-ok/40 text-ok'
                        : current
                          ? 'border-gold text-fg'
                          : 'border-line text-muted'
                  }`}
                >
                  {done ? '✓ ' : failed ? '✕ ' : current ? '… ' : ''}
                  {t(key)}
                  {key === 'step.upload' && current && job.total > 0 ? (
                    <span className="ms-1 text-xs text-muted">
                      {t('progress.files', { done: job.done, total: job.total })}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ol>
          {job.step === 'upload' && running && job.total > 0 ? (
            <div className="h-2 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full bg-gold transition-all"
                style={{ width: `${Math.round((job.done / job.total) * 100)}%` }}
              />
            </div>
          ) : null}
          {job.status === 'paused' ? <p className="text-sm text-muted">{t('progress.paused')}</p> : null}
          {job.status === 'done' ? (
            <p className="text-sm font-medium text-ok" data-job-result>
              {t(connection === 'no-erp' ? 'result.doneNoErp' : 'result.done')}{' '}
              <span className="font-normal text-muted">
                {t('result.uploaded', { n: job.uploaded, m: job.removed })}
              </span>{' '}
              <Link
                prefetch={false}
                href={`/sites/${site.id}/dashboard`}
                className="text-gold hover:underline"
                data-manage-site
              >
                {t('result.manage')}
              </Link>
            </p>
          ) : null}
          {job.status === 'failed' && job.errorCode !== 'replaced' ? (
            <p className="text-sm text-danger" data-job-result>
              {t('result.failed')}: {t(errorKey(job.errorCode, job.step))}
              {job.error ? (
                <span className="mt-1 block font-mono text-xs opacity-80" dir="ltr">
                  {job.error}
                </span>
              ) : null}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
