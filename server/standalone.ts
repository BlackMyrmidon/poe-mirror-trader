import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { handleApi, type ApiRuntimeOptions } from './api';
import { CONTENT_SECURITY_POLICY } from './csp';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

export interface ServerOptions {
  staticDir: string;
  desktop?: boolean;
  platform?: string;
  extraInfo?: Record<string, unknown>;
}

export function createPoeMirrorTraderServer(options: ServerOptions): http.Server {
  const root = path.resolve(options.staticDir);
  const runtime: ApiRuntimeOptions = {
    desktop: options.desktop,
    platform: options.platform,
    extraInfo: options.extraInfo,
  };
  return http.createServer((req, res) => {
    const rawUrl = req.url ?? '/';
    const pathname = (() => {
      try {
        return decodeURIComponent(new URL(rawUrl, 'http://127.0.0.1').pathname);
      } catch {
        return '/';
      }
    })();

    if (rawUrl.startsWith('/api/') || rawUrl === '/api') {
      void handleApi(req, res, runtime);
      return;
    }
    if (req.method && !['GET', 'HEAD'].includes(req.method.toUpperCase())) {
      res.writeHead(405, { 'Content-Type': 'text/plain' });
      res.end('Method not allowed');
      return;
    }

    let rel = pathname === '/' ? '/index.html' : pathname;
    if (rel.includes('\0')) rel = '/index.html';
    let filePath = path.resolve(root, `.${rel}`);
    if (!filePath.startsWith(root)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA fallback for extension-less routes.
      if (!path.extname(rel)) {
        filePath = path.join(root, 'index.html');
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not found');
        return;
      }
    }
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('PoE Mirror Trader UI is not built yet. Run "npm run build" first.');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    res.writeHead(200, {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Content-Length': stat.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
      ...(ext === '.html' ? { 'Content-Security-Policy': CONTENT_SECURITY_POLICY } : {}),
    });
    if (req.method?.toUpperCase() === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
  });
}

export async function startPoeMirrorTraderServer(
  options: ServerOptions & { port?: number; host?: string },
): Promise<{ server: http.Server; port: number; url: string; close: () => Promise<void> }> {
  const server = createPoeMirrorTraderServer(options);
  const host = options.host ?? '127.0.0.1';
  const port = options.port ?? 0;
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => resolve());
  });
  const actualPort = (server.address() as AddressInfo).port;
  return {
    server,
    port: actualPort,
    url: `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${actualPort}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}
