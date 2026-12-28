import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type {
  GameId,
  LiveEvent,
  LiveSessionInfo,
  TradeListing,
  TradeQuery,
} from '../src/core/types';
import { UpstreamError } from './http';
import { fetchListings, searchTrade } from './trade';

const POLL_INTERVAL_MS = 15_000;
const MAX_SESSIONS = 3;
const SESSION_TTL_MS = 45 * 60 * 1000;

interface LiveSession {
  info: LiveSessionInfo;
  game: GameId;
  league: string;
  query: TradeQuery;
  seen: Set<string>;
  clients: Set<ServerResponse>;
  timer?: NodeJS.Timeout;
  keepalive?: NodeJS.Timeout;
  idleTimer?: NodeJS.Timeout;
  polling: boolean;
  lastActivity: number;
}

const sessions = new Map<string, LiveSession>();

function sendEvent(res: ServerResponse, event: LiveEvent): void {
  try {
    res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
  } catch {
    // Client disconnected; the close handler cleans up.
  }
}

function broadcast(session: LiveSession, event: LiveEvent): void {
  for (const client of session.clients) sendEvent(client, event);
}

function activeCount(): number {
  return [...sessions.values()].filter((s) => s.timer).length;
}

function stopSession(session: LiveSession, silent = false): void {
  if (session.timer) clearInterval(session.timer);
  if (session.keepalive) clearInterval(session.keepalive);
  if (session.idleTimer) clearTimeout(session.idleTimer);
  session.timer = undefined;
  session.keepalive = undefined;
  session.idleTimer = undefined;
  session.info.status = 'stopped';
  if (!silent) {
    broadcast(session, { type: 'stopped', sessionId: session.info.id, message: 'Live watch stopped.' });
  }
  for (const client of session.clients) {
    try {
      client.end();
    } catch {
      // ignore
    }
  }
  session.clients.clear();
}

async function poll(session: LiveSession): Promise<void> {
  if (session.polling || !session.timer) return;
  session.polling = true;
  try {
    const res = await searchTrade(session.game, session.league, session.query);
    session.info.total = res.total;
    const newIds = res.result.filter((id) => !session.seen.has(id));
    if (!newIds.length) return;
    // Mark seen immediately so overlapping polls do not fetch twice.
    for (const id of newIds) session.seen.add(id);
    session.lastActivity = Date.now();
    try {
      const fetched = await fetchListings(session.game, newIds.slice(0, 10), res.id);
      if (fetched.listings.length) {
        broadcast(session, {
          type: 'listings',
          sessionId: session.info.id,
          listings: fetched.listings,
          total: res.total,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not fetch new listings.';
      broadcast(session, { type: 'error', sessionId: session.info.id, message });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Live search poll failed.';
    session.info.error = message;
    broadcast(session, { type: 'error', sessionId: session.info.id, message });
    if (error instanceof UpstreamError && error.status === 429) {
      // Back off: skip a cycle; the interval continues.
      session.lastActivity = Date.now();
    }
  } finally {
    session.polling = false;
  }
}

export async function startLiveSession(
  gameInput: unknown,
  leagueInput: unknown,
  queryInput: unknown,
): Promise<LiveSessionInfo> {
  if (gameInput !== 'poe1' && gameInput !== 'poe2') throw new UpstreamError('Unknown game.', 400);
  const game: GameId = gameInput;
  if (typeof leagueInput !== 'string' || !leagueInput.trim()) throw new UpstreamError('A league is required.', 400);
  const league = leagueInput.trim();
  if (!queryInput || typeof queryInput !== 'object') throw new UpstreamError('A query is required.', 400);
  const query = JSON.parse(JSON.stringify(queryInput)) as TradeQuery;
  if (!query.query) throw new UpstreamError('Invalid query.', 400);
  query.query.status = { option: 'securable' };

  // Stop the oldest idle session when at capacity.
  if (activeCount() >= MAX_SESSIONS) {
    const oldest = [...sessions.values()]
      .filter((s) => s.timer)
      .sort((a, b) => a.lastActivity - b.lastActivity)[0];
    if (oldest) {
      stopSession(oldest);
      sessions.delete(oldest.info.id);
    }
  }

  const result = await searchTrade(game, league, query);
  const id = `live_${randomUUID().slice(0, 8)}`;
  const info: LiveSessionInfo = {
    id,
    game,
    league,
    total: result.total,
    queryId: result.id,
    createdAt: Date.now(),
    status: 'watching',
  };
  const session: LiveSession = {
    info,
    game,
    league,
    query,
    seen: new Set(result.result),
    clients: new Set(),
    polling: false,
    lastActivity: Date.now(),
  };
  session.timer = setInterval(() => {
    void poll(session);
  }, POLL_INTERVAL_MS);
  session.timer.unref?.();
  session.keepalive = setInterval(() => {
    for (const client of session.clients) {
      try {
        client.write(`: keepalive ${Date.now()}\n\n`);
      } catch {
        // ignore
      }
    }
    if (!session.clients.size && Date.now() - session.lastActivity > SESSION_TTL_MS) {
      stopSession(session, true);
      sessions.delete(session.info.id);
    }
  }, 20_000);
  session.keepalive.unref?.();
  sessions.set(id, session);
  return info;
}

export function stopLiveSession(id: string): boolean {
  const session = sessions.get(id);
  if (!session) return false;
  stopSession(session);
  sessions.delete(id);
  return true;
}

export function getLiveSessionInfo(id: string): LiveSessionInfo | undefined {
  return sessions.get(id)?.info;
}

export function listLiveSessions(): LiveSessionInfo[] {
  return [...sessions.values()].map((s) => s.info);
}

export function attachLiveClient(id: string, req: IncomingMessage, res: ServerResponse): boolean {
  const session = sessions.get(id);
  if (!session) return false;
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.write('retry: 3000\n\n');
  if (session.idleTimer) {
    clearTimeout(session.idleTimer);
    session.idleTimer = undefined;
  }
  session.clients.add(res);
  session.lastActivity = Date.now();
  sendEvent(res, {
    type: 'hello',
    sessionId: session.info.id,
    total: session.info.total,
    message: `Watching for new listings (checked every ${POLL_INTERVAL_MS / 1000}s).`,
  });
  const cleanup = () => {
    const hadClient = session.clients.delete(res);
    session.lastActivity = Date.now();
    // Do not keep polling a live search nobody is listening to. A short grace
    // period allows EventSource auto-reconnects to re-attach.
    if (hadClient && session.clients.size === 0 && session.timer && !session.idleTimer) {
      session.idleTimer = setTimeout(() => {
        session.idleTimer = undefined;
        if (session.clients.size === 0) {
          stopSession(session, true);
          sessions.delete(session.info.id);
        }
      }, 20_000);
      session.idleTimer.unref?.();
    }
  };
  req.on('close', cleanup);
  res.on('close', cleanup);
  req.on('error', cleanup);
  return true;
}

export function stopAllLiveSessions(): void {
  for (const session of sessions.values()) stopSession(session, true);
  sessions.clear();
}
