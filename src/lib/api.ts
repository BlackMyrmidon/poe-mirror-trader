import type {
  AppInfo,
  BulkOffer,
  GameId,
  LeagueInfo,
  LiveSessionInfo,
  RateLimitInfo,
  TradeListing,
  TradeQuery,
  TradeSearchResult,
  TradeStat,
} from '../core/types';
import type { TradeBaseTypeCatalog, TradeBaseTypeGroups } from '../core/baseTypes';
import type { EconomyOverview } from '../../server/ninja';
import type { StashImportResult } from '../../server/stash';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(path: string, init?: Omit<RequestInit, 'body'> & { body?: unknown }): Promise<T> {
  const { body, headers, ...rest } = init ?? {};
  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(headers ?? {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    throw new ApiError(
      `Local PoE Mirror Trader service is unreachable (${(error as Error).message}). Is the dev server or desktop app running?`,
      0,
    );
  }
  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new ApiError(`Unexpected response from local service (HTTP ${response.status}).`, response.status);
  }
  if (!response.ok) {
    const message = json?.error?.message || `Request failed (HTTP ${response.status}).`;
    throw new ApiError(message, response.status);
  }
  return json as T;
}

export const api = {
  health: () =>
    request<AppInfo & { ok: boolean; rateLimits?: Record<string, RateLimitInfo | undefined> }>('/api/health'),

  async leagues(game: GameId): Promise<LeagueInfo[]> {
    const data = await request<{ leagues: LeagueInfo[]; source: string; warning?: string }>(
      `/api/leagues?game=${game}`,
    );
    return data.leagues;
  },

  economy: (game: GameId, league: string, category: string, opts?: { force?: boolean; signal?: AbortSignal }) =>
    request<EconomyOverview>(
      `/api/ninja/economy?game=${game}&league=${encodeURIComponent(league)}&category=${encodeURIComponent(category)}${opts?.force ? '&force=1' : ''}`,
      { signal: opts?.signal },
    ),

  async tradeStats(game: GameId): Promise<TradeStat[]> {
    const data = await request<{ stats: TradeStat[] }>(`/api/trade/stats?game=${game}`);
    return data.stats;
  },

  async tradeBaseTypes(game: GameId): Promise<TradeBaseTypeCatalog> {
    const data = await request<{ baseTypes?: string[]; baseTypesByGroup?: TradeBaseTypeGroups }>(
      `/api/trade/items?game=${game}`,
    );
    return {
      baseTypes: data.baseTypes ?? [],
      baseTypesByGroup: data.baseTypesByGroup ?? {},
    };
  },

  localizeItem: (body: { text: string; game?: GameId | null; language?: string }) =>
    request<{ language: string; game: GameId | null; text: string; translated: boolean }>('/api/localize-item', {
      method: 'POST',
      body,
    }),

  search: (body: { game: GameId; league: string; query: TradeQuery }) =>
    request<TradeSearchResult>('/api/trade/search', { method: 'POST', body }),

  fetchListings: (body: { game: GameId; ids: string[]; queryId: string }) =>
    request<{ listings: TradeListing[]; partial?: boolean; rateLimit?: RateLimitInfo }>('/api/trade/fetch', {
      method: 'POST',
      body,
    }),

  exchange: (body: { game: GameId; league: string; have: string[]; want: string[] }) =>
    request<{ offers: BulkOffer[]; total: number; rateLimit?: RateLimitInfo }>('/api/trade/exchange', {
      method: 'POST',
      body,
    }),

  startLive: (body: { game: GameId; league: string; query: TradeQuery }) =>
    request<LiveSessionInfo>('/api/live/start', { method: 'POST', body }),

  stopLive: (id: string) => request<{ ok: boolean }>(`/api/live/${id}`, { method: 'DELETE' }),

  stashPoe1: (body: { accountName: string; league: string; tabIndex: number; poesessid: string }) =>
    request<StashImportResult>('/api/stash/poe1', { method: 'POST', body }),
};

export function liveEventsUrl(id: string): string {
  return `/api/live/${id}/events`;
}
