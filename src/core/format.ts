import { CURRENCY_ALIASES, CURRENCY_META, GAMES, slugify } from './constants';
import type { ExchangeItem, ExchangeOverview, GameId, TradePrice } from './types';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function formatAmount(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs === 0) return '0';
  if (abs >= 1_000_000_000) return `${sign}${trim(abs / 1_000_000_000, 2)}b`;
  if (abs >= 1_000_000) return `${sign}${trim(abs / 1_000_000, 2)}m`;
  if (abs >= 100_000) return `${sign}${Math.round(abs).toLocaleString('en-US')}`;
  if (abs >= 10_000) return `${sign}${trim(abs / 1000, 1)}k`;
  if (abs >= 1000) return `${sign}${abs.toLocaleString('en-US', { maximumFractionDigits: abs >= 100 ? 1 : 2 })}`;
  if (abs >= 100) return `${sign}${trim(abs, 1)}`;
  if (abs >= 10) return `${sign}${trim(abs, 2)}`;
  if (abs >= 1) return `${sign}${trim(abs, 2)}`;
  if (abs >= 0.01) return `${sign}${trim(abs, 3)}`;
  return `${sign}${abs.toPrecision(2)}`;
}

function trim(value: number, digits: number): string {
  return value
    .toFixed(digits)
    .replace(/\.0+$|(\.\d*[1-9])0+$/, '$1')
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const CURRENCY_SHORT_NAMES: Record<string, string> = {
  chaos: 'chaos',
  divine: 'div',
  exalted: 'exalted',
  ex: 'ex',
  mirror: 'mirror',
  alch: 'alch',
  aug: 'aug',
  alt: 'alt',
  regal: 'regal',
  transmute: 'transmute',
  annul: 'annul',
  vaal: 'vaal',
  chance: 'chance',
  unknown: '?',
};

export function shortCurrency(currency: string | undefined): string {
  if (!currency) return '?';
  const key = currency.toLowerCase();
  if (CURRENCY_SHORT_NAMES[key]) return CURRENCY_SHORT_NAMES[key];
  const alias = CURRENCY_ALIASES[key];
  if (alias && CURRENCY_SHORT_NAMES[alias]) return CURRENCY_SHORT_NAMES[alias];
  return key.replace(/-orb$/, '').replace(/-/g, ' ');
}

export function currencyTitle(currency: string | undefined): string {
  if (!currency) return 'Unknown currency';
  const key = currency.toLowerCase();
  return (
    CURRENCY_META[key]?.name ??
    CURRENCY_META[CURRENCY_ALIASES[key] ?? '']?.name ??
    currency
      .split(/[-_\s]+/)
      .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
      .join(' ')
  );
}

export function formatPrice(amount: number | null | undefined, currency: string | undefined): string {
  return `${formatAmount(amount)} ${shortCurrency(currency)}`;
}

export function formatSignedPercent(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value > 0 ? '+' : ''}${value.toFixed(value >= 100 || value <= -100 ? 0 : 1)}%`;
}

export function normalizeCurrencyId(currency: string): string {
  const key = currency.trim().toLowerCase();
  return CURRENCY_ALIASES[key] ?? key;
}

export function findExchangeById(
  overview: ExchangeOverview | null | undefined,
  currency: string,
): ExchangeItem | undefined {
  if (!overview) return undefined;
  const raw = currency.trim().toLowerCase();
  const id = normalizeCurrencyId(raw);
  const targetSlug = slugify(raw);
  return overview.items.find((item) => {
    return (
      item.id === raw ||
      item.id === id ||
      item.detailsId === raw ||
      item.detailsId === id ||
      slugify(item.detailsId ?? '') === targetSlug ||
      slugify(item.name) === targetSlug ||
      slugify(item.id) === targetSlug ||
      normalizeCurrencyId(item.id) === id
    );
  });
}

/**
 * Find a currency entry for a parsed item name (e.g. "Divine Orb").
 * Only returns an entry if it is an exchange-traded item with a price.
 */
export function findExchangeMatch(
  overview: ExchangeOverview | null | undefined,
  itemName: string,
): ExchangeItem | undefined {
  if (!overview) return undefined;
  const target = slugify(itemName);
  if (!target) return undefined;
  const exact = overview.items.find((item) => {
    return (
      slugify(item.name) === target ||
      slugify(item.detailsId ?? '') === target ||
      slugify(item.id) === target ||
      normalizeCurrencyId(item.name) === normalizeCurrencyId(itemName)
    );
  });
  if (exact) return exact;
  // Common short names / plural differences.
  const alias = CURRENCY_ALIASES[itemName.trim().toLowerCase()];
  if (alias) {
    return overview.items.find((item) => normalizeCurrencyId(item.id) === alias);
  }
  return undefined;
}

/** Convert an amount in `currency` to the league's primary reference currency. */
export function convertToPrimary(
  amount: number,
  currency: string | undefined,
  overview: ExchangeOverview | null | undefined,
): number | null {
  if (!Number.isFinite(amount)) return null;
  if (!currency) return null;
  if (!overview) return null;
  const raw = currency.trim().toLowerCase();
  if (!raw) return null;
  if (raw === overview.primary) return amount;
  const id = normalizeCurrencyId(raw);
  if (id === overview.primary) return amount;

  const rate = overview.rates[raw] ?? overview.rates[id];
  if (typeof rate === 'number' && rate > 0) return amount / rate;

  const item = findExchangeById(overview, raw);
  if (item && item.primaryValue > 0) return amount * item.primaryValue;
  return null;
}

/** Convert a primary-reference amount into `currency`. */
export function primaryToCurrency(
  amountPrimary: number,
  currency: string | undefined,
  overview: ExchangeOverview | null | undefined,
): number | null {
  if (!Number.isFinite(amountPrimary)) return null;
  if (!currency) return null;
  if (!overview) return null;
  const raw = currency.trim().toLowerCase();
  if (!raw) return null;
  if (raw === overview.primary) return amountPrimary;
  const id = normalizeCurrencyId(raw);
  if (id === overview.primary) return amountPrimary;

  const rate = overview.rates[raw] ?? overview.rates[id];
  if (typeof rate === 'number' && rate > 0) return amountPrimary * rate;

  const item = findExchangeById(overview, raw);
  if (item && item.primaryValue > 0) return amountPrimary / item.primaryValue;
  return null;
}

export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  overview: ExchangeOverview | null | undefined,
): number | null {
  const primary = convertToPrimary(amount, from, overview);
  if (primary == null) return null;
  return primaryToCurrency(primary, to, overview);
}

export function displayValue(
  amountPrimary: number | null | undefined,
  displayCurrency: string,
  overview: ExchangeOverview | null | undefined,
): number | null {
  if (amountPrimary == null) return null;
  return primaryToCurrency(amountPrimary, displayCurrency, overview);
}

/**
 * High-to-low denomination ladders used for adaptive price display. The
 * selected display currency is the largest unit shown; prices below 1 of that
 * currency step down through the lower entries.
 */
const ADAPTIVE_CURRENCY_LADDER: Record<GameId, string[]> = {
  poe1: ['mirror', 'divine', 'chaos', 'exalted', 'alch'],
  poe2: ['mirror', 'divine', 'chaos', 'exalted', 'regal', 'transmute'],
};

export function adaptiveCurrencyLadder(game: GameId, displayCurrency: string): string[] {
  const full = ADAPTIVE_CURRENCY_LADDER[game] ?? [];
  const cur = normalizeCurrencyId(displayCurrency);
  const idx = full.indexOf(cur);
  return idx >= 0 ? full.slice(idx) : [cur];
}

export interface AdaptivePrice {
  amount: number;
  currency: string;
  /** Ready-to-render text such as "4.83 exalted". */
  text: string;
}

/**
 * Choose the largest readable denomination where the price is a whole number
 * (or within 5% of one), starting at the display currency and stepping down
 * the ladder only while the result is fractional or below 1. For example on
 * PoE 2: 0.25 div becomes 5 chaos, 1.5 div becomes 30 chaos, 0.014 div
 * becomes 5 exalted, and sub-regal values step down to Orbs of Transmutation.
 * When no candidate is close to a whole number, the best
 * whole-number candidate in the ladder is used; if every currency is below 1,
 * the lowest currency is shown fractionally.
 */
export function adaptivePrice(
  amountPrimary: number | null | undefined,
  displayCurrency: string,
  overview: ExchangeOverview | null | undefined,
): AdaptivePrice | null {
  if (amountPrimary == null || !Number.isFinite(amountPrimary) || !overview) return null;
  const chain = adaptiveCurrencyLadder(overview.game, displayCurrency || overview.primary);
  let lowestFraction: { currency: string; amount: number } | null = null;
  let bestWhole: { currency: string; amount: number; error: number } | null = null;
  for (const currency of chain) {
    const converted = primaryToCurrency(amountPrimary, currency, overview);
    if (converted == null) continue;
    if (converted < 1) {
      lowestFraction = { currency, amount: converted };
      continue;
    }
    const whole = Math.max(1, Math.round(converted));
    const error = Math.abs(converted - whole) / whole;
    if (!bestWhole || error < bestWhole.error - 1e-12) {
      bestWhole = { currency, amount: whole, error };
    }
    if (error <= 0.05) {
      return { amount: whole, currency, text: `${formatAmount(whole)} ${shortCurrency(currency)}` };
    }
  }
  if (bestWhole) {
    return {
      amount: bestWhole.amount,
      currency: bestWhole.currency,
      text: `${formatAmount(bestWhole.amount)} ${shortCurrency(bestWhole.currency)}`,
    };
  }
  if (lowestFraction) {
    return {
      amount: lowestFraction.amount,
      currency: lowestFraction.currency,
      text: `${formatAmount(lowestFraction.amount)} ${shortCurrency(lowestFraction.currency)}`,
    };
  }
  return null;
}

/** Convert and format a primary-currency amount in one explicit currency. */
export function priceInCurrency(
  amountPrimary: number | null | undefined,
  currency: string,
  overview: ExchangeOverview | null | undefined,
): AdaptivePrice | null {
  if (amountPrimary == null || !Number.isFinite(amountPrimary) || !overview) return null;
  const amount = primaryToCurrency(amountPrimary, currency, overview);
  if (amount == null) return null;
  return { amount, currency, text: `${formatAmount(amount)} ${shortCurrency(currency)}` };
}

export function displayOptionsFor(game: GameId): string[] {
  return game === 'poe1' ? ['chaos', 'divine', 'exalted', 'mirror'] : ['divine', 'exalted', 'chaos', 'mirror'];
}

/** Convert a listing's price into primary reference value. */
export function priceToPrimary(
  price: TradePrice | undefined,
  overview: ExchangeOverview | null | undefined,
): number | null {
  if (!price) return null;
  return convertToPrimary(price.amount, price.currency, overview);
}

/** Trade-site rich text -> plain text. */
export function parseTradeMarkup(text: string): string {
  if (!text) return '';
  return text
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, '$2')
    .replace(/\[([^\]]+)\]/g, '$1')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const seconds = Math.max(0, Math.floor((now - t) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function formatClock(totalMs: number): string {
  const ms = Math.max(0, totalMs);
  const minutes = Math.floor(ms / 60000);
  const seconds = Math.floor((ms % 60000) / 1000);
  const tenths = Math.floor((ms % 1000) / 100);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

export function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function msUntil(iso: string | undefined, fallbackMs: number): number {
  if (!iso) return fallbackMs;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return fallbackMs;
  return Math.max(0, t + fallbackMs - Date.now());
}

export function wikiUrl(game: GameId, name: string): string {
  return GAMES[game].wiki + encodeURIComponent(name.replace(/\s+/g, '_'));
}

export function poedbUrl(game: GameId, name: string): string {
  return GAMES[game].poedb + encodeURIComponent(name);
}

export function displayCurrencyLabel(game: GameId, currency: string): string {
  return `${currencyTitle(currency)} (${shortCurrency(currency)}) · ${GAMES[game].short}`;
}
