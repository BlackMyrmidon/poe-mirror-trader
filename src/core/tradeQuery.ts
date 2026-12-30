import { CATEGORY_TO_TRADE_OPTION, DEFAULT_LISTING_AGE } from './constants';
import { tradeCategoryOption } from './tradeCategory';
import type { ListingAge, ListingType, ParsedItem, ProfileId, StatFilter, TradeQuery } from './types';

export interface BuildQueryOptions {
  profile: ProfileId;
  listingType?: ListingType;
  /** Hide listings older than this age. Defaults to 12 hours; `any` ignores age. */
  listingAge?: ListingAge;
  currency?: string;
  priceMin?: number;
  priceMax?: number;
  /** Skip ilvl / quality constraints (used by Market search). */
  relaxItemFilters?: boolean;
}

function setFilter(filters: Record<string, unknown>, path: string[], value: unknown): void {
  let node = filters;
  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (typeof node[key] !== 'object' || node[key] == null) node[key] = {};
    node = node[key] as Record<string, unknown>;
  }
  const last = path[path.length - 1];
  if (value === undefined || value === null || value === '') return;
  // Do not overwrite an existing group object when placing a leaf.
  if (typeof node[last] === 'object' && node[last] != null && typeof value === 'object' && !Array.isArray(value)) {
    node[last] = { ...(node[last] as object), ...(value as object) };
  } else {
    node[last] = value;
  }
}

export function emptyTradeQuery(listingType: ListingType = 'online'): TradeQuery {
  return {
    query: {
      status: { option: listingType ?? 'online' },
      stats: [{ type: 'and', filters: [] }],
      filters: {},
    },
    sort: { price: 'asc' },
  };
}

/**
 * Build an official trade-site query from a parsed item + selected filters.
 */
export function buildTradeQuery(item: ParsedItem, filters: StatFilter[], opts: BuildQueryOptions): TradeQuery {
  const q = emptyTradeQuery(opts.listingType ?? 'online');
  const { query } = q;
  const profile = opts.profile;

  const isEquipment = !['currency', 'card', 'gem'].includes(item.category);
  const isUnique = item.rarity === 'unique';
  const isRare = item.rarity === 'rare';
  const isMagic = item.rarity === 'magic';
  const isNormal = item.rarity === 'normal';

  // Current clipboard copies in both games include the general Item Class
  // (for example "Daggers" for a Storm Dagger or "Staves" for a PoE 1 staff).
  // Search that specific trade category instead of the exact base type so a
  // lookup expands to comparable items of the same class. Older PoE 1 copies
  // without an Item Class line can still infer an unambiguous category from
  // the base type. Broad categories (for example `weapon` or `flask`),
  // non-equipment classes and ambiguous base types keep the exact base type.
  const categoryCandidate =
    !isUnique && profile !== 'crafting' && (item.game === 'poe1' || item.itemClass) ? tradeCategoryOption(item) : null;
  const useItemClassCategory = Boolean(
    categoryCandidate &&
    categoryCandidate.includes('.') &&
    ['weapon', 'armour', 'accessory', 'jewel', 'flask', 'quiver'].includes(item.category),
  );

  // Name / base type.
  if (isUnique) {
    query.name = item.name ?? item.baseType;
    if (item.baseType) query.type = item.baseType;
  } else if (!useItemClassCategory) {
    query.type = item.baseType;
  }

  // Rarity + category.
  const typeFilters: Record<string, any> = {};
  if (isUnique) {
    typeFilters.rarity = { option: item.isFoil && item.game === 'poe2' ? 'uniquefoil' : 'unique' };
  } else if (isRare || isMagic || isNormal) {
    if (profile === 'crafting') {
      if (item.game === 'poe1') typeFilters.rarity = { option: 'nonunique' };
      else typeFilters.rarity = { option: isNormal ? 'normal' : isMagic ? 'magic' : isRare ? 'rare' : 'nonunique' };
    } else {
      typeFilters.rarity = { option: isRare ? 'rare' : isMagic ? 'magic' : 'normal' };
    }
  }
  if (useItemClassCategory && categoryCandidate) {
    typeFilters.category = { option: categoryCandidate };
  } else if (!isUnique && !isRare && !isMagic && !isNormal) {
    const category =
      item.category === 'currency' && item.itemClass && /^wombgifts?$/i.test(item.itemClass.trim())
        ? 'wombgift'
        : CATEGORY_TO_TRADE_OPTION[item.game][item.category];
    if (category) typeFilters.category = { option: category };
    if (item.category === 'currency' && category === 'currency') typeFilters.rarity = undefined;
  }

  // Item level constraints. Item quality (including the quality already baked
  // into displayed DPS / armour values) is only used for those calculations
  // and is intentionally left out of the trade query and trade-site link.
  if (!opts.relaxItemFilters) {
    // Item level matters for crafting bases and exact matches, but requiring it
    // on ordinary rare price checks removes too many comparable listings.
    if (item.itemLevel != null && isEquipment && (profile === 'exact' || profile === 'crafting')) {
      typeFilters.ilvl = { ...(typeFilters.ilvl ?? {}), min: item.itemLevel };
    }
  }
  if (Object.keys(typeFilters).length) {
    setFilter(query.filters, ['type_filters', 'filters'], typeFilters);
  }

  // Gem level.
  if (item.category === 'gem' && item.gemLevel != null && profile !== 'broad' && !opts.relaxItemFilters) {
    setFilter(query.filters, ['misc_filters', 'filters', 'gem_level'], { min: item.gemLevel });
  }

  // Corruption / mirror state only when exact matching.
  if (isEquipment && profile === 'exact' && !opts.relaxItemFilters) {
    if (item.isCorrupted) {
      setFilter(query.filters, ['misc_filters', 'filters', 'corrupted'], { option: 'true' });
    } else {
      setFilter(query.filters, ['misc_filters', 'filters', 'corrupted'], { option: 'false' });
    }
  }

  // Stats (never in crafting-base mode). Derived DPS / defence options are
  // sent as official equipment thresholds instead of trade stats.
  if (profile !== 'crafting') {
    const enabled = filters.filter((f) => f.enabled);
    const statFilters: Array<{ id: string; value?: { min?: number; max?: number } }> = [];
    for (const f of enabled) {
      const value: { min?: number; max?: number } = {};
      if (typeof f.min === 'number' && Number.isFinite(f.min)) value.min = f.min;
      if (typeof f.max === 'number' && Number.isFinite(f.max)) value.max = f.max;
      if (f.tradeGroup && f.tradeFilterId) {
        if (Object.keys(value).length) {
          setFilter(query.filters, [f.tradeGroup, 'filters', f.tradeFilterId], value);
        }
        continue;
      }
      statFilters.push({
        id: f.statId,
        ...(Object.keys(value).length ? { value } : {}),
      });
    }
    // Multiple item modifiers can map to the same trade stat (e.g. two
    // "#% more Spell Damage" lines). Merge them into one filter so the query
    // never sends duplicate stat ids; keep the tightest lower/upper bound.
    const mergedStats = new Map<string, { id: string; value?: { min?: number; max?: number } }>();
    for (const entry of statFilters) {
      const existing = mergedStats.get(entry.id);
      if (!existing) {
        mergedStats.set(entry.id, { id: entry.id, ...(entry.value ? { value: { ...entry.value } } : {}) });
        continue;
      }
      if (!entry.value) continue;
      const prev = existing.value ?? {};
      const value: { min?: number; max?: number } = { ...prev, ...entry.value };
      if (prev.min != null && entry.value.min != null) value.min = Math.max(prev.min, entry.value.min);
      if (prev.max != null && entry.value.max != null) value.max = Math.min(prev.max, entry.value.max);
      existing.value = value;
    }
    query.stats = [{ type: 'and', filters: [...mergedStats.values()] }];
  } else {
    query.stats = [{ type: 'and', filters: [] }];
  }

  // Trade filters: price currency / range.
  const tradeFilters: Record<string, any> = {};
  if (opts.currency) {
    // "equivalent" is the official trade-site Orb Equivalent option: omit
    // `option` so min/max are compared across currencies in equivalent units.
    tradeFilters.price = opts.currency === 'equivalent' ? {} : { option: opts.currency };
    if (typeof opts.priceMin === 'number') tradeFilters.price.min = opts.priceMin;
    if (typeof opts.priceMax === 'number') tradeFilters.price.max = opts.priceMax;
  } else if (typeof opts.priceMin === 'number' || typeof opts.priceMax === 'number') {
    const primary = item.game === 'poe1' ? 'chaos' : 'divine';
    tradeFilters.price = { option: primary };
    if (typeof opts.priceMin === 'number') tradeFilters.price.min = opts.priceMin;
    if (typeof opts.priceMax === 'number') tradeFilters.price.max = opts.priceMax;
  }
  const listingAge = opts.listingAge ?? DEFAULT_LISTING_AGE;
  if (listingAge !== 'any') {
    tradeFilters.indexed = { option: listingAge };
  }
  if (Object.keys(tradeFilters).length) {
    setFilter(query.filters, ['trade_filters', 'filters'], tradeFilters);
  }

  return q;
}

