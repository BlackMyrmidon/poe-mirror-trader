import type { ItemCategory, ParsedItem, Rarity } from './types';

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
