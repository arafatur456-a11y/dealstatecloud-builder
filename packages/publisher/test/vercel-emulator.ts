/**
 * Serves an export folder the way Vercel would, for tests: applies vercel.json's routes in order (src/dest,
 * status, headers, continue, handle: filesystem) and runs the PHP function the way the vercel-php runtime
 * does (PHP's built-in server with the function file as router, the secret in the environment).
 * Only the route features vercel.json uses here are implemented.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, request, type Server } from 'node:http';
import { createServer as createNetServer } from 'node:net';
import { join, normalize } from 'node:path';
import type { VercelConfig } from '../src/index';

async function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const server = createNetServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
}

function fileAt(root: string, pathname: string): string | null {
  const path = join(root, normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, ''));
  if (!path.startsWith(root)) return null;
  if (existsSync(path) && statSync(path).isFile()) return path;
  const index = join(path, 'index.html');
  return existsSync(index) ? index : null;
}

const fill = (template: string, match: RegExpExecArray) =>
  template.replace(/\$(\d)/g, (_, i) => match[Number(i)] ?? '');

export interface VercelEmulator {
  url: string;
  close(): Promise<void>;
}

export async function emulateVercel(root: string, env: Record<string, string>): Promise<VercelEmulator> {
  const config = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')) as VercelConfig;
  const fnPort = await freePort();
  const fnFile = Object.keys(config.functions)[0]!;
  const php: ChildProcess = spawn('php', ['-S', `127.0.0.1:${fnPort}`, '-t', root, join(root, fnFile)], {
    stdio: 'ignore',
    env: { ...process.env, ...env },
  });
  for (let i = 0; i < 100; i += 1) {
    if (
      await fetch(`http://127.0.0.1:${fnPort}/`).then(
        () => true,
        () => false,
      )
    )
      break;
    await new Promise((r) => setTimeout(r, 50));
  }

  const server: Server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    const headers: Record<string, string> = {};
    const send = (status: number, file: string | null) => {
      res.writeHead(status, headers);
      res.end(file ? readFileSync(file) : '');
    };
    for (const route of config.routes) {
      if (route.handle === 'filesystem') {
        const file = fileAt(root, url.pathname);
        if (file) return send(200, file);
        continue;
      }
      const match = new RegExp(route.src!).exec(url.pathname);
      if (!match) continue;
      for (const [name, value] of Object.entries(route.headers ?? {})) headers[name] = fill(value, match);
      if (route.continue) continue;
      if (!route.dest) return send(route.status ?? 200, null);
      const dest = new URL(fill(route.dest, match), 'http://x');
      url.searchParams.forEach((value, key) => dest.searchParams.has(key) || dest.searchParams.set(key, value));
      if (`/${fnFile}` === dest.pathname) {
        // The function sees the rewritten address, with the original query merged in.
        const upstream = request(
          {
            host: '127.0.0.1',
            port: fnPort,
            path: dest.pathname + dest.search,
            method: req.method,
            headers: req.headers,
          },
          (answer) => {
            res.writeHead(answer.statusCode ?? 502, { ...headers, ...answer.headers });
            answer.pipe(res);
          },
        );
        req.pipe(upstream);
        return;
      }
      return send(route.status ?? 200, fileAt(root, dest.pathname));
    }
    send(404, null);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      php.kill();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
