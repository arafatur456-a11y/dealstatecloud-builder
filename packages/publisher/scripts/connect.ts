/**
 * Connects an exported, deployed site to the ERP and checks its bridge:
 *
 *   npm run connect -- <site-id> [--erp https://erp…]
 *
 * Calls the ERP's POST /api/sites/connect (what its /connect page does), which handshakes the site's bridge,
 * then reads the bridge's health (the handshake also lets leads queued before the connection go out).
 */
import { connectToErp } from '../src/index';
import { option, readRecord } from './identity';

const args = process.argv.slice(2);
const siteId = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--erp');
const record = siteId ? readRecord(siteId) : null;
if (!record) {
  console.error(`No site record for "${siteId ?? ''}". Run npm run export first.`);
  process.exit(1);
}
const erpUrl = (option(args, 'erp') ?? record.erpUrl ?? process.env.DSB_ERP_URL ?? '').replace(/\/+$/, '');
if (!erpUrl) {
  console.error('Give the ERP address with --erp https://…');
  process.exit(1);
}
if (record.erpUrl !== erpUrl)
  console.warn(
    `! The export was built with ERP "${record.erpUrl || '(none)'}"; leads go there until you export again.`,
  );

const health = async () => {
  const response = await fetch(`${record.domain}/wp-json/livix-saas/v1/health`, {
    signal: AbortSignal.timeout(20_000),
  });
  return (await response.json()) as Record<string, unknown>;
};

console.log(`Bridge before: ${JSON.stringify(await health())}`);
const result = await connectToErp(erpUrl, {
  id: record.siteId,
  name: record.name,
  url: record.domain,
  secret: record.secret,
}).catch((error: unknown) => ({ ok: false, status: 0, body: { message: String(error) } }));
console.log(`${result.ok ? '✓' : '✗'} ERP connect: ${result.status} ${JSON.stringify(result.body)}`);
if (!result.ok) process.exit(1);
console.log(`Bridge after:  ${JSON.stringify(await health())}`);
