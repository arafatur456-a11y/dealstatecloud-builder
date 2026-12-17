/** What the content routes share: the answer to a save, and sending the ERP changes after it. */
import 'server-only';
import { after } from 'next/server';
import { json } from './api';
import type { ContentResult } from './content';
import { getDb } from './db/index';
import { flushOutbox } from './erp-sync';

/** Projects carry up to 2000 units. */
export const MAX_CONTENT_BODY = 3 * 1024 * 1024;
export const SAVE_LIMIT = { name: 'content', max: 1500, windowMs: 3_600_000 };

export function contentResponse(siteId: string, result: ContentResult, created = false) {
  if (result.ok) {
    // Sent once the answer is out; what fails stays in the outbox for the next try.
    if (result.erpChanges > 0) after(() => flushOutbox(getDb(), siteId).catch(() => undefined));
    return json(result, created ? 201 : 200);
  }
  if (result.reason === 'conflict') return json(result, 409);
  if (result.reason === 'not-found') return json(result, 404);
  return json(result, 422);
}
