import { extractBaseTypes } from '../src/core/baseTypes';
import {
  tradeApiBase,
  tradeExchangeUrl,
  tradeSearchUrl,
} from '../src/core/constants';
import { parseTradeMarkup } from '../src/core/format';
import { fillBulkWhisper } from '../src/core/whisper';
import type {
  BulkOffer,
  GameId,
  ItemProperty,
  LeagueInfo,
  NormalizedTradeItem,
  RateLimitInfo,
  TradeAuthState,
  TradeListing,
  TradeSearchResult,
  TradeStat,
  TravelResult,
} from '../src/core/types';
import { cache } from './cache';
import { getHeader, httpJson, httpRequest, parseRateLimit, sleep, UpstreamError } from './http';

const lastRateLimits: Partial<Record<GameId, RateLimitInfo>> = {};

// ───────────────────────────── Path of Exile session (optional) ─────────────────────────────
// The POESESSID cookie is held only in the Electron main process and handed to
// this module after /api/profile confirms the login. It is attached only to
// authenticated /fetch and /whisper requests; never to searches or other calls.
let tradeSessionCookie: string | null = null;
let tradeAuthGeneration = 0;

// Tokens returned by an authenticated /fetch for Instant Buyout listings, and
// the "in demand" confirmation tokens returned when a travel is first refused.
const MAX_REMEMBERED_LISTINGS = 2000;
const listingActions = new Map<string, string>();
const listingContinueTokens = new Map<string, string>();

function listingActionKey(game: GameId, listingId: string): string {
  return `${game}:${listingId}`;
}

/**
 * Set (after confirmed sign-in) or clear the session cookie used for trade
 * actions. Tokens are scoped to the session so signing out or changing
 * accounts cannot reuse old tokens or cached authenticated fetches.
 */
export function setTradeSessionCookie(cookie: string | null): void {
  const next = cookie?.trim() || null;
  if (next === tradeSessionCookie) return;
  tradeSessionCookie = next;
  tradeAuthGeneration++;
  listingActions.clear();
  listingContinueTokens.clear();
}

export function hasTradeSessionCookie(): boolean {
  return Boolean(tradeSessionCookie);
}

