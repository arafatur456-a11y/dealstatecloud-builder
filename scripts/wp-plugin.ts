/**
 * The livix-saas plugin in the test WordPress (scripts/wordpress-test.sh), connected to an in-process mock ERP:
 * the real plugin locally, or the contract stand-in (wordpress/dealstate-theme/tests/livix-standin) in CI.
 * Used by wp-erp-test.ts (listings and units) and wp-lead-test.ts (leads).
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { startMockErp } from '../tools/mock-erp/src/index';

export const root = resolve(import.meta.dirname, '..');
const wpDir = join(root, '.tmp/wordpress');
const core = join(wpDir, 'core');
export const SITE = 'wp-theme-test';
const SECRET = 'theme-test-secret-0123456789abcdef';

// Asynchronous: the mock ERP runs in this process and must answer while WordPress sends to it.
const run = promisify(execFile);
export const wp = async (...args: string[]) =>
  (await run(join(wpDir, 'wp'), args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

export async function withPlugin<T>(
  pluginDir: string,
  body: (erp: Awaited<ReturnType<typeof startMockErp>>, flush: () => Promise<void>) => Promise<T>,
): Promise<T> {
  const plugin = resolve(pluginDir);
  const erp = await startMockErp();
  const link = join(core, 'wp-content/plugins/livix-saas');
  const mu = join(core, 'wp-content/mu-plugins/dsb-test-local-erp.php');
  try {
    await fetch(`${erp.url}/__mock/sites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: SITE, secret: SECRET }),
    });
    // The plugin as a site owner installs it; the mock ERP on 127.0.0.1 allowed as an outside address.
    rmSync(link, { force: true, recursive: false });
    symlinkSync(plugin, link);
    mkdirSync(join(core, 'wp-content/mu-plugins'), { recursive: true });
    writeFileSync(
      mu,
      [
        '<?php',
        '// Test only: lets WordPress send to the mock ERP on 127.0.0.1 and its port.',
        "add_filter( 'http_request_host_is_external', static function ( $external, $host ) { return '127.0.0.1' === $host ? true : $external; }, 10, 2 );",
        `add_filter( 'http_allowed_safe_ports', static function ( $ports ) { $ports[] = ${new URL(erp.url).port}; return $ports; } );`,
        '',
      ].join('\n'),
    );
    await wp('config', 'set', 'DISABLE_WP_CRON', 'true', '--raw', '--quiet');
    await wp('plugin', 'activate', 'livix-saas', '--quiet');
    await wp(
      'option',
      'update',
      'livix_saas_settings',
      JSON.stringify({ frontend_url: erp.url, internal_secret: SECRET, erp_site_id: SITE, erp_push: '1' }),
      '--format=json',
    );

    // Runs the plugin's queue until it is empty (the plugin's own cron is off, so the test decides when).
    const flush = async () => {
      for (let i = 0; i < 50; i++) {
        const left = Number(
          await wp(
            'eval',
            'delete_transient( "livix_saas_erp_push_lock" ); livix_saas_erp_push_flush(); $q = (array) get_option( LIVIX_ERP_PUSH_QUEUE, array() ); $s = (array) get_option( LIVIX_ERP_PUSH_STATUS, array() ); if ( $q && empty( $s["ok"] ) ) { echo "error:" . wp_json_encode( $s ); } else { echo count( $q ); }',
          ),
        );
        if (Number.isNaN(left))
          throw new Error('push failed: ' + (await wp('option', 'get', 'livix_saas_erp_push_status', '--format=json')));
        if (left === 0) return;
      }
      throw new Error('the queue did not empty');
    };
    return await body(erp, flush);
  } finally {
    await erp.close();
    await wp('plugin', 'deactivate', 'livix-saas', '--quiet').catch(() => '');
    rmSync(link, { force: true });
    if (existsSync(mu)) rmSync(mu);
  }
}
