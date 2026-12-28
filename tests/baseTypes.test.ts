import { describe, expect, it } from 'vitest';
import { extractBaseTypes, resolveMagicBaseType, withResolvedBaseType } from '../src/core/baseTypes';
import { parseItem } from '../src/core/itemParser';
import { buildStatFilters } from '../src/core/stats';
import { buildTradeQuery } from '../src/core/tradeQuery';
import type { TradeStat } from '../src/core/types';

const COIN_TEXT = `Item Class: Coin
Rarity: Magic
Prospero's Coin - Intricate Sigils
--------
Item Level: 81
--------
{ Prefix Modifier "" (Tier: 2) }
15(15-20)% increased Blind Effect
{ Suffix Modifier "- Intricate Sigils" (Tier: 1) — Charm }
+1 Charm Slot
Corrupted`;

const MAGIC_RING_TEXT = `Item Class: Rings
Rarity: Magic
Frosted Amethyst Ring of the Salamander
--------
Item Level: 55
--------
+9% to Chaos Resistance (implicit)`;

const STATS: TradeStat[] = [
  { id: 'explicit.stat_554899692', text: '# Charm Slot (Global)', type: 'explicit' },
  { id: 'explicit.stat_1585769763', text: '#% increased Blind Effect', type: 'explicit' },
];

describe('PoE 2 Coin items', () => {
  it("parses a magic Prospero's Coin with the real base type, not the affix line", () => {
    const item = parseItem(COIN_TEXT);
    expect(item.game).toBe('poe2');
    expect(item.itemClass).toBe('Coin');
    expect(item.rarity).toBe('magic');
    expect(item.name).toBe("Prospero's Coin - Intricate Sigils");
    expect(item.baseType).toBe("Prospero's Coin");
    expect(item.category).toBe('accessory');
    expect(item.itemLevel).toBe(81);
    expect(item.isCorrupted).toBe(true);
    expect(item.mods.map((m) => m.text)).toEqual(['15% increased Blind Effect', '+1 Charm Slot']);
  });

  it('builds a trade query with type "Prospero\'s Coin" and Magic rarity', () => {
    const item = parseItem(COIN_TEXT);
    const built = buildStatFilters(item, STATS, 'quick');
    const query = buildTradeQuery(item, built.filters, { profile: 'quick' });
    expect(query.query.type).toBe("Prospero's Coin");
    expect(query.query.name).toBeUndefined();
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.rarity.option).toBe('magic');
    expect(typeFilters.category).toBeUndefined();
    expect(query.query.stats[0].filters).toEqual([{ id: 'explicit.stat_554899692', value: { min: 1 } }]);
  });

});

describe('magic item base type resolution', () => {
  const baseTypes = ['Ring', 'Amethyst Ring', 'Two-Stone Ring', "Prospero's Coin", 'Sapphire Ring'];

  it('extracts deduplicated base types from the trade /data/items payload', () => {
    const payload = {
      result: [
        {
          id: 'accessory',
          entries: [
            { type: 'Amethyst Ring' },
            { type: 'Gold Ring', text: 'Andvarius Gold Ring', name: 'Andvarius', flags: { unique: true } },
            { type: "Prospero's Coin" },
            { type: '[DNT] Hidden Base' },
          ],
        },
        { id: 'weapon', entries: [{ type: 'Amethyst Ring' }, { type: '  ' }] },
      ],
    };
    expect(extractBaseTypes(payload).sort()).toEqual(["Prospero's Coin", 'Amethyst Ring', 'Gold Ring'].sort());
    expect(extractBaseTypes(null)).toEqual([]);
  });

  it('picks the longest matching base type in a magic display name', () => {
    expect(resolveMagicBaseType('Frosted Amethyst Ring of the Salamander', baseTypes)).toBe('Amethyst Ring');
    expect(resolveMagicBaseType("Prospero's Coin - Intricate Sigils", baseTypes)).toBe("Prospero's Coin");
    // Partial words must not match ("Ring" inside "Ringmail").
    expect(resolveMagicBaseType('Frosted Ringmail of Testing', baseTypes)).toBeNull();
  });

  it('rewrites a magic ring base type before building the trade query', () => {
    const item = parseItem(MAGIC_RING_TEXT);
    expect(item.baseType).toBe('Frosted Amethyst Ring of the Salamander');
    const resolved = withResolvedBaseType(item, baseTypes);
    expect(resolved.baseType).toBe('Amethyst Ring');
    expect(resolved.typeLine).toBe('Amethyst Ring');
    const query = buildTradeQuery(resolved, [], { profile: 'quick' });
    expect(query.query.type).toBe('Amethyst Ring');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('magic');
    // Original item object is not mutated.
    expect(item.baseType).toBe('Frosted Amethyst Ring of the Salamander');
  });

  it('leaves non-magic items and unmatched magic items unchanged', () => {
    const rare = parseItem(`Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 82`);
    expect(withResolvedBaseType(rare, baseTypes)).toBe(rare);
    const magic = parseItem(MAGIC_RING_TEXT);
    expect(withResolvedBaseType(magic, ['Some Other Base'])).toBe(magic);
    expect(withResolvedBaseType(magic, [])).toBe(magic);
  });
});
