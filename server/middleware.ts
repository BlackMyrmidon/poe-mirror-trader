import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleApi } from './api';

/**
 * Connect middleware used by both the Vite dev/preview server and the
 * standalone Node server. Only requests under /api/ are handled here.
 */
export function apiMiddleware(
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
): void {
  const url = req.url ?? '/';
  if (!url.startsWith('/api/') && url !== '/api') {
    next();
    return;
  }
  handleApi(req, res, { desktop: false }).then(
    (handled) => {
      if (!handled) next();
    },
    (error) => {
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: (error as Error).message ?? 'Server error' } }));
      }
      next(error);
    },
  );
}
