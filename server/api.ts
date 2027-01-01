import type { IncomingMessage, ServerResponse } from 'node:http';
import packageJson from '../package.json' with { type: 'json' };
import { CLIENT_STRINGS, type ClientLanguage } from '../src/core/localization/clientStrings';
import type { GameId } from '../src/core/types';
import { cache } from './cache';
import { UpstreamError } from './http';
import { fetchImage } from './images';
import { attachLiveClient, listLiveSessions, startLiveSession, stopLiveSession } from './live';
import { fetchEconomyOverview, fetchNinjaLeagues } from './ninja';
import { localizeItemText } from './localization';
import { importPoe1Stash } from './stash';
import {
  fetchBulkExchange,
  fetchListings,
  fetchTradeBaseTypeCatalog,
  fetchTradeLeagues,
  fetchTradeStats,
  getLastRateLimit,
  searchTrade,
} from './trade';

const MAX_BODY_BYTES = 1024 * 1024;

export function writeJson(res: ServerResponse, status: number, payload: unknown): void {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new UpstreamError('Request body is too large.', 413));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new UpstreamError('Request body must be valid JSON.', 400));
      }
    });
    req.on('error', (error) => reject(new UpstreamError(`Could not read request: ${error.message}`, 400)));
  });
}

function queryGame(url: URL): GameId {
  const game = url.searchParams.get('game');
  if (game !== 'poe1' && game !== 'poe2') throw new UpstreamError('Unknown game. Expected poe1 or poe2.', 400);
  return game;
}

function apiInfo(desktop: boolean, platform: string, extra?: Record<string, unknown>) {
  return {
    name: 'PoE Mirror Trader',
    version: packageJson.version,
    desktop,
    platform,
    cache: { keys: cache.size },
    ...extra,
  };
}

export interface ApiRuntimeOptions {
  desktop?: boolean;
  platform?: string;
  extraInfo?: Record<string, unknown>;
  onShutdown?: () => void;
}

export async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  runtime: ApiRuntimeOptions = {},
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  if (!url.pathname.startsWith('/api/')) return false;
  const method = (req.method ?? 'GET').toUpperCase();
  const path = url.pathname.replace(/\/+$/, '') || '/';

  try {
    if (method === 'OPTIONS') {
      res.writeHead(204, { Allow: 'GET,POST,DELETE,OPTIONS' });
      res.end();
      return true;
    }

    if (method === 'GET' && path === '/api/health') {
      writeJson(res, 200, {
        ...apiInfo(Boolean(runtime.desktop), runtime.platform ?? process.platform, runtime.extraInfo),
        ok: true,
        rateLimits: {
          poe1: getLastRateLimit('poe1'),
          poe2: getLastRateLimit('poe2'),
        },
      });
      return true;
    }

    if (method === 'GET' && path === '/api/leagues') {
      const game = queryGame(url);
      try {
        const leagues = await fetchTradeLeagues(game);
        writeJson(res, 200, { leagues, source: 'trade' });
      } catch (error) {
        try {
          const leagues = await fetchNinjaLeagues(game);
          writeJson(res, 200, { leagues, source: 'poe.ninja', warning: (error as Error).message });
        } catch {
          throw error;
        }
      }
      return true;
    }

    if (method === 'GET' && path === '/api/image') {
      const target = url.searchParams.get('url') ?? '';
      const image = await fetchImage(target);
      res.writeHead(200, {
        'Content-Type': image.contentType,
        'Content-Length': image.body.length,
        'Cache-Control': 'public, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(image.body);
      return true;
    }

    if (method === 'GET' && path === '/api/ninja/economy') {
      const game = queryGame(url);
      const league = url.searchParams.get('league') ?? '';
      const category = url.searchParams.get('category') ?? 'Currency';
      const force = url.searchParams.get('force') === '1';
      const data = await fetchEconomyOverview(game, league, category, force);
      writeJson(res, 200, data);
      return true;
    }

    if (method === 'GET' && path === '/api/trade/stats') {
      const game = queryGame(url);
      const stats = await fetchTradeStats(game);
      writeJson(res, 200, { stats });
      return true;
    }

    if (method === 'GET' && path === '/api/trade/items') {
      const game = queryGame(url);
      const catalog = await fetchTradeBaseTypeCatalog(game);
      writeJson(res, 200, catalog);
      return true;
    }

    if (method === 'POST' && path === '/api/localize-item') {
      const body = await readJsonBody(req);
      const text = typeof body.text === 'string' ? body.text : '';
      if (!text.trim()) throw new UpstreamError('Item text is required.', 400);
      const game = body.game === 'poe1' || body.game === 'poe2' ? body.game : null;
      const language =
        typeof body.language === 'string' && Object.prototype.hasOwnProperty.call(CLIENT_STRINGS, body.language)
          ? (body.language as ClientLanguage)
          : undefined;
      const result = await localizeItemText(text, { game, language });
      writeJson(res, 200, result);
      return true;
    }

    if (method === 'POST' && path === '/api/trade/search') {
      const body = await readJsonBody(req);
      const data = await searchTrade(body.game, body.league, body.query);
      writeJson(res, 200, data);
      return true;
    }

    if (method === 'POST' && path === '/api/trade/fetch') {
      const body = await readJsonBody(req);
      const data = await fetchListings(body.game, body.ids, body.queryId);
      writeJson(res, 200, data);
      return true;
    }

    if (method === 'POST' && path === '/api/trade/exchange') {
      const body = await readJsonBody(req);
      const data = await fetchBulkExchange(body.game, body.league, body.have, body.want);
      writeJson(res, 200, data);
      return true;
    }

    if (method === 'POST' && path === '/api/stash/poe1') {
      const body = await readJsonBody(req);
      const data = await importPoe1Stash(body);
      writeJson(res, 200, data);
      return true;
    }

    if (method === 'GET' && path === '/api/live') {
      writeJson(res, 200, { sessions: listLiveSessions() });
      return true;
    }

    if (method === 'POST' && path === '/api/live/start') {
      const body = await readJsonBody(req);
      const data = await startLiveSession(body.game, body.league, body.query);
      writeJson(res, 200, data);
      return true;
    }

    const liveMatch = path.match(/^\/api\/live\/([A-Za-z0-9_-]+)$/);
    if (liveMatch && method === 'DELETE') {
      const stopped = stopLiveSession(liveMatch[1]);
      writeJson(res, stopped ? 200 : 404, stopped ? { ok: true } : { error: { message: 'Live session not found.' } });
      return true;
    }

    const liveEventsMatch = path.match(/^\/api\/live\/([A-Za-z0-9_-]+)\/events$/);
    if (liveEventsMatch && method === 'GET') {
      const attached = attachLiveClient(liveEventsMatch[1], req, res);
      if (!attached) {
        writeJson(res, 404, { error: { message: 'Live session not found or expired.' } });
      }
      return true;
    }

    writeJson(res, 404, { error: { message: `Unknown API route: ${method} ${path}` } });
    return true;
  } catch (error) {
    const status = error instanceof UpstreamError ? error.status : 500;
    const message = error instanceof Error ? error.message : 'Unexpected server error.';
    if (status >= 500) console.error(`[api] ${method} ${path}: ${message}`);
    if (!res.headersSent) {
      writeJson(res, status, {
        error: {
          message,
          status,
          upstreamStatus: error instanceof UpstreamError ? error.upstreamStatus : undefined,
        },
      });
    } else {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    return true;
  }
}
