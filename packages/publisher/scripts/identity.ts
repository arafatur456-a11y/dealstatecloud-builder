/**
 * Local stand-in for the platform's site records (M5): one JSON file per site under .dsb/sites/ (git-ignored)
 * keeps the ERP key and site uid across exports. The ERP refuses a second site with the same id but a new uid.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newSecret, newSiteUid } from '@dsb/bridge';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export interface SiteRecord {
  siteId: string;
  secret: string;
  siteUid: string;
  /** Shown in the ERP's website list. */
  name: string;
  domain: string;
  erpUrl: string;
  host: 'apache' | 'vercel';
}

const recordPath = (siteId: string) => join(repoRoot, '.dsb', 'sites', `${siteId}.json`);

export function readRecord(siteId: string): SiteRecord | null {
  const path = recordPath(siteId);
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as SiteRecord) : null;
}

export function saveRecord(record: SiteRecord): string {
  const path = recordPath(record.siteId);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(record, null, 2)}\n`, { mode: 0o600 });
  return path;
}

export function recordFor(
  siteId: string,
  changes: Omit<SiteRecord, 'siteId' | 'secret' | 'siteUid' | 'name'>,
): SiteRecord {
  const existing = readRecord(siteId);
  return {
    siteId,
    secret: existing?.secret ?? newSecret(),
    siteUid: existing?.siteUid ?? newSiteUid(),
    name: existing?.name ?? '',
    ...changes,
  };
}

export function option(args: string[], name: string): string | undefined {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
}
