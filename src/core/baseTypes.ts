import type { ParsedItem } from './types';

/**
 * Extract the flat list of base type names from GGG's trade `/data/items`
 * response. Entries include both plain bases ({ type: "Amethyst Ring" }) and
 * uniques ({ type: "Gold Ring", name: "Andvarius", flags: { unique: true } });
 * the `type` field of uniques is still their base type.
 */
export function extractBaseTypes(payload: unknown): string[] {
  const result = (payload as { result?: unknown } | null)?.result;
  if (!Array.isArray(result)) return [];
  const seen = new Set<string>();
  for (const group of result) {
    if (!group || typeof group !== 'object') continue;
    const entries = (group as { entries?: unknown }).entries;
    if (!Array.isArray(entries)) continue;
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const type = (entry as { type?: unknown }).type;
      if (typeof type !== 'string') continue;
      const clean = type.trim();
      if (!clean || /^\[DNT\]/i.test(clean)) continue;
      seen.add(clean);
    }
  }
  return [...seen];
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

/**
 * Return a copy of the item with the trade-site base type resolved for Magic
 * items. Non-magic items, and magic items that do not match a known base type,
 * are returned unchanged.
 */
export function withResolvedBaseType(item: ParsedItem, baseTypes: readonly string[]): ParsedItem {
  if (item.rarity !== 'magic' || !baseTypes.length) return item;
  const source = item.baseType || item.name || '';
  const resolved = resolveMagicBaseType(source, baseTypes);
  if (!resolved || resolved === item.baseType) return item;
  return { ...item, baseType: resolved, typeLine: resolved };
}
