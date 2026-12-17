/**
 * GET: the publish status (settings, last job, connection). POST { full?, rotateKey? } starts a publish;
 * { resume: true } goes on with a job that paused (its time ran out). The job runs after the response
 * (after()); the page follows it with GET.
 */
import { after, type NextRequest } from 'next/server';
import { json, ownedSite, readJson } from '../../../../../lib/api';
import { getDb } from '../../../../../lib/db/index';
import { jobView, latestJob, publishStatus, runPublish, startPublish } from '../../../../../lib/publish';

export const runtime = 'nodejs';
// The upload stops a minute before this and pauses; the page (or the scheduled job) resumes it.
export const maxDuration = 300;
const BUDGET_MS = 240_000;

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId);
  if (owned.error) return owned.error;
  return json(await publishStatus(getDb(), siteId));
}

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'publish', max: 60, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const read = await readJson(request, 1024);
  if (read.error) return read.error;
  const db = getDb();
  let jobId: string;
  if (read.body.resume === true) {
    const last = await latestJob(db, siteId);
    if (!last || jobView(last).status !== 'paused') return json({ error: 'nothing-to-resume' }, 409);
    jobId = last.id;
  } else {
    const started = await startPublish(db, owned.site, {
      full: read.body.full === true,
      rotateKey: read.body.rotateKey === true,
    });
    if (!started.ok) return json({ error: started.code }, started.code === 'busy' ? 409 : 422);
    jobId = started.job.id;
  }
  const deadline = Date.now() + BUDGET_MS;
  after(() => runPublish(getDb(), jobId, { deadline }).then(() => undefined));
  return json(await publishStatus(db, siteId), 202);
}
