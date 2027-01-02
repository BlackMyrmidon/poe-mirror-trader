import { describe, expect, it } from 'vitest';
import { withResolvedBaseType } from '../src/core/baseTypes';
import { parseItem } from '../src/core/itemParser';
import { buildLookupLinks, normalizeItemTypeName, wikiSlug } from '../src/core/lookup';
import { LISTING_TYPES, tradeSellerUrl, tradeWebUrl } from '../src/core/constants';

describe('lookup URL helpers', () => {
  it('normalizes item type names and builds wiki slugs', () => {
    expect(normalizeItemTypeName('Waystone (Tier 15)')).toBe('Waystone');
    expect(normalizeItemTypeName('  Ornate   Knife ')).toBe('Ornate Knife');
    expect(wikiSlug('Ornate Knife')).toBe('Ornate_Knife');
  });

  it('builds PoE 2 wiki, item page and class modifiers page links for a dagger', () => {
    const links = buildLookupLinks({ game: 'poe2', baseType: 'Ornate Knife', itemClass: 'Daggers' });
    expect(links.map((l) => l.url)).toEqual([
      'https://www.poe2wiki.net/wiki/Ornate_Knife',
      'https://poe2db.tw/us/Ornate_Knife',
      'https://poe2db.tw/us/Daggers#ModifiersCalc',
    ]);
    expect(links[2].kind).toBe('poedb-class');
  });

  it('resolves a Magic display name to its real base type before building lookup links', () => {
    const raw = parseItem(`Item Class: Daggers
Rarity: Magic
Tyrannical Hexed Blade of Assimilation
--------
Physical Damage: 54-113 (augmented)
Cold Damage: 6-14 (cold)
Critical Hit Chance: 17.50%
Attacks per Second: 1.80
--------
Requires: Level 67, 78 Dex, 57 Int
--------
Item Level: 82
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
168(155-169)% increased Physical Damage
{ Suffix Modifier "of Assimilation" (Tier: 1) — Mana }
Gain 41(36-45) Mana per enemy killed`);
    expect(raw.baseType).toBe('Tyrannical Hexed Blade of Assimilation');
    const resolved = withResolvedBaseType(raw, {
      baseTypes: ['Hexed Blade', 'Stiletto', 'Ornate Knife'],
      baseTypesByGroup: { weapon: ['Hexed Blade', 'Stiletto', 'Ornate Knife'] },
    });
    expect(resolved.baseType).toBe('Hexed Blade');
    const links = buildLookupLinks(resolved);
    expect(links.map((link) => link.url)).toEqual([
      'https://www.poe2wiki.net/wiki/Hexed_Blade',
      'https://poe2db.tw/us/Hexed_Blade',
      'https://poe2db.tw/us/Daggers#ModifiersCalc',
    ]);
    expect(links.some((link) => link.url.includes('Tyrannical'))).toBe(false);
  });

  it('uses the unique item name for wiki and item pages instead of its base type', () => {
    const links = buildLookupLinks({
      game: 'poe2',
      baseType: 'Diamond',
      name: "Pale Sovereign's Demand",
      rarity: 'unique',
      itemClass: 'Jewels',
    });
    expect(links.map((l) => l.url)).toEqual([
      "https://www.poe2wiki.net/wiki/Pale_Sovereign's_Demand",
      "https://poe2db.tw/us/Pale_Sovereign's_Demand",
      'https://poe2db.tw/us/Jewels',
    ]);
    expect(links[0].label).toContain("Pale Sovereign's Demand");
    expect(links[0].detail).toContain('Unique item page');
    expect(links.some((l) => l.url.endsWith('/Diamond'))).toBe(false);
  });

  it('includes #ModifiersCalc only for PoE2DB class pages that have it', () => {
    const ring = buildLookupLinks({ game: 'poe2', baseType: 'Sapphire Ring', itemClass: 'Rings' });
    expect(ring.at(-1)?.url).toBe('https://poe2db.tw/us/Rings#ModifiersCalc');
    expect(ring.at(-1)?.label).toContain('modifiers');

    const armour = buildLookupLinks({ game: 'poe2', baseType: 'Expert Vaal Cuirass', itemClass: 'Body Armours' });
    expect(armour.at(-1)?.url).toBe('https://poe2db.tw/us/Body_Armours');
    expect(armour.at(-1)?.url).not.toContain('#ModifiersCalc');
  });

  it('skips class pages for currency and gems but keeps wiki and item links', () => {
    const currency = buildLookupLinks({ game: 'poe2', baseType: 'Divine Orb', itemClass: 'Stackable Currency' });
    expect(currency.map((l) => l.url)).toEqual([
      'https://www.poe2wiki.net/wiki/Divine_Orb',
      'https://poe2db.tw/us/Divine_Orb',
    ]);

    const gem = buildLookupLinks({ game: 'poe2', baseType: 'Spark', itemClass: 'Skill Gems' });
    expect(gem).toHaveLength(2);
  });

  it('infers PoEDB class pages for PoE 1 items that have no Item Class line', () => {
    const ring = buildLookupLinks({ game: 'poe1', baseType: 'Sapphire Ring' });
    expect(ring.map((l) => l.url)).toEqual([
      'https://www.poewiki.net/wiki/Sapphire_Ring',
      'https://poedb.tw/us/Sapphire_Ring',
      'https://poedb.tw/us/Rings#ModifiersCalc',
    ]);
    const dagger = buildLookupLinks({ game: 'poe1', baseType: 'Ambusher' });
    expect(dagger.every((l) => l.game === 'poe1')).toBe(true);
    expect(dagger[0].url).toBe('https://www.poewiki.net/wiki/Ambusher');

    const boots = buildLookupLinks({ game: 'poe1', baseType: 'Two-Toned Boots' });
    expect(boots.at(-1)?.url).toBe('https://poedb.tw/us/Boots');
    const helmet = buildLookupLinks({ game: 'poe1', baseType: 'Hubris Circlet' });
    expect(helmet.at(-1)?.url).toBe('https://poedb.tw/us/Helmets');
  });

  it('uses Item Class for PoE 1 class pages, including PoE 1-only classes', () => {
    const staff = buildLookupLinks({ game: 'poe1', baseType: 'Primordial Staff', itemClass: 'Staves' });
    expect(staff.map((l) => l.url)).toEqual([
      'https://www.poewiki.net/wiki/Primordial_Staff',
      'https://poedb.tw/us/Primordial_Staff',
      'https://poedb.tw/us/Staves#ModifiersCalc',
    ]);
    const sword = buildLookupLinks({
      game: 'poe1',
      baseType: 'Vaal Rapier',
      itemClass: 'Thrusting One Hand Swords',
    });
    expect(sword.at(-1)?.url).toBe('https://poedb.tw/us/Thrusting_One_Hand_Swords#ModifiersCalc');
    const tincture = buildLookupLinks({
      game: 'poe1',
      baseType: 'Prismatic Tincture',
      itemClass: 'Tinctures',
    });
    expect(tincture.at(-1)?.url).toBe('https://poedb.tw/us/Tinctures');
    const currency = buildLookupLinks({
      game: 'poe1',
      baseType: 'Divine Orb',
      itemClass: 'Stackable Currency',
    });
    expect(currency).toHaveLength(2);
  });

  it('handles PoE 2 flask classes and skips card class pages', () => {
    const lifeFlask = buildLookupLinks({ game: 'poe2', baseType: 'Ultimate Life Flask', itemClass: 'Life Flasks' });
    expect(lifeFlask.at(-1)?.url).toBe('https://poe2db.tw/us/Life_Flasks');
    expect(lifeFlask.at(-1)?.url).not.toContain('#ModifiersCalc');
    const card = buildLookupLinks({ game: 'poe2', baseType: 'The Doctor', itemClass: 'Divination Cards' });
    expect(card).toHaveLength(2);
  });

  it("builds wiki, item and Coin class links for Prospero's Coin", () => {
    const links = buildLookupLinks({ game: 'poe2', baseType: "Prospero's Coin", itemClass: 'Coin' });
    expect(links.map((l) => l.url)).toEqual([
      "https://www.poe2wiki.net/wiki/Prospero's_Coin",
      "https://poe2db.tw/us/Prospero's_Coin",
      'https://poe2db.tw/us/Coin',
    ]);
  });

  it('builds the official trade search URL for the right game and league', () => {
    expect(tradeWebUrl('poe1', 'Mercenaries', 'abc123')).toBe(
      'https://www.pathofexile.com/trade/search/Mercenaries/abc123',
    );
    expect(tradeWebUrl('poe2', 'Conquerors of Wraeclast', 'xyz789')).toBe(
      'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/xyz789',
    );
  });

  it('builds a stateless seller-filtered trade URL and exposes all seller status options', () => {
    const url = tradeSellerUrl('poe2', 'Conquerors of Wraeclast', 'Genesis113#4072');
    expect(url.startsWith('https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast?q=')).toBe(true);
    const payload = JSON.parse(decodeURIComponent(url.split('?q=')[1]));
    expect(payload.query.status.option).toBe('any');
    expect(payload.query.filters.trade_filters.filters.account.input).toBe('Genesis113#4072');
    expect(payload.query.stats).toEqual([{ type: 'and', filters: [] }]);
    expect(tradeSellerUrl('poe1', 'Covens', 'Seller#1')).toContain('/trade/search/Covens?q=');
    expect(LISTING_TYPES.map((t) => t.id)).toEqual(['online', 'securable', 'available', 'any']);
  });

  it('adds item category and rarity filters to the seller account in the Seller URL', () => {
    const url = tradeSellerUrl('poe2', 'Conquerors of Wraeclast', 'ArniFU#9901', 'weapon.onesword', 'magic');
    const payload = JSON.parse(decodeURIComponent(url.split('?q=')[1]));
    expect(payload.query.status.option).toBe('any');
    expect(payload.query.type).toBeUndefined();
    expect(payload.query.stats).toEqual([{ type: 'and', filters: [] }]);
    expect(payload.query.filters.type_filters.filters.category.option).toBe('weapon.onesword');
    expect(payload.query.filters.type_filters.filters.rarity.option).toBe('magic');
    expect(payload.query.filters.trade_filters.filters.account.input).toBe('ArniFU#9901');

    const daggerUrl = tradeSellerUrl('poe2', 'Conquerors of Wraeclast', 'ArniFU#9901', 'weapon.dagger', 'rare');
    const daggerPayload = JSON.parse(decodeURIComponent(daggerUrl.split('?q=')[1]));
    expect(daggerPayload.query.filters.type_filters.filters.category.option).toBe('weapon.dagger');
    expect(daggerPayload.query.filters.type_filters.filters.rarity.option).toBe('rare');
  });
});
