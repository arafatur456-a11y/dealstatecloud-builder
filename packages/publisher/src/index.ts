/**
 * @dsb/publisher: builds a site's export (pages + ERP bridge + host settings) as files or a ZIP (M4), and
 * deploys it by FTP/FTPS, SFTP or the Vercel API, uploading only what changed (M8).
 */
export { buildExport, connectToErp, erpConnectLink, ExportError, viewSignature } from './export';
export type { ConnectDetails, ExportFile, ExportOptions, ExportResult, SiteIdentity } from './export';
export {
  contentSecurityPolicy,
  hostFiles,
  inlineScriptHashes,
  vercelConfig,
  VERCEL_PHP_RUNTIME,
  type Host,
  type HostFile,
  type VercelConfig,
} from './hosts';
export { nginxConfig, type NginxOptions } from './nginx';
export { zipFiles, type ZipEntry } from './zip';
export { templatesForPhp, standaloneTagsPerLine, inlinePartials } from './theme';
export { manifestOf, planDeploy, safeRemotePath, sha256, type DeployPlan, type Manifest } from './deploy/plan';
export {
  DeployError,
  syncFiles,
  type DeployErrorCode,
  type RemoteFiles,
  type SyncOptions,
  type SyncProgress,
  type SyncResult,
} from './deploy/remote';
export { openFtp, testFtp, type ConnectionReport, type FtpSettings } from './deploy/ftp';
export { openSftp, testSftp, type SftpSettings } from './deploy/sftp';
export {
  testVercel,
  vercelDeploy,
  vercelProject,
  VERCEL_PROJECT_PATTERN,
  type VercelDeployResult,
  type VercelProject,
  type VercelSettings,
} from './deploy/vercel';
export { checkHealth, configExposed, type BridgeHealth } from './deploy/health';

export type DeployMethod = 'zip' | 'ftp' | 'sftp' | 'vercel';

/** Default port for each remote file-transfer method. */
export function defaultPort(method: 'ftp' | 'sftp'): number {
  return method === 'sftp' ? 22 : 21;
}
