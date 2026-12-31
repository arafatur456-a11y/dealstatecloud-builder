/**
 * POST from a published site's bridge (packages/bridge-php/php/lib/platform.php): copies of its enquiries, for the
 * owner's dashboard. Signed with the site's key, like the ERP push; nothing unsigned is stored.
 */
import { timingSafeEqual } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { after, type NextRequest } from 'next/server';
import { json } from '../../../../lib/api';
import { decryptSecret } from '../../../../lib/crypto';
import { receiveLeads, type SentLead } from '../../../../lib/dashboard/store';
import { notify } from '../../../../lib/dashboard/webhooks';
import { getDb } from '../../../../lib/db/index';
import { sites } from '../../../../lib/db/schema';
import { signPush } from '../../../../lib/erp-sync';
import { hit } from '../../../../lib/rate-limit';

export const runtime = 'nodejs';
const MAX_BODY = 2 * 1024 * 1024;
const MAX_AGE_S = 300;

export async function POST(request: NextRequest) {
  const erpId = request.headers.get('x-livix-site') ?? '';
  const timestamp = request.headers.get('x-livix-timestamp') ?? '';
  const signature = Buffer.from(request.headers.get('x-livix-signature') ?? '');
  if (!/^[a-z0-9][a-z0-9-]{0,31}$/.test(erpId) || !/^\d{10}$/.test(timestamp))
    return json({ code: 'bad_signature' }, 401);
  const body = await request.text();
  if (body.length > MAX_BODY) return json({ code: 'too_large' }, 413);
  const db = getDb();
  const [site] = await db
    .select({ id: sites.id, uid: sites.siteUid, secretEnc: sites.secretEnc })
    .from(sites)
    .where(eq(sites.erpSiteId, erpId));
  const expected = site ? Buffer.from(signPush(decryptSecret(site.secretEnc), timestamp, body)) : Buffer.alloc(0);
  const fresh = Math.abs(Date.now() / 1000 - Number(timestamp)) <= MAX_AGE_S;
  if (!site || !fresh || signature.length !== expected.length || !timingSafeEqual(signature, expected))
    return json({ code: 'bad_signature' }, 401);
  if (!(await hit(db, `leads-in:${site.id}`, 600, 3_600_000))) return json({ code: 'rate_limited' }, 429);

  let sent: SentLead[];
  try {
    const data = JSON.parse(body) as { site_uid?: unknown; leads?: unknown };
    if (data.site_uid !== site.uid || !Array.isArray(data.leads)) return json({ code: 'invalid' }, 422);
    sent = data.leads
      .slice(0, 50)
      .filter((l): l is SentLead => Number.isInteger(l?.id) && Boolean(l.lead) && typeof l.lead === 'object');
  } catch {
    return json({ code: 'invalid' }, 422);
  }
  const added = await receiveLeads(db, site.id, sent);
  if (added.length)
    after(async () => {
      for (const lead of added) await notify(db, site.id, 'lead.created', lead);
    });
  return json({ success: true, received: added.length });
}
