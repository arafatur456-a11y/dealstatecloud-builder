/** Server side of the builder: saving a site's config and its media library. */
import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import { loadBuilderTemplate, type LoadedTemplate } from '@dsb/renderer';
import { validateSite, type Problem, type SiteConfig, type TemplateManifest } from '@dsb/schema';
import { keepLockedParts, mediaRefs } from './builder-model';
import type { Db } from './db/index';
import { siteDesigns, siteMedia, sites } from './db/schema';
import {
  isMediaPath,
  MAX_SITE_BYTES,
  MAX_SITE_FILES,
  MAX_UPLOAD_BYTES,
  MEDIA_MIME,
  sniffUpload,
  uploadPath,
} from './media';
import type { SiteRow } from './sites';
import { starterMediaRoot } from './templates';

const templates = new Map<string, LoadedTemplate>();

/** A design with the builder's widgets, as every customer site is edited, previewed and published. */
export function siteTemplate(templateId: string): LoadedTemplate {
  const hit = templates.get(templateId);
  if (hit) return hit;
  const template = loadBuilderTemplate(templateId);
  // Designs change only with a new deployment; reloaded in development to see edits.
  if (process.env.NODE_ENV === 'production') templates.set(templateId, template);
  return template;
}

export const templateManifest = (templateId: string): TemplateManifest => siteTemplate(templateId).manifest;

export type SaveResult =
  | { ok: true; revision: number; updatedAt: string }
  | { ok: false; reason: 'invalid'; problems: Problem[] }
  | { ok: false; reason: 'conflict'; revision: number };

/**
 * Stores a new config if it is a valid draft and the site is still at `revision` (another tab or device may
 * have saved meanwhile). The site's identity, domain and ERP status are kept from the stored config.
 */
export async function saveConfig(db: Db, site: SiteRow, revision: number, input: unknown): Promise<SaveResult> {
  if (revision !== site.revision) return { ok: false, reason: 'conflict', revision: site.revision };
  const stored = site.config as SiteConfig;
  const candidate =
    input && typeof input === 'object' ? keepLockedParts(input as SiteConfig, stored) : (input as SiteConfig);
  const checked = validateSite(
    { config: candidate, content: site.content },
    templateManifest(site.templateId),
    'draft',
  );
  if (!checked.ok) return { ok: false, reason: 'invalid', problems: checked.problems };

  const config = checked.value.config;
  const now = new Date();
  const [result] = (await db
    .update(sites)
    .set({ config, name: config.brand.name.en || config.brand.name.ar, revision: revision + 1, updatedAt: now })
    .where(and(eq(sites.id, site.id), eq(sites.ownerId, site.ownerId), eq(sites.revision, revision)))) as unknown as [
    { affectedRows: number },
  ];
  if (result.affectedRows === 0) {
    const [current] = await db.select({ revision: sites.revision }).from(sites).where(eq(sites.id, site.id));
    return { ok: false, reason: 'conflict', revision: current?.revision ?? revision };
  }
  return { ok: true, revision: revision + 1, updatedAt: now.toISOString() };
}

export interface MediaItem {
  path: string;
  size: number;
  /** "site": uploaded or generated for this site; "design": the design's sample images. */
  source: 'site' | 'design';
}

export function designMedia(templateId: string): MediaItem[] {
  const root = starterMediaRoot(templateId);
  const dir = join(root, 'media');
  if (!existsSync(dir)) return [];
  const out: MediaItem[] = [];
  const walk = (folder: string) => {
    for (const name of readdirSync(folder)) {
      const full = join(folder, name);
      const stat = statSync(full);
      if (stat.isDirectory()) walk(full);
      else if (/\.(jpe?g|png|webp|gif|avif|svg|pdf)$/i.test(name))
        out.push({ path: relative(root, full).split('\\').join('/'), size: stat.size, source: 'design' });
    }
  };
  walk(dir);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

export async function listMedia(db: Db, siteId: string, templateId: string): Promise<MediaItem[]> {
  const rows = await db
    .select({ path: siteMedia.path, size: sql<number>`LENGTH(${siteMedia.bytes})`, createdAt: siteMedia.createdAt })
    .from(siteMedia)
    .where(eq(siteMedia.siteId, siteId))
    .orderBy(sql`${siteMedia.createdAt} DESC`);
  const own: MediaItem[] = rows.map((r) => ({ path: r.path, size: Number(r.size), source: 'site' }));
  const ownPaths = new Set(own.map((m) => m.path));
  return [...own, ...designMedia(templateId).filter((m) => !ownPaths.has(m.path))];
}

export type UploadResult = { ok: true; item: MediaItem } | { ok: false; code: 'type' | 'size' | 'quota' };

export async function addMedia(db: Db, siteId: string, fileName: string, bytes: Uint8Array): Promise<UploadResult> {
  if (bytes.length > MAX_UPLOAD_BYTES) return { ok: false, code: 'size' };
  const ext = sniffUpload(bytes);
  if (!ext) return { ok: false, code: 'type' };
  const [usage] = await db
    .select({ files: sql<number>`COUNT(*)`, bytes: sql<number>`COALESCE(SUM(LENGTH(${siteMedia.bytes})), 0)` })
    .from(siteMedia)
    .where(eq(siteMedia.siteId, siteId));
  if (Number(usage?.files ?? 0) >= MAX_SITE_FILES || Number(usage?.bytes ?? 0) + bytes.length > MAX_SITE_BYTES)
    return { ok: false, code: 'quota' };
  const path = uploadPath(fileName, ext, randomBytes(4).toString('hex'));
  await db.insert(siteMedia).values({
    siteId,
    path,
    mime: MEDIA_MIME[ext]!,
    bytes: Buffer.from(bytes),
    createdAt: new Date(),
  });
  return { ok: true, item: { path, size: bytes.length, source: 'site' } };
}

export type DeleteResult = 'deleted' | 'in-use' | 'not-found';

/** Removes one of the site's own files, unless the config or the content still uses it. */
export async function deleteMedia(db: Db, site: SiteRow, path: string): Promise<DeleteResult> {
  if (!isMediaPath(path)) return 'not-found';
  if (mediaRefs(site.config).has(path) || mediaRefs(site.content).has(path)) return 'in-use';
  // Versions kept from other designs may come back.
  const kept = await db.select({ config: siteDesigns.config }).from(siteDesigns).where(eq(siteDesigns.siteId, site.id));
  if (kept.some((design) => mediaRefs(design.config).has(path))) return 'in-use';
  const [result] = (await db
    .delete(siteMedia)
    .where(and(eq(siteMedia.siteId, site.id), eq(siteMedia.path, path)))) as unknown as [{ affectedRows: number }];
  return result.affectedRows > 0 ? 'deleted' : 'not-found';
}

/** One media file of a site: its own copy, else the design's sample file. */
export async function readMediaFile(
  db: Db,
  siteId: string,
  templateId: string,
  path: string,
): Promise<{ bytes: Buffer; mime: string } | null> {
  if (!isMediaPath(path)) return null;
  const [row] = await db
    .select({ bytes: siteMedia.bytes, mime: siteMedia.mime })
    .from(siteMedia)
    .where(and(eq(siteMedia.siteId, siteId), eq(siteMedia.path, path)))
    .limit(1);
  if (row) return { bytes: Buffer.from(row.bytes), mime: row.mime };
  const file = join(starterMediaRoot(templateId), path);
  if (!existsSync(file)) return null;
  const ext = path.split('.').pop()!.toLowerCase();
  return { bytes: readFileSync(file), mime: MEDIA_MIME[ext] ?? 'application/octet-stream' };
}