/** Confirm a POESESSID against the official profile endpoint. */
export async function verifyTradeLogin(cookie: string): Promise<TradeAuthState> {
  const value = cookie.trim();
  if (!value || /[;\r\n]/.test(value) || value.length > 256) {
    return { loggedIn: false, error: 'The saved session cookie is invalid.' };
  }
  try {
    const res = await httpRequest('https://www.pathofexile.com/api/profile', {
      headers: { Cookie: `POESESSID=${value}`, Accept: 'application/json' },
      timeoutMs: 10_000,
      retries: 0,
    });
    if (res.status === 200) {
      try {
        const data = JSON.parse(res.text) as { name?: string };
        if (data?.name) return { loggedIn: true, accountName: String(data.name) };
      } catch {
        // fall through to not logged in
      }
    }
    if (res.status === 401 || res.status === 403) {
      return { loggedIn: false, error: 'The pathofexile.com session has expired. Sign in again.' };
    }
    return { loggedIn: false, error: `Could not confirm the pathofexile.com session (HTTP ${res.status}).` };
  } catch (error) {
    return {
      loggedIn: false,
      error: `Could not reach pathofexile.com to confirm the session: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function rememberHideoutTokens(game: GameId, entries: unknown[]): void {
  for (const raw of entries) {
    if (!raw || typeof raw !== 'object') continue;
    const entry = raw as { id?: unknown; listing?: { hideout_token?: unknown } };
    const id = typeof entry.id === 'string' ? entry.id : '';
    const token = typeof entry.listing?.hideout_token === 'string' ? entry.listing.hideout_token : '';
    if (!id || !token) continue;
    const key = listingActionKey(game, id);
    if (listingActions.get(key) !== token) listingContinueTokens.delete(key);
    // Re-insert so eviction drops the oldest listings, not the ones just fetched.
    listingActions.delete(key);
    listingActions.set(key, token);
  }
  for (const oldest of listingActions.keys()) {
    if (listingActions.size <= MAX_REMEMBERED_LISTINGS) break;
    listingActions.delete(oldest);
    listingContinueTokens.delete(oldest);
  }
}

/**
 * Interpret a POST /whisper answer. Exported for tests; updates the stored
 * continue token for the in-demand confirmation flow.
 */
export function interpretTravelResponse(
  game: GameId,
  listingId: string,
  status: number,
  rawText: string,
): TravelResult {
  const key = listingActionKey(game, listingId);
  if (status === 429) {
    return { status: 'failed', message: 'Trade site rate limit: wait a moment before travelling.' };
  }
  let parsed: { success?: boolean; continue?: unknown; error?: { code?: number; message?: string } } | null = null;
  try {
    parsed = rawText ? JSON.parse(rawText) : null;
  } catch {
    parsed = null;
  }
  if (!parsed) {
    if (status === 429) {
      return { status: 'failed', message: 'Trade site rate limit: wait a moment before travelling.' };
    }
    return { status: 'failed', message: 'The trade site sent an unexpected answer.' };
  }
  if (parsed.success) {
    listingContinueTokens.delete(key);
    return { status: 'success', message: 'Travelling to the seller hideout — check your game.' };
  }
  if (typeof parsed.continue === 'string' && parsed.continue) {
    listingContinueTokens.set(key, parsed.continue);
    return {
      status: 'in-demand',
      message: 'The item is in demand. Click “Travel anyway” to travel to the seller hideout anyway.',
    };
  }
  const code = parsed.error?.code;
  const reason = String(parsed.error?.message ?? '').replace(/^Invalid query;\s*/i, '');
  if (code === 2 || code === 6 || code === 8) {
    // Stale token or session: remove it so a fresh search can mint a new one.
    listingActions.delete(key);
    listingContinueTokens.delete(key);
    if (code === 8 || /login|unauthor|session/i.test(reason)) {
      return { status: 'failed', message: 'Your pathofexile.com session expired. Sign in again in Settings, then search again.' };
    }
  }
  return { status: 'failed', message: reason || 'The trade site turned the travel request down.' };
}

/**
 * Ask the official trade site to travel the player's character to the
 * Instant Buyout seller's hideout. One call = one user click; never retried.
 */
export async function travelToHideout(gameInput: unknown, listingIdInput: unknown): Promise<TravelResult> {
  if (gameInput !== 'poe1' && gameInput !== 'poe2') {
    return { status: 'failed', message: 'Unknown game.' };
  }
  const game: GameId = gameInput;
  const listingId = String(listingIdInput ?? '');
  if (!tradeSessionCookie) {
    return { status: 'not-signed-in', message: 'Sign in to pathofexile.com in Settings to travel directly from Instant Buyout listings.' };
  }
  const key = listingActionKey(game, listingId);
  const token = listingActions.get(key);
  if (!token) {
    return {
      status: 'no-token',
      message: 'This listing has no hideout token. Search again while signed in, then press Travel.',
    };
  }
  const body: { token: string; continue?: string } = { token };
  const continueToken = listingContinueTokens.get(key);
  if (continueToken) body.continue = continueToken;
  let res;
  try {
    res = await httpRequest(`${tradeApiBase(game)}/whisper`, {
      method: 'POST',
      headers: {
        Cookie: `POESESSID=${tradeSessionCookie}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body,
      timeoutMs: 15_000,
      retries: 0,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/timed out/i.test(message)) {
      return {
        status: 'failed',
        message: "The trade site didn't answer in time. It may still have gone through — check in game first.",
      };
    }
    return { status: 'failed', message: `Could not reach the trade site: ${message}` };
  }
  const result = interpretTravelResponse(game, listingId, res.status, res.text);
  if (result.status === 'failed' && (res.status === 401 || res.status === 403)) {
    return { status: 'failed', message: result.message || 'Your pathofexile.com session was rejected. Sign in again in Settings.' };
  }
  return result;
}

