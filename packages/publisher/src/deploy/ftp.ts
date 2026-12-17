/** FTP and FTPS (explicit or implicit TLS) with basic-ftp. */
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { Client, FTPError } from 'basic-ftp';
import { DeployError, joinRemote, networkError, type RemoteFiles } from './remote';

export interface FtpSettings {
  host: string;
  /** The address to connect to, already resolved and checked by the caller; the certificate is still checked for host. */
  address?: string;
  port?: number;
  user: string;
  password: string;
  /** none: plain FTP; tls: explicit FTPS (AUTH TLS); implicit: FTPS on its own port (usually 990). */
  secure: 'none' | 'tls' | 'implicit';
  /** Accept a certificate whose name does not match the host (shared hosting often has one). */
  allowAnyCertificate?: boolean;
  /** The site's folder, e.g. public_html; relative paths start at the account's home folder. */
  root: string;
  timeoutMs?: number;
}

function ftpError(error: unknown): DeployError {
  if (error instanceof DeployError) return error;
  const net = networkError(error);
  if (net) return net;
  const message = error instanceof Error ? error.message : String(error);
  if (error instanceof FTPError) {
    if (error.code === 530 || error.code === 430) return new DeployError('auth', message);
    if (error.code === 552) return new DeployError('quota', message);
    if (error.code === 550 || error.code === 553 || error.code === 450) return new DeployError('permission', message);
  }
  if (/certificate|self.signed|TLS|SSL|altnames/i.test(message)) return new DeployError('tls', message);
  return new DeployError('failed', message);
}

async function connect(settings: FtpSettings): Promise<{ client: Client; root: string }> {
  const client = new Client(settings.timeoutMs ?? 30_000);
  try {
    await client.access({
      host: settings.address || settings.host,
      port: settings.port ?? (settings.secure === 'implicit' ? 990 : 21),
      user: settings.user,
      password: settings.password,
      secure: settings.secure === 'none' ? false : settings.secure === 'implicit' ? 'implicit' : true,
      secureOptions: settings.allowAnyCertificate
        ? { rejectUnauthorized: false }
        : settings.address
          ? { servername: settings.host }
          : undefined,
    });
    const home = await client.pwd();
    const folder = settings.root.trim().replace(/\/+$/, '');
    const root = folder.startsWith('/') ? folder || '/' : joinRemote(home, folder || '.').replace(/\/\.$/, '');
    try {
      await client.cd(root);
    } catch (error) {
      throw new DeployError('folder', error instanceof Error ? error.message : String(error));
    }
    return { client, root };
  } catch (error) {
    client.close();
    throw ftpError(error);
  }
}

export async function openFtp(settings: FtpSettings): Promise<RemoteFiles & { root: string }> {
  const { client, root } = await connect(settings);
  const dirs = new Set<string>([root]);

  const ensureDir = async (dir: string) => {
    if (dirs.has(dir)) return;
    await client.ensureDir(dir);
    dirs.add(dir);
  };

  return {
    root,
    async put(path, content) {
      try {
        const target = joinRemote(root, path);
        await ensureDir(target.slice(0, target.lastIndexOf('/')) || '/');
        const temp = `${target}.dsb-${randomBytes(4).toString('hex')}`;
        await client.uploadFrom(Readable.from(content), temp);
        try {
          await client.rename(temp, target);
        } catch {
          // Some servers will not rename onto an existing file.
          await client.remove(target, true);
          await client.rename(temp, target);
        }
      } catch (error) {
        throw ftpError(error);
      }
    },
    async remove(path) {
      try {
        await client.remove(joinRemote(root, path), true);
      } catch (error) {
        throw ftpError(error);
      }
    },
    async close() {
      client.close();
    },
  };
}

export interface ConnectionReport {
  ok: true;
  /** The folder the site goes into, as the server names it. */
  root: string;
  /** What is already in the folder (first entries). */
  entries: string[];
}

/** Signs in, opens the folder and writes and removes a small file there. */
export async function testFtp(settings: FtpSettings): Promise<ConnectionReport> {
  const { client, root } = await connect(settings);
  try {
    const probe = `.dsb-probe-${randomBytes(4).toString('hex')}`;
    await client.uploadFrom(Readable.from(Buffer.from('ok')), joinRemote(root, probe));
    await client.remove(joinRemote(root, probe));
    const entries = (await client.list(root))
      .map((entry) => entry.name)
      .filter((name) => name !== '.' && name !== '..');
    return { ok: true, root, entries: entries.slice(0, 20) };
  } catch (error) {
    throw ftpError(error);
  } finally {
    client.close();
  }
}
