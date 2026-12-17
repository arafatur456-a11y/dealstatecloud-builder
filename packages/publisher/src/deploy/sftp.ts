/** SFTP with ssh2: password or private key, and the server's host key pinned after the first connection. */
import { createHash, randomBytes } from 'node:crypto';
import { Client, type SFTPWrapper } from 'ssh2';
import { DeployError, joinRemote, networkError, type RemoteFiles } from './remote';
import type { ConnectionReport } from './ftp';

export interface SftpSettings {
  host: string;
  /** The address to connect to, already resolved and checked by the caller. */
  address?: string;
  port?: number;
  user: string;
  password?: string;
  privateKey?: string;
  passphrase?: string;
  root: string;
  /**
   * The server's host key fingerprint ("SHA256:…") from an earlier connection. When set, any other key is
   * refused; when empty, the key is accepted and reported back so it can be pinned.
   */
  hostKey?: string;
  timeoutMs?: number;
}

const fingerprint = (key: Buffer) => `SHA256:${createHash('sha256').update(key).digest('base64').replace(/=+$/, '')}`;

function sftpError(error: unknown): DeployError {
  if (error instanceof DeployError) return error;
  const net = networkError(error);
  if (net) return net;
  const message = error instanceof Error ? error.message : String(error);
  const level = (error as { level?: string })?.level;
  if (level === 'client-authentication' || /authentication/i.test(message)) return new DeployError('auth', message);
  if (/permission denied/i.test(message) || (error as { code?: number })?.code === 3)
    return new DeployError('permission', message);
  if (/no such file/i.test(message) || (error as { code?: number })?.code === 2)
    return new DeployError('folder', message);
  return new DeployError('failed', message);
}

const call = <T>(fn: (cb: (error: Error | null | undefined, value?: T) => void) => void) =>
  new Promise<T>((resolve, reject) => fn((error, value) => (error ? reject(error) : resolve(value as T))));

interface Session {
  conn: Client;
  sftp: SFTPWrapper;
  root: string;
  hostKey: string;
}

async function connect(settings: SftpSettings): Promise<Session> {
  const conn = new Client();
  let seen = '';
  let mismatch = false;
  try {
    await new Promise<void>((resolve, reject) => {
      conn.once('ready', () => resolve());
      conn.once('error', reject);
      conn.connect({
        host: settings.address || settings.host,
        port: settings.port ?? 22,
        username: settings.user,
        password: settings.password || undefined,
        privateKey: settings.privateKey || undefined,
        passphrase: settings.passphrase || undefined,
        readyTimeout: settings.timeoutMs ?? 30_000,
        hostVerifier: (key: Buffer) => {
          seen = fingerprint(key);
          mismatch = Boolean(settings.hostKey) && settings.hostKey !== seen;
          return !mismatch;
        },
      });
    });
  } catch (error) {
    conn.end();
    if (mismatch)
      throw new DeployError('hostkey', `The server's key changed (expected ${settings.hostKey}, got ${seen}).`);
    throw sftpError(error);
  }
  try {
    const sftp = await call<SFTPWrapper>((cb) => conn.sftp(cb));
    const home = await call<string>((cb) => sftp.realpath('.', cb));
    const folder = settings.root.trim().replace(/\/+$/, '');
    const wanted = folder.startsWith('/') ? folder || '/' : joinRemote(home, folder || '.').replace(/\/\.$/, '');
    let root: string;
    try {
      root = await call<string>((cb) => sftp.realpath(wanted, cb));
      const stats = await call<{ isDirectory(): boolean }>((cb) => sftp.stat(root, cb));
      if (!stats.isDirectory()) throw new Error(`${root} is not a folder`);
    } catch (error) {
      throw new DeployError('folder', error instanceof Error ? error.message : String(error));
    }
    return { conn, sftp, root, hostKey: seen };
  } catch (error) {
    conn.end();
    throw sftpError(error);
  }
}

export async function openSftp(settings: SftpSettings): Promise<RemoteFiles & { root: string; hostKey: string }> {
  const { conn, sftp, root, hostKey } = await connect(settings);
  const dirs = new Set<string>([root]);

  const ensureDir = async (dir: string): Promise<void> => {
    if (dirs.has(dir)) return;
    const parent = dir.slice(0, dir.lastIndexOf('/')) || '/';
    if (parent !== dir) await ensureDir(parent);
    try {
      await call((cb) => sftp.mkdir(dir, cb));
    } catch (error) {
      const stats = await call<{ isDirectory(): boolean }>((cb) => sftp.stat(dir, cb)).catch(() => null);
      if (!stats?.isDirectory()) throw error;
    }
    dirs.add(dir);
  };

  const rename = async (from: string, to: string) => {
    try {
      // posix-rename@openssh.com replaces the target in one step.
      await call((cb) => sftp.ext_openssh_rename(from, to, cb));
    } catch {
      await call((cb) => sftp.unlink(to, cb)).catch(() => undefined);
      await call((cb) => sftp.rename(from, to, cb));
    }
  };

  return {
    root,
    hostKey,
    async put(path, content) {
      try {
        const target = joinRemote(root, path);
        await ensureDir(target.slice(0, target.lastIndexOf('/')) || '/');
        const temp = `${target}.dsb-${randomBytes(4).toString('hex')}`;
        await call((cb) => sftp.writeFile(temp, content, { mode: 0o644 }, cb));
        await rename(temp, target);
      } catch (error) {
        throw sftpError(error);
      }
    },
    async remove(path) {
      try {
        await call((cb) => sftp.unlink(joinRemote(root, path), cb));
      } catch (error) {
        if ((error as { code?: number })?.code === 2) return;
        throw sftpError(error);
      }
    },
    async close() {
      conn.end();
    },
  };
}

export async function testSftp(settings: SftpSettings): Promise<ConnectionReport & { hostKey: string }> {
  const { conn, sftp, root, hostKey } = await connect(settings);
  try {
    const probe = joinRemote(root, `.dsb-probe-${randomBytes(4).toString('hex')}`);
    await call((cb) => sftp.writeFile(probe, Buffer.from('ok'), cb));
    await call((cb) => sftp.unlink(probe, cb));
    const list = await call<{ filename: string }[]>((cb) => sftp.readdir(root, cb));
    return { ok: true, root, hostKey, entries: list.map((e) => e.filename).slice(0, 20) };
  } catch (error) {
    throw sftpError(error);
  } finally {
    conn.end();
  }
}
