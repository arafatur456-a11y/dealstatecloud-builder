/**
 * @dsb/publisher: builds a site's export (pages + ERP bridge + host settings) as files or a ZIP (M4), and
 * deploys it (M8).
 */
export { buildExport, connectToErp, erpConnectLink, ExportError } from './export';
export type { ConnectDetails, ExportFile, ExportOptions, ExportResult, SiteIdentity } from './export';
export { hostFiles, vercelConfig, VERCEL_PHP_RUNTIME, type Host, type HostFile, type VercelConfig } from './hosts';
export { zipFiles, type ZipEntry } from './zip';

export type DeployMethod = 'zip' | 'ftp' | 'sftp' | 'vercel';

/** Default port for each remote file-transfer method. */
export function defaultPort(method: 'ftp' | 'sftp'): number {
  return method === 'sftp' ? 22 : 21;
}
