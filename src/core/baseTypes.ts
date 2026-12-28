import type { ItemCategory, ParsedItem } from './types';

/** Official `/data/items` base types keyed by API item group (armour, weapon, accessory, gem, …). */
export type TradeBaseTypeGroups = Record<string, string[]>;

export interface TradeBaseTypeCatalog {
  /** Flat deduplicated list across all groups (used as a fallback for older payloads). */
  baseTypes: string[];
  /** Base types grouped by the API's item category id. */
  baseTypesByGroup: TradeBaseTypeGroups;
}

export const EMPTY_TRADE_BASE_TYPE_CATALOG: TradeBaseTypeCatalog = { baseTypes: [], baseTypesByGroup: {} };

function cleanEntryType(entry: unknown): string | null {
  if (!entry || typeof entry !== 'object') return null;
  const type = (entry as { type?: unknown }).type;
  if (typeof type !== 'string') return null;
  const clean = type.trim();
  if (!clean || /^\[DNT\]/i.test(clean)) return null;
  return clean;
}

/**
 * Extract base type names grouped by GGG's `/data/items` group id.
 *
 * Entries include both plain bases ({ type: "Amethyst Ring" }) and uniques
 * ({ type: "Gold Ring", name: "Andvarius", flags: { unique: true } }); the
 * `type` field of uniques is still their base type. Keeping the group lets us
 * resolve a Magic item against only the relevant item class, so an affix such
 * as "of Convalescence" cannot match the gem base type "Convalescence" when
 * searching an armour piece.
 */
export function extractBaseTypesByGroup(payload: unknown): TradeBaseTypeGroups {
  const result = (payload as { result?: unknown } | null)?.result;
  if (!Array.isArray(result)) return {};
  const groups: TradeBaseTypeGroups = {};
  for (const group of result) {
    if (!group || typeof group !== 'object') continue;
    const entries = (group as { entries?: unknown }).entries;
    if (!Array.isArray(entries)) continue;
    const rawId = (group as { id?: unknown }).id;
    const id = typeof rawId === 'string' && rawId.trim() ? rawId.trim().toLowerCase() : 'other';
    const bucket = (groups[id] ??= []);
    const seen = new Set(bucket);
    for (const entry of entries) {
      const clean = cleanEntryType(entry);
      if (!clean || seen.has(clean)) continue;
      seen.add(clean);
      bucket.push(clean);
    }
  }
  return groups;
}

/** Extract the flat, deduplicated base-type list from GGG's `/data/items` response. */
export function extractBaseTypes(payload: unknown): string[] {
  return buildBaseTypeCatalog(payload).baseTypes;
}

