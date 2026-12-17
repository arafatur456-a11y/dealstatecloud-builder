/**
 * Incremental upload: each deploy remembers the hash of every file it put on the server (the manifest).
 * The next deploy uploads only new or changed files and removes the ones the site no longer has.
 * Files the server keeps for itself (the bridge's storage/) are never in a manifest, so they are never touched.
 */
import { createHash } from 'node:crypto';
import type { ExportFile } from '../export';

/** Path → sha256 (hex) of what is on the server. */
export type Manifest = Record<string, string>;

export const fileBytes = (file: ExportFile): Buffer =>
  Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');

export const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export function manifestOf(files: ExportFile[]): Manifest {
  const manifest: Manifest = {};
  for (const file of files) manifest[file.path] = sha256(fileBytes(file));
  return manifest;
}

export interface DeployPlan {
  /** In upload order: assets and the bridge first, then pages, then the server settings (.htaccess). */
  upload: ExportFile[];
  remove: string[];
  unchanged: number;
  /** What will be on the server once the plan is done. */
  manifest: Manifest;
}

/** Later is safer: a page never links to an asset that is not there yet, and rewrites change last. */
function rank(path: string): number {
  const name = path.slice(path.lastIndexOf('/') + 1);
  if (name === '.htaccess') return path.includes('/') ? 2 : 3;
  if (name.endsWith('.html') || name === 'robots.txt' || name === 'sitemap.xml') return 1;
  return 0;
}

export function planDeploy(
  files: ExportFile[],
  previous: Manifest | null,
  options: { full?: boolean } = {},
): DeployPlan {
  const manifest = manifestOf(files);
  const before = options.full ? {} : (previous ?? {});
  const upload = files
    .filter((file) => before[file.path] !== manifest[file.path])
    .sort((a, b) => rank(a.path) - rank(b.path) || a.path.localeCompare(b.path));
  const remove = Object.keys(previous ?? {})
    .filter((path) => !(path in manifest))
    .sort();
  return { upload, remove, unchanged: files.length - upload.length, manifest };
}

/** Checks a path from a manifest before it is used on a server: relative, no "..", no odd characters. */
export function safeRemotePath(path: string): string {
  if (
    !/^[A-Za-z0-9._\-/]+$/.test(path) ||
    path.startsWith('/') ||
    path.split('/').some((p) => p === '' || p === '..' || p === '.')
  )
    throw new Error(`unsafe path: ${path}`);
  return path;
}
