import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { templateManifestSchema, type TemplateManifest } from '../src/index';

const root = join(import.meta.dirname, '..');

export function readJson<T = unknown>(path: string): T {
  return JSON.parse(readFileSync(join(root, path), 'utf8')) as T;
}

export type Bundle = { config: Record<string, any>; content: Record<string, any> };

export const sample = (kind: 'developer' | 'agent'): Bundle => readJson<Bundle>(`samples/${kind}.site.json`);
export const rawManifest = (kind: 'developer' | 'agent'): Record<string, any> =>
  readJson(`test/fixtures/manifest.${kind}.json`);
export const manifest = (kind: 'developer' | 'agent'): TemplateManifest =>
  templateManifestSchema.parse(rawManifest(kind));

/** Problem paths, for compact assertions. */
export const paths = (problems: { path: string }[]) => problems.map((p) => p.path);
/** Problem codes, for compact assertions. */
export const codes = (problems: { code: string }[]) => problems.map((p) => p.code);
