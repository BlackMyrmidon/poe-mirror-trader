import { tradeApiBase } from '../src/core/constants';
import type { GameId, TradeAuthState, TravelResult } from '../src/core/types';
import { httpRequest } from './http';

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

export function rememberHideoutTokens(game: GameId, entries: unknown[]): void {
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
      return {
        status: 'failed',
        message: 'Your pathofexile.com session expired. Sign in again in Settings, then search again.',
      };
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
    return {
      status: 'not-signed-in',
      message: 'Sign in to pathofexile.com in Settings to travel directly from Instant Buyout listings.',
    };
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
    return {
      status: 'failed',
      message: result.message || 'Your pathofexile.com session was rejected. Sign in again in Settings.',
    };
  }
  return result;
}

/** Current session cookie, or null when signed out. Used by authenticated /fetch. */
export function getTradeSessionCookie(): string | null {
  return tradeSessionCookie;
}

/** Cache tag that keeps signed-in fetches (with hideout tokens) separate from anonymous ones. */
export function tradeAuthCacheTag(): string {
  return tradeSessionCookie ? `auth${tradeAuthGeneration}` : 'anon';
}
