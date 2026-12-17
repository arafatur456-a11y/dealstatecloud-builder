/**
 * Deploys an export through the Vercel REST API with the user's token: the project is created if needed,
 * the bridge secret is set as an encrypted environment variable (never a file), only files Vercel does not
 * already have are uploaded (it answers missing_files), and the deployment is followed until it is ready.
 */
import { createHash } from 'node:crypto';
import type { ExportFile } from '../export';
import { fileBytes } from './plan';
import { DeployError, type SyncProgress } from './remote';

export interface VercelSettings {
  token: string;
  /** Project name (lowercase letters, digits, -), created on first deploy. */
  project: string;
  teamId?: string;
  apiUrl?: string;
  fetch?: typeof fetch;
}

export interface VercelProject {
  id: string;
  name: string;
  /** The address the production deployment answers at: a custom domain if there is one, else *.vercel.app. */
  domain: string;
  created: boolean;
}

export const VERCEL_PROJECT_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,98}[a-z0-9])?$/;

interface VercelBody {
  error?: { code?: string; message?: string; missing?: string[] };
  [key: string]: unknown;
}

interface Api {
  (
    method: string,
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
  ): Promise<{
    status: number;
    body: VercelBody;
  }>;
}

function api(settings: VercelSettings): Api {
  const base = (settings.apiUrl ?? 'https://api.vercel.com').replace(/\/+$/, '');
  const doFetch = settings.fetch ?? fetch;
  return async (method, path, body, headers = {}) => {
    const url = new URL(base + path);
    if (settings.teamId) url.searchParams.set('teamId', settings.teamId);
    let response: Response;
    try {
      response = await doFetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${settings.token}`,
          ...(body !== undefined && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : Buffer.isBuffer(body) ? new Uint8Array(body) : JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      throw new DeployError('unreachable', `Vercel: ${error instanceof Error ? error.message : String(error)}`);
    }
    const json = (await response.json().catch(() => ({}))) as VercelBody;
    if (response.status === 401 || response.status === 403)
      throw new DeployError('auth', `Vercel: ${json?.error?.message ?? 'the token was refused'}`);
    return { status: response.status, body: json };
  };
}

const fail = (what: string, response: { status: number; body: VercelBody }) =>
  new DeployError('vercel', `Vercel ${what}: ${response.body?.error?.message ?? `HTTP ${response.status}`}`);

function pickDomain(name: string, domains: { name: string; redirect?: string | null; verified?: boolean }[]): string {
  const live = domains.filter((d) => !d.redirect && d.verified !== false);
  const custom = live.find((d) => !d.name.endsWith('.vercel.app'));
  const own = live.find((d) => d.name.endsWith('.vercel.app'));
  return `https://${(custom ?? own)?.name ?? `${name}.vercel.app`}`;
}

/** Finds or creates the project, and works out its production address. */
export async function vercelProject(settings: VercelSettings): Promise<VercelProject> {
  if (!VERCEL_PROJECT_PATTERN.test(settings.project))
    throw new DeployError('vercel', 'Vercel project names use lowercase letters, digits and -.');
  const call = api(settings);
  let created = false;
  let project = await call('GET', `/v9/projects/${encodeURIComponent(settings.project)}`);
  if (project.status === 404) {
    project = await call('POST', '/v11/projects', { name: settings.project, framework: null });
    if (project.status >= 300) throw fail('could not create the project', project);
    created = true;
  } else if (project.status >= 300) throw fail('could not read the project', project);
  const id = String(project.body.id);
  const domains = await call('GET', `/v9/projects/${encodeURIComponent(id)}/domains`);
  const list = (domains.status < 300 && Array.isArray(domains.body.domains) ? domains.body.domains : []) as {
    name: string;
    redirect?: string | null;
    verified?: boolean;
  }[];
  return {
    id,
    name: String(project.body.name ?? settings.project),
    domain: pickDomain(settings.project, list),
    created,
  };
}

/** Checks the token and the project name without changing anything. */
export async function testVercel(settings: VercelSettings): Promise<{ ok: true; exists: boolean; user: string }> {
  if (!VERCEL_PROJECT_PATTERN.test(settings.project))
    throw new DeployError('vercel', 'Vercel project names use lowercase letters, digits and -.');
  const call = api(settings);
  const user = await call('GET', '/v2/user');
  if (user.status >= 300) throw fail('could not check the token', user);
  const project = await call('GET', `/v9/projects/${encodeURIComponent(settings.project)}`);
  if (project.status >= 300 && project.status !== 404) throw fail('could not read the project', project);
  return {
    ok: true,
    exists: project.status !== 404,
    user: String((user.body.user as { username?: string } | undefined)?.username ?? ''),
  };
}

export interface VercelDeployResult {
  deploymentId: string;
  url: string;
  uploaded: number;
}

export async function vercelDeploy(
  settings: VercelSettings,
  project: VercelProject,
  files: ExportFile[],
  env: Record<string, string>,
  options: { onProgress?: (p: SyncProgress) => void | Promise<void>; pollMs?: number; timeoutMs?: number } = {},
): Promise<VercelDeployResult> {
  const call = api(settings);
  for (const [key, value] of Object.entries(env)) {
    const set = await call('POST', `/v10/projects/${encodeURIComponent(project.id)}/env?upsert=true`, {
      key,
      value,
      type: 'encrypted',
      target: ['production', 'preview'],
    });
    if (set.status >= 300) throw fail(`could not set ${key}`, set);
  }

  const entries = files.map((file) => {
    const bytes = fileBytes(file);
    return { file: file.path, bytes, sha: createHash('sha1').update(bytes).digest('hex'), size: bytes.length };
  });
  const body = {
    name: project.name,
    project: project.id,
    target: 'production',
    files: entries.map(({ file, sha, size }) => ({ file, sha, size })),
    projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null },
  };
  let uploaded = 0;
  let created = await call('POST', '/v13/deployments?skipAutoDetectionConfirmation=1', body);
  if (created.body.error?.code === 'missing_files') {
    const missing = new Set<string>(created.body.error.missing ?? []);
    const toSend = entries.filter(
      (entry, i) => missing.has(entry.sha) && entries.findIndex((e) => e.sha === entry.sha) === i,
    );
    for (const entry of toSend) {
      const sent = await call('POST', '/v2/files', entry.bytes, {
        'Content-Type': 'application/octet-stream',
        'x-vercel-digest': entry.sha,
        'Content-Length': String(entry.size),
      });
      if (sent.status >= 300) throw fail(`could not upload ${entry.file}`, sent);
      uploaded += 1;
      await options.onProgress?.({ phase: 'upload', done: uploaded, total: toSend.length, path: entry.file });
    }
    created = await call('POST', '/v13/deployments?skipAutoDetectionConfirmation=1', body);
  }
  if (created.status >= 300) throw fail('could not create the deployment', created);

  const id = String(created.body.id);
  const deadline = Date.now() + (options.timeoutMs ?? 10 * 60_000);
  let state = String(created.body.readyState ?? '');
  while (state !== 'READY') {
    if (state === 'ERROR' || state === 'CANCELED')
      throw new DeployError('vercel', `Vercel: the deployment ended with ${state} (see the Vercel dashboard).`);
    if (Date.now() > deadline) throw new DeployError('timeout', 'Vercel: the deployment is taking too long.');
    await new Promise((r) => setTimeout(r, options.pollMs ?? 3000));
    const status = await call('GET', `/v13/deployments/${encodeURIComponent(id)}`);
    if (status.status >= 300) throw fail('could not read the deployment', status);
    state = String(status.body.readyState ?? '');
  }
  return { deploymentId: id, url: `https://${String(created.body.url ?? '')}`, uploaded };
}