export function getLastRateLimit(game: GameId): RateLimitInfo | undefined {
  return lastRateLimits[game];
}

function noteRateLimit(game: GameId, headers: Record<string, unknown>): RateLimitInfo | undefined {
  const info = parseRateLimit(headers as never);
  if (info) lastRateLimits[game] = info;
  return info ?? lastRateLimits[game];
}

export async function fetchTradeLeagues(game: GameId): Promise<LeagueInfo[]> {
  const { value } = await cache.getOrSet(
    `trade:leagues:${game}`,
    10 * 60 * 1000,
    async () => {
      const base = game === 'poe1' ? 'https://www.pathofexile.com/api/trade' : 'https://www.pathofexile.com/api/trade2';
      const { data } = await httpJson<{ result?: Array<{ id: string; text: string; realm?: string }> }>(
        `${base}/data/leagues`,
      );
      const wantedRealm = game === 'poe1' ? 'pc' : 'poe2';
      const seen = new Set<string>();
      const leagues: LeagueInfo[] = [];
      for (const league of data.result ?? []) {
        if (league.realm && league.realm !== wantedRealm) continue;
        if (seen.has(league.id)) continue;
        seen.add(league.id);
        leagues.push({ id: league.id, text: league.text ?? league.id, isPopular: true });
      }
      return leagues;
    },
  );
  return value;
}

export async function fetchTradeStats(game: GameId): Promise<TradeStat[]> {
  const { value } = await cache.getOrSet(
    `trade:stats:${game}`,
    24 * 60 * 60 * 1000,
    async () => {
      const base = game === 'poe1' ? 'https://www.pathofexile.com/api/trade' : 'https://www.pathofexile.com/api/trade2';
      const { data } = await httpJson<{
        result?: Array<{ id: string; label?: string; entries: Array<{ id: string; text: string; type?: string }> }>;
      }>(`${base}/data/stats`);
      const stats: TradeStat[] = [];
      for (const group of data.result ?? []) {
        for (const entry of group.entries ?? []) {
          const inferredType = entry.id.includes('.') ? entry.id.split('.')[0] : group.id;
          stats.push({ id: entry.id, text: entry.text, type: entry.type ?? inferredType ?? group.id });
        }
      }
      return stats;
    },
    { staleMs: 7 * 24 * 60 * 60 * 1000 },
  );
  return value;
}

/** Official base-type list for both games, used to resolve Magic item names. */
export async function fetchTradeItems(game: GameId): Promise<string[]> {
  const { value } = await cache.getOrSet(
    `trade:items:${game}`,
    24 * 60 * 60 * 1000,
    async () => {
      const base = game === 'poe1' ? 'https://www.pathofexile.com/api/trade' : 'https://www.pathofexile.com/api/trade2';
      const { data } = await httpJson<unknown>(`${base}/data/items`);
      return extractBaseTypes(data);
    },
    { staleMs: 7 * 24 * 60 * 60 * 1000 },
  );
  return value;
}

function requireGame(value: unknown): GameId {
  if (value === 'poe1' || value === 'poe2') return value;
  throw new UpstreamError('Unknown game. Expected "poe1" or "poe2".', 400);
}

function requireLeague(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 80) {
    throw new UpstreamError('A trade league is required.', 400);
  }
  return value.trim();
}

export async function searchTrade(
  gameInput: unknown,
  leagueInput: unknown,
  query: unknown,
): Promise<TradeSearchResult> {
  const game = requireGame(gameInput);
  const league = requireLeague(leagueInput);
  if (!query || typeof query !== 'object') throw new UpstreamError('A trade query is required.', 400);
  const { data, headers } = await httpJson<{
    id: string;
    total?: number;
    result?: string[];
    complexity?: number;
  }>(tradeSearchUrl(game, league), { method: 'POST', body: query });
  const rateLimit = noteRateLimit(game, headers);
  return {
    id: data.id,
    total: data.total ?? data.result?.length ?? 0,
    result: data.result ?? [],
    complexity: data.complexity,
    rateLimit,
  };
}

