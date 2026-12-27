/**
 * A small SFTP server over a folder, for tests: password sign-in, and the SFTP v3 requests the publisher
 * uses (realpath, stat, mkdir, open/write/close, rename, remove, readdir). Like OpenSSH without
 * posix-rename, rename refuses an existing target, so the fallback is tested too.
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeSync,
  type Stats,
} from 'node:fs';
import type { AddressInfo } from 'node:net';
import { join, posix } from 'node:path';
import { Server, utils, type Connection } from 'ssh2';

const { STATUS_CODE } = utils.sftp;

export interface SftpTestServer {
  port: number;
  hostKey: string;
  close(): Promise<void>;
}

const attrsOf = (s: Stats) => ({
  mode: s.mode,
  uid: 0,
  gid: 0,
  size: s.size,
  atime: Math.floor(s.atimeMs / 1000),
  mtime: Math.floor(s.mtimeMs / 1000),
});

export async function startSftp(root: string, user: string, password: string): Promise<SftpTestServer> {
  // ssh2 cannot read back about one ed25519 key in 200 it generates (parseKey returns an Error): make another.
  let keys = utils.generateKeyPairSync('ed25519');
  let parsed = utils.parseKey(keys.private);
  for (let tries = 0; tries < 20 && (parsed instanceof Error || !parsed); tries += 1) {
    keys = utils.generateKeyPairSync('ed25519');
    parsed = utils.parseKey(keys.private);
  }
  if (parsed instanceof Error || !parsed) throw new Error('could not make an SFTP host key');
  const publicKey = (Array.isArray(parsed) ? parsed[0] : parsed) as { getPublicSSH(): Buffer };
  const { createHash } = await import('node:crypto');
  const hostKey = `SHA256:${createHash('sha256').update(publicKey.getPublicSSH()).digest('base64').replace(/=+$/, '')}`;
  const clients = new Set<Connection>();

  const real = (path: string) => {
    const virtual = posix.normalize(posix.join('/', path));
    return { virtual, path: join(root, virtual) };
  };

  const server = new Server({ hostKeys: [keys.private] }, (client) => {
    clients.add(client);
    client.on('close', () => clients.delete(client));
    client.on('error', () => undefined);
    client.on('authentication', (ctx) => {
      if (ctx.method === 'password' && ctx.username === user && ctx.password === password) ctx.accept();
      else ctx.reject(['password']);
    });
    client.on('ready', () => {
      client.on('session', (acceptSession) => {
        const session = acceptSession();
        session.on('sftp', (acceptSftp) => {
          const sftp = acceptSftp();
          const handles = new Map<number, { fd?: number; dir?: string[] }>();
          let next = 0;
          const handleOf = (h: Buffer) => handles.get(h.readUInt32BE(0));
          const newHandle = (value: { fd?: number; dir?: string[] }) => {
            const id = next++;
            handles.set(id, value);
            const h = Buffer.alloc(4);
            h.writeUInt32BE(id, 0);
            return h;
          };
          const guard = (reqid: number, fn: () => void) => {
            try {
              fn();
            } catch (error) {
              const code = (error as { code?: string }).code;
              sftp.status(
                reqid,
                code === 'ENOENT'
                  ? STATUS_CODE.NO_SUCH_FILE
                  : code === 'EACCES'
                    ? STATUS_CODE.PERMISSION_DENIED
                    : STATUS_CODE.FAILURE,
              );
            }
          };
          sftp.on('REALPATH', (reqid, path) => {
            const { virtual } = real(path);
            sftp.name(reqid, [{ filename: virtual, longname: virtual, attrs: {} as never }]);
          });
          const stat = (reqid: number, path: string) =>
            guard(reqid, () => sftp.attrs(reqid, attrsOf(statSync(real(path).path))));
          sftp.on('STAT', stat);
          sftp.on('LSTAT', stat);
          sftp.on('MKDIR', (reqid, path) =>
            guard(reqid, () => {
              mkdirSync(real(path).path);
              sftp.status(reqid, STATUS_CODE.OK);
            }),
          );
          sftp.on('OPEN', (reqid, filename, flags) =>
            guard(reqid, () => {
              const fd = openSync(real(filename).path, utils.sftp.flagsToString(flags) ?? 'r');
              sftp.handle(reqid, newHandle({ fd }));
            }),
          );
          sftp.on('WRITE', (reqid, handle, offset, data) =>
            guard(reqid, () => {
              writeSync(handleOf(handle)!.fd!, data, 0, data.length, offset);
              sftp.status(reqid, STATUS_CODE.OK);
            }),
          );
          sftp.on('FSETSTAT', (reqid) => sftp.status(reqid, STATUS_CODE.OK));
          sftp.on('SETSTAT', (reqid) => sftp.status(reqid, STATUS_CODE.OK));
          sftp.on('CLOSE', (reqid, handle) =>
            guard(reqid, () => {
              const h = handleOf(handle);
              if (h?.fd !== undefined) closeSync(h.fd);
              handles.delete(handle.readUInt32BE(0));
              sftp.status(reqid, STATUS_CODE.OK);
            }),
          );
          sftp.on('REMOVE', (reqid, path) =>
            guard(reqid, () => {
              unlinkSync(real(path).path);
              sftp.status(reqid, STATUS_CODE.OK);
            }),
          );
          sftp.on('RENAME', (reqid, from, to) =>
            guard(reqid, () => {
              if (existsSync(real(to).path)) return sftp.status(reqid, STATUS_CODE.FAILURE);
              renameSync(real(from).path, real(to).path);
              sftp.status(reqid, STATUS_CODE.OK);
            }),
          );
          sftp.on('OPENDIR', (reqid, path) =>
            guard(reqid, () => sftp.handle(reqid, newHandle({ dir: readdirSync(real(path).path) }))),
          );
          sftp.on('READDIR', (reqid, handle) => {
            const h = handleOf(handle);
            if (!h?.dir?.length) return sftp.status(reqid, STATUS_CODE.EOF);
            const names = h.dir.splice(0).map((filename) => ({ filename, longname: filename, attrs: {} as never }));
            sftp.name(reqid, names);
          });
        });
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    hostKey,
    close: () =>
      new Promise<void>((resolve) => {
        for (const c of clients) c.end();
        server.close(() => resolve());
      }),
  };
}
