import { describe, expect, it } from 'vitest';
import {
  buildBaseTypeCatalog,
  extractBaseTypes,
  extractBaseTypesByGroup,
  resolveMagicBaseType,
  tradeGroupsForItem,
  withResolvedBaseType,
} from '../src/core/baseTypes';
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

const MAGIC_ARCHON_CROWN_TEXT = `Item Class: Helmets
Rarity: Magic
Hunter's Archon Crown of Convalescence
--------
Armour: 169
Energy Shield: 47
--------
Requires: Level 61, 48 Str, 48 Int
--------
Item Level: 80
--------
{ Prefix Modifier "Hunter's" (Tier: 3) — Attack }
+302(237-346) to Accuracy Rating
{ Suffix Modifier "of Convalescence" (Tier: 2) — Life }
17(13.1-18) Life Regeneration per second`;

const MAGIC_CROSSBOW_TEXT = `Item Class: Crossbows
Rarity: Magic
Hunter's Piercing Crossbow of Convalescence
--------
Physical Damage: 20-30
Attacks per Second: 1.50
--------
Item Level: 68`;

const GROUPED_ITEMS_PAYLOAD = {
  result: [
    {
      id: 'weapon',
      entries: [{ type: 'Piercing Crossbow' }, { type: 'Makeshift Crossbow' }, { type: 'Rusted Hatchet' }],
    },
    {
      id: 'armour',
      entries: [{ type: 'Archon Crown' }, { type: 'Runeforged Archon Crown' }, { type: 'Leather Vest' }],
    },
    {
      id: 'accessory',
      entries: [{ type: 'Amethyst Ring' }, { type: "Prospero's Coin" }],
    },
    {
      id: 'gem',
      entries: [{ type: 'Convalescence' }, { type: 'Archon' }, { type: 'Crossbow' }],
    },
  ],
};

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
    expect(query.query.stats[0].filters).toEqual([
      { id: 'explicit.stat_1585769763', value: { min: 12 } },
      { id: 'explicit.stat_554899692', value: { min: 1 } },
    ]);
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

  it('keeps base types grouped by API item category', () => {
    const groups = extractBaseTypesByGroup(GROUPED_ITEMS_PAYLOAD);
    expect(groups.armour).toEqual(['Archon Crown', 'Runeforged Archon Crown', 'Leather Vest']);
    expect(groups.gem).toEqual(['Convalescence', 'Archon', 'Crossbow']);
    expect(groups.weapon).toEqual(['Piercing Crossbow', 'Makeshift Crossbow', 'Rusted Hatchet']);
    const catalog = buildBaseTypeCatalog(GROUPED_ITEMS_PAYLOAD);
    expect(catalog.baseTypesByGroup.armour).toContain('Archon Crown');
    expect(catalog.baseTypes).toContain('Convalescence');
  });

  it('picks the longest matching base type in a magic display name', () => {
    expect(resolveMagicBaseType('Frosted Amethyst Ring of the Salamander', baseTypes)).toBe('Amethyst Ring');
    expect(resolveMagicBaseType("Prospero's Coin - Intricate Sigils", baseTypes)).toBe("Prospero's Coin");
    // Partial words must not match ("Ring" inside "Ringmail").
    expect(resolveMagicBaseType('Frosted Ringmail of Testing', baseTypes)).toBeNull();
  });

  it('rewrites a magic ring base type before building the trade query', () => {
    const item = parseItem(MAGIC_RING_TEXT, { game: 'poe2' });
    expect(item.baseType).toBe('Frosted Amethyst Ring of the Salamander');
    const resolved = withResolvedBaseType(item, baseTypes);
    expect(resolved.baseType).toBe('Amethyst Ring');
    expect(resolved.typeLine).toBe('Amethyst Ring');
    const query = buildTradeQuery(resolved, [], { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('accessory.ring');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('magic');
    // Original item object is not mutated.
    expect(item.baseType).toBe('Frosted Amethyst Ring of the Salamander');
  });

  it('leaves non-magic items and unmatched magic items unchanged', () => {
    const rare = parseItem(`Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 82`);
    expect(withResolvedBaseType(rare, baseTypes)).toBe(rare);
    const magic = parseItem(MAGIC_RING_TEXT, { game: 'poe2' });
    expect(withResolvedBaseType(magic, ['Some Other Base'])).toBe(magic);
    expect(withResolvedBaseType(magic, [])).toBe(magic);
  });

  it('resolves magic armour to Archon Crown instead of the gem named Convalescence', () => {
    const item = parseItem(MAGIC_ARCHON_CROWN_TEXT);
    expect(item.game).toBe('poe2');
    expect(item.category).toBe('armour');
    expect(tradeGroupsForItem(item)).toEqual(['armour']);
    expect(item.baseType).toBe("Hunter's Archon Crown of Convalescence");

    const catalog = buildBaseTypeCatalog(GROUPED_ITEMS_PAYLOAD);
    // The flat list would pick the longer gem name from the suffix ("Convalescence").
    expect(resolveMagicBaseType(item.baseType, catalog.baseTypes)).toBe('Convalescence');

    const resolved = withResolvedBaseType(item, catalog);
    expect(resolved.baseType).toBe('Archon Crown');
    expect(resolved.typeLine).toBe('Archon Crown');
    const query = buildTradeQuery(resolved, [], { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    expect(query.query.name).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('armour.helmet');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('magic');
  });

  it('resolves magic weapons within the weapon group rather than matching gem names', () => {
    const item = parseItem(MAGIC_CROSSBOW_TEXT);
    expect(item.category).toBe('weapon');
    expect(tradeGroupsForItem(item)).toEqual(['weapon']);
    const catalog = buildBaseTypeCatalog(GROUPED_ITEMS_PAYLOAD);
    const resolved = withResolvedBaseType(item, catalog);
    expect(resolved.baseType).toBe('Piercing Crossbow');
    const query = buildTradeQuery(resolved, [], { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('weapon.crossbow');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('magic');
  });

  it('maps every equipment item class to the right API group', () => {
    const classes: Array<[string, string[]]> = [
      ['Helmets', ['armour']],
      ['Body Armours', ['armour']],
      ['Gloves', ['armour']],
      ['Boots', ['armour']],
      ['Shields', ['armour']],
      ['Bucklers', ['armour']],
      ['Foci', ['armour']],
      ['Quivers', ['armour']],
      ['Rings', ['accessory']],
      ['Amulets', ['accessory']],
      ['Belts', ['accessory']],
      ['Coins', ['accessory']],
      ['Daggers', ['weapon']],
      ['Claws', ['weapon']],
      ['Wands', ['weapon']],
      ['Sceptres', ['weapon']],
      ['Staves', ['weapon']],
      ['Quarterstaves', ['weapon']],
      ['Bows', ['weapon']],
      ['Crossbows', ['weapon']],
      ['Spears', ['weapon']],
      ['Flails', ['weapon']],
      ['One Hand Swords', ['weapon']],
      ['Two Hand Axes', ['weapon']],
      ['Two Hand Maces', ['weapon']],
      ['Jewels', ['jewel']],
      ['Life Flasks', ['flask']],
      ['Charms', ['flask']],
      ['Tinctures', ['tincture']],
      ['Waystones', ['map']],
      ['Tablets', ['map']],
      ['Maps', ['map']],
    ];
    for (const [itemClass, expected] of classes) {
      const item = parseItem(`Item Class: ${itemClass}\nRarity: Magic\nX`);
      expect(tradeGroupsForItem(item), itemClass).toEqual(expected);
    }
  });

  it('resolves PoE 1 copies without Item Class across magic-capable groups', () => {
    const catalog = buildBaseTypeCatalog(GROUPED_ITEMS_PAYLOAD);
    const crown = parseItem(`Rarity: Magic\nHunter's Archon Crown of Convalescence\n--------\nItem Level: 80`);
    expect(crown.itemClass).toBeUndefined();
    expect(crown.category).toBe('armour');
    expect(withResolvedBaseType(crown, catalog).baseType).toBe('Archon Crown');

    // The category heuristic sees "Hatchet" as a helmet, but without an Item
    // Class line the weapon group must still be searched.
    const hatchet = parseItem(`Rarity: Magic\nHunter's Rusted Hatchet of Convalescence\n--------\nItem Level: 80`);
    expect(hatchet.itemClass).toBeUndefined();
    expect(hatchet.category).toBe('armour');
    const resolved = withResolvedBaseType(hatchet, catalog);
    expect(resolved.baseType).toBe('Rusted Hatchet');
    const query = buildTradeQuery(resolved, [], { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('weapon.oneaxe');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('magic');
  });
});