export interface MarketSearchForm {
  name: string;
  type: string;
  category: string;
  rarity: string;
  ilvlMin?: number;
  qualityMin?: number;
  priceMin?: number;
  priceMax?: number;
  priceCurrency?: string;
  onlineOnly: boolean;
  term?: string;
}

export function buildMarketQuery(form: MarketSearchForm): TradeQuery {
  const q = emptyTradeQuery(form.onlineOnly ? 'online' : 'any');
  const { query } = q;
  if (form.name.trim()) query.name = form.name.trim();
  if (form.type.trim()) query.type = form.type.trim();
  if (form.term?.trim()) query.term = form.term.trim();

  const typeFilters: Record<string, any> = {};
  if (form.category) typeFilters.category = { option: form.category };
  if (form.rarity && !form.category) {
    typeFilters.rarity = { option: form.rarity };
  } else if (form.rarity && form.category) {
    typeFilters.rarity = { option: form.rarity };
  }
  if (form.ilvlMin != null && Number.isFinite(form.ilvlMin)) typeFilters.ilvl = { min: form.ilvlMin };
  if (form.qualityMin != null && Number.isFinite(form.qualityMin)) typeFilters.quality = { min: form.qualityMin };
  if (Object.keys(typeFilters).length) setFilter(query.filters, ['type_filters', 'filters'], typeFilters);

  if (form.priceMin != null || form.priceMax != null) {
    const currency = form.priceCurrency || 'chaos';
    const price: Record<string, any> = currency === 'equivalent' ? {} : { option: currency };
    if (form.priceMin != null && Number.isFinite(form.priceMin)) price.min = form.priceMin;
    if (form.priceMax != null && Number.isFinite(form.priceMax)) price.max = form.priceMax;
    setFilter(query.filters, ['trade_filters', 'filters', 'price'], price);
  }
  return q;
}

export function queryIsEmpty(query: TradeQuery, form?: MarketSearchForm): boolean {
  if (form) {
    return !form.name.trim() && !form.type.trim() && !form.category && !form.term?.trim() && !form.rarity;
  }
  const q = query.query;
  return !q.name && !q.type && !q.term && !q.stats?.[0]?.filters?.length;
}
