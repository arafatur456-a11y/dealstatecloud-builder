/**
 * Listings and project units saved in WordPress reach the ERP through the livix-saas plugin, unmodified, in the
 * platform's record format. Needs the test WordPress running (scripts/wordpress-test.sh) and a plugin folder:
 * the real livix-saas locally, or the contract stand-in (wordpress/dealstate-theme/tests/livix-standin) in CI.
 *
 *   npx tsx scripts/wp-erp-test.ts <plugin folder> [design...]
 *
 * For each design: imports its demo content (tests/content-roundtrip.php), runs the plugin's queue until it is
 * empty, and checks that the mock ERP's property store holds exactly the theme's records. Then edits the content
 * (tests/erp-edits.php: a unit sold, a unit removed, a project renamed, a listing trashed, a price changed) and
 * checks again.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, mkdirSync, rmSync, symlinkSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { startMockErp } from '../tools/mock-erp/src/index';

const root = resolve(import.meta.dirname, '..');
const wpDir = join(root, '.tmp/wordpress');
const core = join(wpDir, 'core');
const theme = 'wordpress/dealstate-theme';
const [pluginArg, ...designArgs] = process.argv.slice(2);
if (!pluginArg) throw new Error('usage: wp-erp-test.ts <plugin folder> [design...]');
const plugin = resolve(pluginArg);
const designs = designArgs.length ? designArgs : ['agent-noir', 'dev-skyline'];

// Asynchronous: the mock ERP runs in this process and must answer while WordPress sends to it.
const run = promisify(execFile);
const wp = async (...args: string[]) =>
  (await run(join(wpDir, 'wp'), args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

const SITE = 'wp-theme-test';
const SECRET = 'theme-test-secret-0123456789abcdef';
const erp = await startMockErp();
let failed = 0;
try {
  await fetch(`${erp.url}/__mock/sites`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: SITE, secret: SECRET }),
  });

  // The plugin as a site owner installs it; the mock ERP on 127.0.0.1 allowed as an outside address.
  const link = join(core, 'wp-content/plugins/livix-saas');
  rmSync(link, { force: true, recursive: false });
  symlinkSync(plugin, link);
  mkdirSync(join(core, 'wp-content/mu-plugins'), { recursive: true });
  writeFileSync(
    join(core, 'wp-content/mu-plugins/dsb-test-local-erp.php'),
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

  const flush = async () => {
    for (let i = 0; i < 50; i++) {
      const left = Number(
        await wp(
          'eval',
          'livix_saas_erp_push_flush(); $q = (array) get_option( LIVIX_ERP_PUSH_QUEUE, array() ); $s = (array) get_option( LIVIX_ERP_PUSH_STATUS, array() ); if ( $q && empty( $s["ok"] ) ) { echo "error:" . wp_json_encode( $s ); } else { echo count( $q ); }',
        ),
      );
      if (Number.isNaN(left))
        throw new Error('push failed: ' + (await wp('option', 'get', 'livix_saas_erp_push_status', '--format=json')));
      if (left === 0) return;
    }
    throw new Error('the queue did not empty');
  };

  // What the ERP should hold: the theme's record of every public property post.
  const expected = async () =>
    JSON.parse(
      await wp(
        'eval',
        '$o = array(); foreach ( get_posts( array( "post_type" => "property", "post_status" => "publish", "posts_per_page" => -1 ) ) as $p ) { $o[] = livix_saas_erp_property_record( $p ); } echo wp_json_encode( $o );',
      ),
    ) as Record<string, unknown>[];

  const compare = async (label: string) => {
    const want = await expected();
    const held = erp.state.properties.get(SITE) ?? new Map();
    const problems: string[] = [];
    if (held.size !== want.length) problems.push(`ERP holds ${held.size} properties, WordPress has ${want.length}`);
    for (const record of want) {
      const stored = held.get(Number(record.property_id)) as Record<string, unknown> | undefined;
      if (!stored) {
        problems.push(`missing ${record.property_id} ${record.property_title}`);
        continue;
      }
      for (const [key, value] of Object.entries(stored)) {
        if (key === 'updated_at') continue; // the ERP's own
        if (JSON.stringify(value) !== JSON.stringify(record[key])) {
          problems.push(
            `${record.property_id}.${key}: ERP ${JSON.stringify(value)}, theme ${JSON.stringify(record[key])}`,
          );
        }
      }
      if (!String(stored.status).includes(' · ') || !String(stored.city).includes(' · ')) {
        problems.push(`${record.property_id}: not bilingual: ${stored.status} / ${stored.city}`);
      }
    }
    if (problems.length) {
      failed++;
      console.error(`✗ ${label}: ${problems.length} problem(s)\n  ${problems.slice(0, 8).join('\n  ')}`);
    } else {
      console.log(`✓ ${label}: the ERP holds the ${want.length} properties`);
    }
    return want;
  };

  const out = mkdtempSync(join(tmpdir(), 'dsb-erp-'));
  for (const design of designs) {
    await wp('eval-file', `${theme}/tests/content-roundtrip.php`, design, join(out, `${design}.json`));
    await flush();
    const before = await compare(`${design} imported`);
    await wp('eval-file', `${theme}/tests/erp-edits.php`);
    await flush();
    const after = await compare(`${design} edited`);
    // The edits must have reached the ERP as changes, not only as a matching count.
    const held = erp.state.properties.get(SITE) ?? new Map();
    const gone = before.filter((r) => !after.some((a) => a.property_id === r.property_id));
    if (gone.length === 0 || gone.some((r) => held.has(Number(r.property_id)))) {
      failed++;
      console.error(`✗ ${design}: removed properties still in the ERP or none removed`);
    }
    const sold = [...held.values()].filter((p) => String(p.status).includes('Sold · مباع'));
    if (design.startsWith('dev-') && sold.length === 0) {
      failed++;
      console.error(`✗ ${design}: the sold unit did not reach the ERP`);
    }
  }
  rmSync(out, { recursive: true, force: true });
  const pushes = erp.state.pushes;
  console.log(`${pushes.length} pushes, ${pushes.filter((p) => p.status >= 300).length} refused`);
  if (pushes.some((p) => p.status >= 300 && p.status !== 409)) failed++;
} finally {
  await erp.close();
  await wp('plugin', 'deactivate', 'livix-saas', '--quiet');
  rmSync(join(core, 'wp-content/plugins/livix-saas'), { force: true });
  if (existsSync(join(core, 'wp-content/mu-plugins/dsb-test-local-erp.php')))
    rmSync(join(core, 'wp-content/mu-plugins/dsb-test-local-erp.php'));
}
process.exit(failed ? 1 : 0);
