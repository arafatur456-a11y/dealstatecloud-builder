/** Asks a published site's bridge how it is: {domain}/wp-json/livix-saas/v1/health. */

export interface BridgeHealth {
  /** The bridge answered and is configured with a key and a working store. */
  ok: boolean;
  status: number;
  /** unreachable: no answer; missing: no bridge at that address (404, or not JSON); redirect: the address moves. */
  problem?: 'unreachable' | 'missing' | 'redirect' | 'unconfigured';
  pluginVersion?: string;
  /** The bridge knows the ERP's address. */
  erp?: boolean;
  storage?: string;
  connectedAt?: string | null;
  queue?: { pending: number; failed?: number; sent?: number };
  lastPush?: { at: string; ok: boolean; code: string } | null;
  /**
   * The server hands out erp-bridge/config.php as text (PHP does not run there and nothing denies the folder,
   * e.g. nginx without the site's server block): the site's key is public and must be replaced.
   */
  exposed?: boolean;
}

/** Whether the bridge's config.php is served as a file instead of being refused or run. */
export async function configExposed(
  url: string,
  options: { fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<boolean> {
  try {
    const response = await (options.fetch ?? fetch)(`${url.replace(/\/+$/, '')}/erp-bridge/config.php`, {
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
    if (response.status !== 200) return false;
    const body = await response.text();
    return body.includes('<?php') || /'secret'\s*=>/.test(body);
  } catch {
    return false;
  }
}

export async function checkHealth(
  url: string,
  options: { fetch?: typeof fetch; timeoutMs?: number } = {},
): Promise<BridgeHealth> {
  const doFetch = options.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(`${url.replace(/\/+$/, '')}/wp-json/livix-saas/v1/health`, {
      headers: { Accept: 'application/json', 'User-Agent': 'dsb-platform/1.0 (health)' },
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
    });
  } catch {
    return { ok: false, status: 0, problem: 'unreachable' };
  }
  if (response.status >= 300 && response.status < 400)
    return { ok: false, status: response.status, problem: 'redirect' };
  const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body.configured !== 'boolean') return { ok: false, status: response.status, problem: 'missing' };
  const exposed = await configExposed(url, options);
  return {
    ...(exposed ? { exposed } : {}),
    ok: response.ok && body.success === true && !exposed,
    status: response.status,
    problem: body.success === true ? undefined : 'unconfigured',
    pluginVersion: typeof body.plugin_version === 'string' ? body.plugin_version : undefined,
    erp: Boolean(body.erp),
    storage: typeof body.storage === 'string' ? body.storage : undefined,
    connectedAt: typeof body.connected_at === 'string' ? body.connected_at : null,
    queue: body.queue && typeof body.queue === 'object' ? (body.queue as BridgeHealth['queue']) : undefined,
    lastPush: (body.last_push as BridgeHealth['lastPush']) ?? null,
  };
}