// ───────────────────────── Fetch normalization ─────────────────────────

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const text = parseTradeMarkup(entry);
      if (text) out.push(text);
    } else if (entry && typeof entry === 'object' && 'description' in entry) {
      const text = parseTradeMarkup(String((entry as { description: unknown }).description ?? ''));
      if (text) out.push(text);
    }
  }
  return out;
}

function normalizeRichLines(value: unknown): ItemProperty[] {
  if (!Array.isArray(value)) return [];
  const out: ItemProperty[] = [];
  for (const entry of value) {
    if (typeof entry === 'string') {
      const text = parseTradeMarkup(entry);
      if (text) out.push({ label: '', value: text });
      continue;
    }
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as { name?: unknown; values?: unknown };
    const label = parseTradeMarkup(String(rec.name ?? ''));
    let val = '';
    if (Array.isArray(rec.values)) {
      val = rec.values
        .map((v) => (Array.isArray(v) ? String(v[0] ?? '') : String(v ?? '')))
        .filter((x) => x.length > 0)
        .join(', ');
    }
    // Entries such as { name: "Belt", values: [] } carry no display value;
    // skip them so tooltips stay clean.
    if (val) out.push({ label, value: val });
  }
  return out;
}

function normalizeAccount(raw: any): TradeListing['account'] {
  const online = raw?.online as { status?: string; league?: string } | null | undefined;
  let status: 'online' | 'afk' | 'offline' = 'offline';
  if (online) status = online.status === 'afk' ? 'afk' : 'online';
  return {
    name: String(raw?.name ?? 'unknown'),
    ign: raw?.lastCharacterName ? String(raw.lastCharacterName) : undefined,
    status,
    league: online?.league ? String(online.league) : undefined,
  };
}

function normalizeItem(raw: any): NormalizedTradeItem {
  const item = raw ?? {};
  const props = normalizeRichLines(item.properties);
  // PoE2 stack size is sometimes in properties, otherwise on the item root.
  let stackSize = typeof item.stackSize === 'number' ? item.stackSize : undefined;
  if (stackSize == null) {
    const stackProp = props.find((p) => /^stack size$/i.test(p.label));
    const m = stackProp?.value.match(/([\d,]+)\s*\/\s*([\d,]+)/);
    if (m) stackSize = Number(m[1].replace(/,/g, ''));
  }
  return {
    name: item.name ? parseTradeMarkup(String(item.name)) : undefined,
    typeLine: parseTradeMarkup(String(item.typeLine ?? item.baseType ?? item.name ?? 'Item')),
    baseType: item.baseType ? parseTradeMarkup(String(item.baseType)) : undefined,
    rarity: String(item.rarity ?? 'Normal'),
    ilvl: typeof item.ilvl === 'number' ? item.ilvl : undefined,
    icon: typeof item.icon === 'string' ? item.icon : undefined,
    w: typeof item.w === 'number' ? item.w : undefined,
    h: typeof item.h === 'number' ? item.h : undefined,
    corrupted: Boolean(item.corrupted || item.duplicated),
    identified: item.identified !== false,
    stackSize,
    properties: props,
    requirements: normalizeRichLines(item.requirements).map((r) => ({ label: r.label, value: r.value })),
    enchantMods: asStringArray(item.enchantMods),
    runeMods: asStringArray(item.runeMods),
    implicitMods: asStringArray(item.implicitMods),
    explicitMods: asStringArray(item.explicitMods),
    craftedMods: asStringArray(item.craftedMods),
    fracturedMods: asStringArray(item.fracturedMods),
    desecratedMods: asStringArray(item.desecratedMods),
    mutatedMods: asStringArray(item.mutatedMods),
    pseudoMods: asStringArray(item.pseudoMods),
    veiledMods: asStringArray(item.veiledMods),
    note: item.note ? parseTradeMarkup(String(item.note)) : undefined,
  } as NormalizedTradeItem;
}

