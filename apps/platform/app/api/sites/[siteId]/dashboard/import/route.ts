/**
 * POST (the file as the body) ?format=…: csv and wordpress add or update listings; elementor replaces the sections of
 * ?page=…; backup puts the site's pages and content back. Everything is checked first: a file with a mistake
 * changes nothing.
 */
import type { SiteConfig, SiteContent } from '@dsb/schema';
import type { NextRequest } from 'next/server';
import { json, ownedSite } from '../../../../../../lib/api';
import { keepLockedParts } from '../../../../../../lib/builder-model';
import { templateManifest } from '../../../../../../lib/builder';
import { apply, type ContentResult } from '../../../../../../lib/content';
import { contentResponse } from '../../../../../../lib/content-api';
import { importProperties } from '../../../../../../lib/dashboard/content-ops';
import {
  BACKUP_KIND,
  knownRefs,
  propertiesFromCsv,
  propertiesFromWxr,
  sectionsFromElementor,
} from '../../../../../../lib/dashboard/transfer';
import { getDb } from '../../../../../../lib/db/index';

export const runtime = 'nodejs';
const MAX_BODY = 4 * 1024 * 1024;
const bad = (code: string) => json({ ok: false, code }, 422);

export async function POST(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, {
    write: true,
    limit: { name: 'import', max: 60, windowMs: 3_600_000 },
  });
  if (owned.error) return owned.error;
  const { site } = owned;
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return bad('too-large');
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY) return bad('too-large');
  const format = request.nextUrl.searchParams.get('format');
  const db = getDb();

  if (format === 'csv' || format === 'wordpress') {
    const rows = format === 'csv' ? propertiesFromCsv(text) : propertiesFromWxr(text);
    if (!rows) return bad('columns');
    if (!rows.length) return bad('empty');
    if (rows.length > 2000) return bad('too-many');
    return contentResponse(siteId, await importProperties(db, site, knownRefs(rows, site.content as SiteContent)));
  }

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return bad('json');
  }
  if (format === 'elementor') {
    const page = request.nextUrl.searchParams.get('page') ?? '';
    const { sections, skipped } = sectionsFromElementor(data, templateManifest(site.templateId));
    if (!sections.length) return bad('no-widgets');
    const result: ContentResult = await apply(db, site, (content, config) => {
      const pages = config.pages as Record<string, SiteConfig['pages']['home']>;
      const old = pages[page];
      if (!old) return { ok: false, reason: 'not-found' };
      // Elementor does not carry the look set in the visual builder: a section that stays keeps its own.
      const styles = new Map(old.sections.map((s) => [`${s.uid}:${s.type}`, s]));
      const next = sections.map((s) => {
        const before = styles.get(`${s.uid}:${s.type}`);
        return {
          ...s,
          ...(before?.style ? { style: before.style } : {}),
          ...(before?.elements ? { elements: before.elements } : {}),
        };
      });
      return {
        content,
        config: { ...config, pages: { ...config.pages, [page]: { ...old, sections: next } } },
        key: String(sections.length),
        prefix: null,
      };
    });
    return result.ok ? json({ ...result, skipped }) : contentResponse(siteId, result);
  }
  if (format === 'backup') {
    if (data.kind !== BACKUP_KIND || !data.config || !data.content) return bad('not-backup');
    const saved = data.config as SiteConfig;
    if (saved.site?.template?.id !== site.templateId) return bad('other-design');
    return contentResponse(
      siteId,
      await apply(db, site, (_content, config) => ({
        content: data.content as SiteContent,
        config: keepLockedParts(saved, config),
        key: 'backup',
        prefix: null,
      })),
    );
  }
  return json({ error: 'format' }, 400);
}
