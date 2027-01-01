import { CURRENCY_ALIASES, CURRENCY_META } from './constants';
import { normalizeCurrencyId, primaryToCurrency, shortCurrency } from './format';
import type { ExchangeOverview, ItemCategory, ParsedItem, Rarity } from './types';

export interface CurrencyLikeItem {
  rarity?: Rarity;
  category?: ItemCategory;
  itemClass?: string;
  baseType?: string;
}

/** Wombgifts use Currency rarity in PoE 2 but are traded as regular listings, not on the Currency Exchange. */
export function isWombgiftItem(item: Pick<CurrencyLikeItem, 'itemClass' | 'baseType'>): boolean {
  return /\bwombgifts?\b/i.test(`${item.itemClass ?? ''} ${item.baseType ?? ''}`);
}

/**
 * True for stackable currency items priced from poe.ninja exchange feeds.
 * Wombgifts are the exception: they have Item Level / Hiveblood requirements,
 * are not listed on poe.ninja, and are priced through normal trade listings.
 */
export function isExchangeCurrencyItem(item: CurrencyLikeItem | null | undefined): boolean {
  if (!item) return false;
  if (isWombgiftItem(item)) return false;
  return item.rarity === 'currency' || item.category === 'currency';
}

export type ParsedItemLike = Pick<ParsedItem, 'rarity' | 'category' | 'itemClass' | 'baseType'>;

export interface WholeCurrencyTrade {
  /** Whole units of the anchor currency spent. */
  payAmount: number;
  /** Anchor currency id: divine on PoE 2, chaos on PoE 1 unless looking up that primary itself. */
  payCurrency: string;
  /** Whole units of the looked-up item received. */
  getAmount: number;
  /** True when the displayed whole-number trade is rounded from the live rate. */
  approximate: boolean;
}

function cleanWhole(value: number): number {
  return Math.max(1, Math.round(value));
}

/**
 * Expensive currencies (for example Divine Orbs) are checked by how much it
 * costs to get one. If rounding the cost to a whole anchor amount is within
 * this tolerance, use "1 item ≈ N anchor" instead of a multi-item ratio such
 * as "12 items ≈ 215 chaos".
 */
export const WHOLE_TRADE_SINGLE_ITEM_TOLERANCE = 0.1;

/**
 * Turn a fractional unit price into a whole-number currency transaction.
 * Cheap items (under one anchor unit) show how many whole items one anchor
 * buys, e.g. an item at 0.25 divine becomes "1 divine = 4 items". Expensive
 * items prefer "1 item ≈ N anchor" when rounding is close (a divine at 17.92
 * chaos becomes "1 div ≈ 18 chaos"); otherwise a small whole-number ratio is
 * used (an item at 2.5 divine becomes "5 divine = 2 items").
 */
export function wholeCurrencyTrade(unitInAnchor: number, anchorCurrency: string): WholeCurrencyTrade | null {
  if (!Number.isFinite(unitInAnchor) || unitInAnchor <= 0) return null;
  const payCurrency = anchorCurrency.trim().toLowerCase();
  if (unitInAnchor <= 1) {
    const exactAmount = 1 / unitInAnchor;
    const amount = Math.round(exactAmount + 1e-9);
    if (amount < 1) return null;
    return {
      payAmount: 1,
      payCurrency,
      getAmount: amount,
      approximate: Math.abs(exactAmount - amount) > 0.01,
    };
  }
  // Expensive currencies: show the cost of one whole unit when rounding to a
  // whole anchor amount is reasonably close (e.g. 1 div ≈ 18 chaos).
  const singleAmount = cleanWhole(unitInAnchor);
  const singleError = Math.abs(singleAmount - unitInAnchor) / unitInAnchor;
  if (singleError <= WHOLE_TRADE_SINGLE_ITEM_TOLERANCE) {
    return {
      payAmount: singleAmount,
      payCurrency,
      getAmount: 1,
      approximate: singleError > 0.0025,
    };
  }
  // Otherwise find a small whole-number ratio (pay / get) that closely
  // matches the unit price, preferring fewer items when equally accurate.
  let best = {
    payAmount: singleAmount,
    getAmount: 1,
    error: singleError,
  };
  for (let getAmount = 1; getAmount <= 12; getAmount++) {
    const payAmount = Math.round(unitInAnchor * getAmount);
    if (payAmount < 1) continue;
    const error = Math.abs(payAmount / getAmount - unitInAnchor) / unitInAnchor;
    if (error < best.error - 1e-12 || (Math.abs(error - best.error) <= 1e-12 && getAmount < best.getAmount)) {
      best = { payAmount, getAmount, error };
    }
    if (error < 1e-9) break;
  }
  return {
    payAmount: best.payAmount,
    payCurrency,
    getAmount: best.getAmount,
    approximate: best.error > 0.0025,
  };
}

