import { describe, expect, it } from 'vitest';
import { parseItem } from '../src/core/itemParser';
import {
  tradeCategoryFromQuery,
  tradeCategoryOption,
  tradeRarityFromQuery,
  tradeRarityOption,
} from '../src/core/tradeCategory';

const MAGIC_ONE_HAND_SWORD = `Item Class: One Hand Swords
Rarity: Magic
Shocking Messer of the Champion
--------
Physical Damage: 52-78
Lightning Damage: 5-88 (lightning)
Critical Hit Chance: 5.00%
Attacks per Second: 1.50
--------
Requires: Level 77, 78 Str, 98 Dex
--------
Item Level: 80
--------
{ Prefix Modifier "Shocking" (Tier: 4) — Damage, Elemental, Lightning, Attack }
Adds 5(1-6) to 88(85-107) Lightning Damage
{ Suffix Modifier "of the Champion" (Tier: 1) }
Causes 80(71-80)% increased Stun Buildup`;

describe('trade category for the Instant Buyout Seller link', () => {
  it('maps the reported PoE 2 One Hand Sword to weapon.onesword + magic', () => {
    const item = parseItem(MAGIC_ONE_HAND_SWORD);
    expect(item.itemClass).toBe('One Hand Swords');
    expect(item.rarity).toBe('magic');
    expect(tradeCategoryOption(item)).toBe('weapon.onesword');
    expect(tradeRarityOption(item)).toBe('magic');
  });

  it('maps PoE 2 armour, weapon, accessory, jewel, flask and map classes to trade category ids', () => {
    const cases: Array<[string, string]> = [
      ['Daggers', 'weapon.dagger'],
      ['Claws', 'weapon.claw'],
      ['Wands', 'weapon.wand'],
      ['Sceptres', 'weapon.sceptre'],
      ['Staves', 'weapon.staff'],
      ['Quarterstaves', 'weapon.warstaff'],
      ['Spears', 'weapon.spear'],
      ['Flails', 'weapon.flail'],
      ['Bows', 'weapon.bow'],
      ['Crossbows', 'weapon.crossbow'],
      ['One Hand Swords', 'weapon.onesword'],
      ['Two Hand Swords', 'weapon.twosword'],
      ['One Hand Axes', 'weapon.oneaxe'],
      ['Two Hand Axes', 'weapon.twoaxe'],
      ['One Hand Maces', 'weapon.onemace'],
      ['Two Hand Maces', 'weapon.twomace'],
      ['Helmets', 'armour.helmet'],
      ['Body Armours', 'armour.chest'],
      ['Gloves', 'armour.gloves'],
      ['Boots', 'armour.boots'],
      ['Shields', 'armour.shield'],
      ['Bucklers', 'armour.buckler'],
      ['Foci', 'armour.focus'],
      ['Quivers', 'armour.quiver'],
      ['Rings', 'accessory.ring'],
      ['Amulets', 'accessory.amulet'],
      ['Belts', 'accessory.belt'],
      ['Jewels', 'jewel'],
      ['Life Flasks', 'flask.life'],
      ['Mana Flasks', 'flask.mana'],
      ['Charms', 'flask.charm'],
      ['Waystones', 'map.waystone'],
      ['Tablets', 'map.tablet'],
      ['Logbooks', 'map.logbook'],
    ];
    for (const [itemClass, expected] of cases) {
      expect(tradeCategoryOption({ game: 'poe2', itemClass }), itemClass).toBe(expected);
    }
  });

  it('maps rarity options including PoE 2 foil uniques', () => {
    expect(tradeRarityOption({ game: 'poe2', rarity: 'normal' })).toBe('normal');
    expect(tradeRarityOption({ game: 'poe2', rarity: 'magic' })).toBe('magic');
    expect(tradeRarityOption({ game: 'poe2', rarity: 'rare' })).toBe('rare');
    expect(tradeRarityOption({ game: 'poe2', rarity: 'unique' })).toBe('unique');
    expect(tradeRarityOption({ game: 'poe2', rarity: 'unique', isFoil: true })).toBe('uniquefoil');
    expect(tradeRarityOption({ game: 'poe2', rarity: 'currency' })).toBeNull();
  });

  it('maps PoE 1 item classes to the official PoE 1 trade categories', () => {
    const cases: Array<[string, string]> = [
      ['Rings', 'accessory.ring'],
      ['Amulets', 'accessory.amulet'],
      ['Belts', 'accessory.belt'],
      ['Staves', 'weapon.staff'],
      ['Warstaves', 'weapon.warstaff'],
      ['Thrusting One Hand Swords', 'weapon.rapier'],
      ['Rune Daggers', 'weapon.runedagger'],
      ['Daggers', 'weapon.dagger'],
      ['One Hand Axes', 'weapon.oneaxe'],
      ['Helmets', 'armour.helmet'],
      ['Body Armours', 'armour.chest'],
      ['Gloves', 'armour.gloves'],
      ['Boots', 'armour.boots'],
      ['Shields', 'armour.shield'],
      ['Quivers', 'armour.quiver'],
      ['Jewels', 'jewel.base'],
      ['Abyss Jewels', 'jewel.abyss'],
      ['Cluster Jewels', 'jewel.cluster'],
      ['Life Flasks', 'flask'],
      ['Tinctures', 'tincture'],
      ['Maps', 'map'],
    ];
    for (const [itemClass, expected] of cases) {
      expect(tradeCategoryOption({ game: 'poe1', itemClass }), itemClass).toBe(expected);
    }
  });

  it('falls back safely for PoE 1 base types without an Item Class', () => {
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Amethyst Ring', category: 'accessory' })).toBe(
      'accessory.ring',
    );
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Vaal Regalia', category: 'armour' })).toBe('armour.chest');
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Hubris Circlet', category: 'armour' })).toBe('armour.helmet');
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Rusted Hatchet', category: 'armour' })).toBe('weapon.oneaxe');
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Ornate Knife', category: 'weapon' })).toBe('weapon.dagger');
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Cobalt Jewel', category: 'jewel' })).toBe('jewel.base');
    // Ambiguous one/two-handed base names stay at the broad weapon category.
    expect(tradeCategoryOption({ game: 'poe1', baseType: "Headman's Sword", category: 'weapon' })).toBe('weapon');
    expect(tradeCategoryOption({ game: 'poe1', baseType: 'Mystery Thing', category: 'armour' })).toBe('armour');
  });

  it('reads explicit category and rarity filters from built queries', () => {
    const query = {
      query: {
        status: { option: 'available' },
        stats: [{ type: 'and', filters: [] }],
        filters: {
          type_filters: {
            filters: {
              category: { option: 'weapon.dagger' },
              rarity: { option: 'rare' },
            },
          },
        },
      },
    };
    expect(tradeCategoryFromQuery(query)).toBe('weapon.dagger');
    expect(tradeRarityFromQuery(query)).toBe('rare');
    expect(tradeCategoryFromQuery({ query: { filters: {} } })).toBeNull();
    expect(tradeRarityFromQuery(null)).toBeNull();
  });
});
