import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { validateSite, type SiteConfig, type SiteContent } from '@dsb/schema';
import {
  bridgeFiles,
  bridgeRoot,
  newSecret,
  newSiteUid,
  VERCEL_SECRET_ENV,
  type BridgeConfig,
  type BridgeHost,
} from '../src/index';

export const SAMPLE = JSON.parse(
  readFileSync(join(bridgeRoot(), '..', 'templates', 'dev-skyline', 'demo', 'site.json'), 'utf8'),
) as { config: unknown; content: unknown };

export function demoSite(): { site: SiteConfig; content: SiteContent } {
  const result = validateSite(SAMPLE, null, 'draft');
  if (!result.ok) throw new Error(JSON.stringify(result.problems));
  return { site: result.value.config, content: result.value.content };
}

export async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

export interface RunningBridge {
  url: string;
  dir: string;
  config: BridgeConfig;
  stop(): void;
  fetch(path: string, init?: RequestInit): Promise<{ status: number; body: Record<string, any> }>;
  lead(
    fields: Record<string, unknown>,
    extra?: Record<string, unknown>,
  ): Promise<{ status: number; body: Record<string, any> }>;
}

/**
 * Writes erp-bridge/ for the demo site into a temp folder and serves it with PHP's built-in server.
 * host 'vercel' serves it the way the vercel-php runtime does: one PHP worker, api/erp-bridge.php as the
 * router for every request, the secret in the environment.
 */
export async function startBridge(
  erpUrl: string,
  overrides: Partial<BridgeConfig> = {},
  host: BridgeHost = 'apache',
): Promise<RunningBridge> {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const dir = mkdtempSync(join(tmpdir(), 'dsb-bridge-'));
  const config: BridgeConfig = {
    siteId: 'aurum',
    secret: newSecret(),
    siteUid: newSiteUid(),
    name: 'Aurum Developments',
    url,
    erpUrl,
    ...(host === 'vercel' ? { storageDir: join(tmpdir(), `dsb-vercel-${port}`) } : {}),
    ...overrides,
  };
  const { site, content } = demoSite();
  for (const file of bridgeFiles({ config, site, content, host })) {
    const target = join(dir, file.path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.content);
  }
  const router = host === 'vercel' ? join(dir, 'api', 'erp-bridge.php') : join(bridgeRoot(), 'dev', 'router.php');
  const php: ChildProcess = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', dir, router], {
    stdio: 'ignore',
    env:
      host === 'vercel'
        ? { ...process.env, [VERCEL_SECRET_ENV]: config.secret }
        : // Several workers, like a real host: the bridge keeps working after answering (delivering leads).
          { ...process.env, PHP_CLI_SERVER_WORKERS: '4' },
  });
  const call = async (path: string, init: RequestInit = {}) => {
    const response = await fetch(url + path, init);
    const text = await response.text();
    let body: Record<string, any> = {};
    try {
      body = JSON.parse(text);
    } catch {
      body = { text };
    }
    return { status: response.status, body };
  };
  for (let i = 0; i < 100; i += 1) {
    try {
      await fetch(`${url}/erp-bridge/index.php?route=health`);
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  return {
    url,
    dir,
    config,
    stop() {
      php.kill();
      rmSync(dir, { recursive: true, force: true });
      if (host === 'vercel' && config.storageDir) rmSync(config.storageDir, { recursive: true, force: true });
    },
    fetch: call,
    lead(fields, extra = {}) {
      return call('/erp-bridge/index.php?route=lead', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: url },
        body: JSON.stringify({
          form: 'register-interest',
          lang: 'en',
          page: '/en/projects/noor-heights/',
          fields,
          utm: { utm_source: 'google', utm_campaign: 'launch' },
          hp: '',
          elapsed_ms: 5000,
          ...extra,
        }),
      });
    },
  };
}

/** Waits until check() returns a value (the bridge delivers after answering the visitor). */
export async function eventually<T>(
  check: () => T | undefined | null | false | Promise<T | undefined | null | false>,
  ms = 8000,
): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((r) => setTimeout(r, 100));
  }
}