export function normalizeFetchEntry(entry: any): TradeListing | null {
  if (!entry || typeof entry !== 'object' || !entry.item || !entry.listing) return null;
  const listing = entry.listing;
  const priceRaw = listing.price;
  const price =
    priceRaw && typeof priceRaw.amount === 'number' && priceRaw.currency
      ? { amount: priceRaw.amount, currency: String(priceRaw.currency) }
      : undefined;
  const fee = typeof listing.fee === 'number' && Number.isFinite(listing.fee) ? listing.fee : undefined;
  // Instant Buyout listings carry a gold fee / hideout token and no whisper;
  // In Person listings always carry a whisper for the seller.
  const instant = Boolean(
    fee != null || listing.hideout_token || (!listing.whisper && listing.account?.online == null),
  );
  return {
    id: String(entry.id ?? ''),
    price,
    account: normalizeAccount(listing.account),
    indexed: listing.indexed ? String(listing.indexed) : undefined,
    whisper: listing.whisper ? String(listing.whisper) : undefined,
    stash: listing.stash ? { name: listing.stash.name, x: listing.stash.x, y: listing.stash.y } : undefined,
    ...(instant ? { instant: true } : {}),
    ...(fee != null ? { fee } : {}),
    ...(typeof listing.hideout_token === 'string' && listing.hideout_token ? { hideoutReady: true } : {}),
    item: normalizeItem(entry.item),
    gone: Boolean(entry.gone),
  };
}

const FETCH_CHUNK = 10;
const MAX_FETCH_IDS = 30;

export async function fetchListings(
  gameInput: unknown,
  idsInput: unknown,
  queryIdInput: unknown,
): Promise<{ listings: TradeListing[]; partial?: boolean; rateLimit?: RateLimitInfo }> {
  const game = requireGame(gameInput);
  const queryId = String(queryIdInput ?? '');
  if (!queryId) throw new UpstreamError('Missing query id.', 400);
  const allIds = Array.isArray(idsInput) ? idsInput.map(String).filter(Boolean).slice(0, MAX_FETCH_IDS) : [];
  if (!allIds.length) return { listings: [] };

  const listings: TradeListing[] = [];
  let rateLimit: RateLimitInfo | undefined;
  let partial = false;
  for (let i = 0; i < allIds.length; i += FETCH_CHUNK) {
    const chunk = allIds.slice(i, i + FETCH_CHUNK);
    // Signed-in fetches mint hideout tokens, so keep their cache separate.
    const authTag = tradeSessionCookie ? `auth${tradeAuthGeneration}` : 'anon';
    const key = `trade:fetch:${game}:${authTag}:${queryId}:${chunk.join(',')}`;
    try {
      const { value, cached } = await cache.getOrSet(
        key,
        30_000,
        async () => {
          const base = game === 'poe1' ? 'https://www.pathofexile.com/api/trade' : 'https://www.pathofexile.com/api/trade2';
          const url = `${base}/fetch/${chunk.map(encodeURIComponent).join(',')}?query=${encodeURIComponent(queryId)}`;
          const { data, headers } = await httpJson<{ result?: unknown[] }>(
            url,
            tradeSessionCookie ? { headers: { Cookie: `POESESSID=${tradeSessionCookie}` } } : undefined,
          );
          rateLimit = noteRateLimit(game, headers);
          const rawEntries = data.result ?? [];
          rememberHideoutTokens(game, rawEntries);
          return rawEntries.map(normalizeFetchEntry).filter((x): x is TradeListing => Boolean(x));
        },
        { staleMs: 30_000, allowStaleOnError: false },
      );
      if (!cached) rateLimit = rateLimit ?? getLastRateLimit(game);
      listings.push(...value);
    } catch (error) {
      if (listings.length === 0) throw error;
      partial = true;
      break;
    }
    if (i + FETCH_CHUNK < allIds.length) await sleep(120);
  }
  return { listings, ...(partial ? { partial: true } : {}), ...(rateLimit ? { rateLimit } : {}) };
}

