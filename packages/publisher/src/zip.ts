import { zipSync, type Zippable } from 'fflate';

export interface ZipEntry {
  path: string;
  content: string | Uint8Array;
}

/** Fixed time for every entry, so the same site always gives the same ZIP bytes. */
const MTIME = new Date('2026-01-01T00:00:00Z');
const STORED = /\.(woff2|png|jpe?g|webp|avif|gif|zip|pdf|mp4)$/i;

/** A ZIP of the files, in path order; already-compressed formats are stored as they are. */
export function zipFiles(files: ZipEntry[]): Uint8Array {
  const tree: Zippable = {};
  const encoder = new TextEncoder();
  for (const file of [...files].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const data = typeof file.content === 'string' ? encoder.encode(file.content) : new Uint8Array(file.content);
    tree[file.path] = [data, { level: STORED.test(file.path) ? 0 : 9, mtime: MTIME }];
  }
  return zipSync(tree);
}
