/**
 * @dsb/publisher: ZIP export and one-click FTP/SFTP deploy (M4, M8).
 */
export type DeployMethod = 'zip' | 'ftp' | 'sftp';

/** Default port for each remote method. */
export function defaultPort(method: Exclude<DeployMethod, 'zip'>): number {
  return method === 'sftp' ? 22 : 21;
}