/** Build both the grouped and flat base-type catalog from `/data/items`. */
export function buildBaseTypeCatalog(payload: unknown): TradeBaseTypeCatalog {
  const baseTypesByGroup = extractBaseTypesByGroup(payload);
  const seen = new Set<string>();
  const baseTypes: string[] = [];
  for (const bases of Object.values(baseTypesByGroup)) {
    for (const base of bases) {
      if (seen.has(base)) continue;
      seen.add(base);
      baseTypes.push(base);
    }
  }
  return { baseTypes, baseTypesByGroup };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Resolve the real base type of a Magic item from its display name, e.g.
 *   "Frosted Amethyst Ring of the Salamander" -> "Amethyst Ring"
 *   "Prospero's Coin - Intricate Sigils"     -> "Prospero's Coin"
 * The longest matching base type wins so "Amethyst Ring" is preferred over
 * any shorter base name that also appears in the line.
 */
export function resolveMagicBaseType(displayName: string, baseTypes: readonly string[]): string | null {
  const name = displayName.trim();
  if (!name) return null;
  const lower = name.toLowerCase();
  let best: string | null = null;
  for (const base of baseTypes) {
    if (!base || base.length <= (best?.length ?? 0)) continue;
    const needle = base.toLowerCase();
    if (!lower.includes(needle)) continue;
    const re = new RegExp(`(?<![a-z0-9])${escapeRegExp(needle)}(?![a-z0-9])`, 'i');
    if (re.test(name)) best = base;
  }
  return best;
}

function normalizeItemClass(itemClass: string | undefined): string {
  return (itemClass ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function groupsForItemClass(itemClass: string | undefined): string[] {
  const cls = normalizeItemClass(itemClass);
  if (!cls) return [];
  const groups = new Set<string>();
  const add = (pattern: RegExp, ids: readonly string[]) => {
    if (!pattern.test(cls)) return;
    for (const id of ids) groups.add(id);
  };

  add(/\b(ring|amulet|belt|trinket|coin)s?\b/, ['accessory']);
  add(/\b(helmet|body armour|glove|boot|shield|buckler|foc(?:us|i)|quiver)s?\b/, ['armour']);
  add(
    /\b(claw|dagger|wand|sceptre|stave|staff|sword|axe|mace|bow|crossbow|spear|flail|quartersta(?:ff|ves)|fishing rod|trap|talisman)s?\b/,
    ['weapon'],
  );
  add(/\bjewels?\b/, ['jewel']);
  add(/\btinctures?\b/, ['tincture']);
  add(/\b(flasks?|charms?)\b/, ['flask']);
  add(/\b(waystones?|tablets?|maps?|baryas?)\b/, ['map']);
  add(/\bmap fragments?\b/, ['map']);
  add(/\b(logbooks?)\b/, ['map', 'logbook']);
  add(/\bgems?\b/, ['gem']);
  add(/\bdivination cards?\b/, ['card']);
  add(/\bcurrency\b/, ['currency']);
  add(/\brelics?\b/, ['sanctum']);
  add(/\bwombgifts?\b/, ['wombgift']);
  add(/\bidols?\b/, ['idol']);
  add(/\bcorpses?\b/, ['corpse']);
  add(/\bgrafts?\b/, ['graft']);
  add(/\bcharts?\b/, ['chart']);
  add(/\bviscera\b/, ['viscera']);
  add(/\benshrouded\b/, ['enshrouded']);
  add(/\bheist equipment\b/, ['heistequipment']);
  add(/\b(blueprints?|contracts?)\b/, ['heistmission']);
  return [...groups];
}

function groupsForCategory(category: ItemCategory): string[] {
  switch (category) {
    case 'weapon':
      return ['weapon'];
    case 'armour':
    case 'quiver':
      return ['armour'];
    case 'accessory':
      return ['accessory'];
    case 'jewel':
      return ['jewel'];
    case 'flask':
      return ['flask', 'tincture'];
    case 'gem':
      return ['gem'];
    case 'currency':
      return ['currency'];
    case 'map':
    case 'tablet':
      return ['map', 'logbook'];
    case 'card':
      return ['card'];
    default:
      return [];
  }
}

/**
 * Groups that can contain Magic items, used when a PoE 1 copy has no Item
 * Class line (the parser's category heuristics can misread base names such as
 * "Rusted Hatchet" or "Jewelled Foil"). Gems, currency, cards and monsters are
 * excluded so their names cannot shadow equipment base types.
 */
const MAGIC_FALLBACK_GROUPS = [
  'weapon',
  'armour',
  'accessory',
  'jewel',
  'flask',
  'tincture',
  'map',
  'logbook',
  'leaguestone',
  'heistequipment',
  'sanctum',
  'idol',
  'corpse',
  'wombgift',
  'enshrouded',
  'chart',
  'graft',
  'viscera',
];

/**
 * Trade API item groups a Magic item can belong to. Uses the clipboard
 * `Item Class` when present. If a class label exists but is unrecognised, the
 * parser's inferred category is used. PoE 1 copies without an Item Class line
 * search all magic-capable equipment groups instead of trusting heuristics on
 * the full magic display name.
 */
export function tradeGroupsForItem(item: ParsedItem): string[] {
  const fromClass = groupsForItemClass(item.itemClass);
  if (fromClass.length) return fromClass;
  if (normalizeItemClass(item.itemClass)) {
    const fromCategory = groupsForCategory(item.category);
    if (fromCategory.length) return fromCategory;
  }
  return [...MAGIC_FALLBACK_GROUPS];
}

function candidateBaseTypes(item: ParsedItem, catalog: TradeBaseTypeCatalog): readonly string[] {
  const groupIds = Object.keys(catalog.baseTypesByGroup);
  if (!groupIds.length) return catalog.baseTypes;
  const allowed = new Set<string>(tradeGroupsForItem(item));
  const candidates: string[] = [];
  for (const id of groupIds) {
    if (!allowed.has(id)) continue;
    const bases = catalog.baseTypesByGroup[id];
    if (bases?.length) candidates.push(...bases);
  }
  return candidates;
}

/**
 * Return a copy of the item with the trade-site base type resolved for Magic
 * items. Non-magic items, and magic items that do not match a known base type,
 * are returned unchanged.
 *
 * Pass the grouped catalog from `/api/trade/items` so candidates are limited
 * to the item's own class/category. A flat string array is still accepted as a
 * legacy fallback and searches every base type.
 */
export function withResolvedBaseType(item: ParsedItem, source: TradeBaseTypeCatalog | readonly string[]): ParsedItem {
  if (item.rarity !== 'magic') return item;
  const catalog: TradeBaseTypeCatalog = Array.isArray(source)
    ? { baseTypes: [...source], baseTypesByGroup: {} }
    : (source as TradeBaseTypeCatalog);
  const candidates = candidateBaseTypes(item, catalog);
  if (!candidates.length) return item;
  const displayName = item.baseType || item.name || '';
  const resolved = resolveMagicBaseType(displayName, candidates);
  if (!resolved || resolved === item.baseType) return item;
  return { ...item, baseType: resolved, typeLine: resolved };
}