// ───────────────────────── Bulk exchange ─────────────────────────

export async function fetchBulkExchange(
  gameInput: unknown,
  leagueInput: unknown,
  haveInput: unknown,
  wantInput: unknown,
): Promise<{ offers: BulkOffer[]; total: number; rateLimit?: RateLimitInfo }> {
  const game = requireGame(gameInput);
  const league = requireLeague(leagueInput);
  const have = Array.isArray(haveInput) ? haveInput.map(String).filter(Boolean).slice(0, 5) : [];
  const want = Array.isArray(wantInput) ? wantInput.map(String).filter(Boolean).slice(0, 5) : [];
  if (!have.length || !want.length) throw new UpstreamError('Pick at least one currency to give and one to receive.', 400);
  const body = {
    exchange: {
      status: { option: 'online' },
      have,
      want,
    },
  };
  const { data, headers } = await httpJson<any>(tradeExchangeUrl(game, league), { method: 'POST', body });
  const rateLimit = noteRateLimit(game, headers);
  const offers = normalizeBulkResponse(data);
  return { offers, total: offers.length, rateLimit };
}

/**
 * Normalize a `/api/trade/exchange` (or `trade2`) response into flat offers.
 * Exported separately so it can be unit-tested without hitting GGG.
 */
export function normalizeBulkResponse(data: any): BulkOffer[] {
  const resultObj = data?.result ?? {};
  const entries: any[] = Array.isArray(resultObj) ? resultObj : Object.values(resultObj);
  const offers: BulkOffer[] = [];
  for (const entry of entries) {
    const listing = entry?.listing;
    if (!listing || !Array.isArray(listing.offers)) continue;
    for (const offer of listing.offers) {
      const payAmount = Number(offer?.exchange?.amount);
      const getAmount = Number(offer?.item?.amount);
      const payCurrency = String(offer?.exchange?.currency ?? '');
      const getCurrency = String(offer?.item?.currency ?? '');
      if (!Number.isFinite(payAmount) || !Number.isFinite(getAmount) || payAmount <= 0 || !payCurrency || !getCurrency) continue;
      const template = String(listing.whisper ?? '');
      const getWhisper = String(offer?.item?.whisper ?? '{0}');
      const payWhisper = String(offer?.exchange?.whisper ?? '{0}');
      let whisper = template;
      if (whisper.includes('{0}') || whisper.includes('{1}')) {
        whisper = fillBulkWhisper(whisper, getAmount, getWhisper, payAmount, payWhisper);
      }
      offers.push({
        id: String(entry.id ?? ''),
        account: normalizeAccount(listing.account),
        indexed: listing.indexed ? String(listing.indexed) : undefined,
        pay: { amount: payAmount, currency: payCurrency },
        get: { amount: getAmount, currency: getCurrency },
        stock: Number(offer?.item?.stock ?? 0),
        whisper,
        template,
        getWhisper,
        payWhisper,
        rate: getAmount / payAmount,
      });
    }
  }
  offers.sort((a, b) => b.rate - a.rate);
  return offers;
}

/** Expose normalized market price for an item (not currently used directly). */
export async function resolveTradeItem(gameInput: unknown, leagueInput: unknown, query: unknown): Promise<TradeListing[]> {
  const res = await searchTrade(gameInput, leagueInput, query);
  if (!res.result.length) return [];
  const fetched = await fetchListings(gameInput, res.result.slice(0, 20), res.id);
  return fetched.listings;
}

export function tradeHeaderHint(headers: Record<string, unknown>, name: string): string | undefined {
  return getHeader(headers as never, name);
}