/** Pick the main trade currency for a lookup; the primary currency looks up against the secondary one. */
export function currencyTradeAnchor(itemId: string, overview: Pick<ExchangeOverview, 'primary' | 'secondary'>): string {
  return normalizeCurrencyId(itemId) === normalizeCurrencyId(overview.primary) ? overview.secondary : overview.primary;
}

/** Whole-number trade for a currency item in a specific anchor currency. */
export function wholeCurrencyTradeFor(
  unitPrimary: number,
  anchorCurrency: string,
  overview: ExchangeOverview | null | undefined,
): WholeCurrencyTrade | null {
  if (!overview) return null;
  const unitInAnchor =
    normalizeCurrencyId(anchorCurrency) === normalizeCurrencyId(overview.primary)
      ? unitPrimary
      : primaryToCurrency(unitPrimary, anchorCurrency, overview);
  return unitInAnchor == null ? null : wholeCurrencyTrade(unitInAnchor, anchorCurrency);
}

/** Prefer anchors where one unit buys at most this many of the looked-up item. */
export const WHOLE_TRADE_ITEM_SOFT_LIMIT = 100;

/**
 * Pick the main whole-number trade for a lookup. If one primary currency unit
 * would buy an unwieldy number of items (for example 1 div = 1500 Orbs of
 * Augmentation), switch to chaos — the usual transaction currency for cheaper
 * items — so it reads as 1 chaos = 75 Orbs of Augmentation. Very cheap items
 * stay in chaos even if the count is above the soft limit.
 */
export function bestWholeCurrencyTradeFor(
  unitPrimary: number,
  itemId: string,
  overview: ExchangeOverview | null | undefined,
): WholeCurrencyTrade | null {
  if (!overview) return null;
  const baseAnchor = currencyTradeAnchor(itemId, overview);
  const trade = wholeCurrencyTradeFor(unitPrimary, baseAnchor, overview);
  if (!trade) return null;
  if (trade.getAmount <= WHOLE_TRADE_ITEM_SOFT_LIMIT) return trade;
  const secondaryIsSmaller =
    baseAnchor !== overview.secondary &&
    normalizeCurrencyId(baseAnchor) === normalizeCurrencyId(overview.primary) &&
    (() => {
      const units = primaryToCurrency(1, overview.secondary, overview);
      return units != null && units > 1;
    })();
  if (!secondaryIsSmaller) return trade;
  return wholeCurrencyTradeFor(unitPrimary, overview.secondary, overview) ?? trade;
}

/** Short label for core currencies ("div", "chaos"), or null for other exchange items. */
export function coreCurrencyShort(currency: string | undefined): string | null {
  if (!currency) return null;
  const key = currency.trim().toLowerCase();
  const meta = CURRENCY_META[key] ?? CURRENCY_META[CURRENCY_ALIASES[key] ?? ''];
  return meta ? meta.short : null;
}

/** Label for the looked-up currency in a trade line: "div" for Divine Orb, full name otherwise. */
export function currencyLookupLabel(itemId: string, itemName: string): string {
  return coreCurrencyShort(itemId) ?? itemName;
}

/**
 * Human-readable whole-number trade line with the looked-up currency first,
 * e.g. "9 Perfect Essence of Battle ≈ 1 div" or "1 div ≈ 18 chaos".
 */
export function wholeCurrencyTradeText(trade: WholeCurrencyTrade, itemLabel: string): string {
  const equals = trade.approximate ? '≈' : '=';
  return `${trade.getAmount} ${itemLabel} ${equals} ${trade.payAmount} ${shortCurrency(trade.payCurrency)}`;
}

/** Explains rounding for the single-item cost form vs multi-item trades. */
export function wholeCurrencyTradeRoundedNote(trade: WholeCurrencyTrade): string {
  return trade.getAmount === 1 ? 'Rounded to a whole currency amount' : 'Rounded to whole items';
}
