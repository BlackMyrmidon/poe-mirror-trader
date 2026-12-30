import { describe, expect, it } from 'vitest';
import { parseItem } from '../src/core/itemParser';
import { SAMPLE_ITEMS } from '../src/core/sampleItems';
import { buildStatFilters } from '../src/core/stats';
import { buildMarketQuery, buildTradeQuery, emptyTradeQuery } from '../src/core/tradeQuery';
import type { ListingAge, StatFilter, TradeStat } from '../src/core/types';

const STATS: TradeStat[] = [
  { id: 'explicit.stat_life', text: '+# to maximum Life', type: 'explicit' },
  { id: 'explicit.stat_mana', text: '+# to maximum Mana', type: 'explicit' },
  { id: 'explicit.stat_strength', text: '+# to Strength', type: 'explicit' },
  { id: 'explicit.stat_dex', text: '+# to Dexterity', type: 'explicit' },
  { id: 'explicit.stat_int', text: '+# to Intelligence', type: 'explicit' },
  { id: 'explicit.stat_fire_res', text: '+#% to Fire Resistance', type: 'explicit' },
  { id: 'explicit.stat_cold_res', text: '+#% to Cold Resistance', type: 'explicit' },
  { id: 'explicit.stat_light_res', text: '+#% to Lightning Resistance', type: 'explicit' },
  { id: 'implicit.stat_cold_res', text: '+#% to Cold Resistance', type: 'implicit' },
  { id: 'pseudo.pseudo_total_elemental_resistance', text: '+#% total Elemental Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_attributes', text: '+# total to Attributes', type: 'pseudo' },
];

const item = parseItem(SAMPLE_ITEMS.poe2[0].text);
const quick = buildStatFilters(item, STATS, 'quick');

describe('buildTradeQuery — item price checks', () => {
  it('builds a quick price query with pseudo filters, general item class, rarity and no item level constraint', () => {
    const query = buildTradeQuery(item, quick.filters, { profile: 'quick', listingType: 'online' });
    expect(query.query.type).toBeUndefined();
    expect(query.query.name).toBeUndefined();
    expect(query.query.status.option).toBe('online');
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.category.option).toBe('accessory.ring');
    expect(typeFilters.rarity.option).toBe('rare');
    expect(typeFilters.ilvl).toBeUndefined();
    const stats = query.query.stats[0].filters;
    expect(stats.map((s) => s.id)).toContain('pseudo.pseudo_total_elemental_resistance');
    expect(stats.find((s) => s.id === 'pseudo.pseudo_total_elemental_resistance')?.value?.min).toBe(71);
    expect(stats.every((s) => s.id !== 'pseudo.pseudo_total_all_attributes')).toBe(true);
  });

  it('omits all stats and sets nonunique rarity for PoE 1 crafting base', () => {
    const poe1Item = parseItem(SAMPLE_ITEMS.poe1[0].text);
    const query = buildTradeQuery(poe1Item, [], { profile: 'crafting', listingType: 'online' });
    expect(query.query.stats[0].filters).toHaveLength(0);
    expect(query.query.type).toBe('Sapphire Ring');
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.rarity.option).toBe('nonunique');
    expect(typeFilters.category).toBeUndefined();
    expect(typeFilters.ilvl.min).toBe(85);
    // Crafting base never forces corrupted=false.
    expect((query.query.filters as any).misc_filters).toBeUndefined();
  });

  it('keeps the current rarity for PoE 2 crafting base', () => {
    const query = buildTradeQuery(item, [], { profile: 'crafting', listingType: 'online' });
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.rarity.option).toBe('rare');
    expect(typeFilters.ilvl.min).toBe(82);
  });

  it('adds item level, quality and corruption constraints in exact mode', () => {
    const corrupted = parseItem(
      SAMPLE_ITEMS.poe2[0].text.replace(
        '+98(90-99) to maximum Life',
        '+98(90-99) to maximum Life\n--------\nCorrupted',
      ),
    );
    const built = buildStatFilters(corrupted, STATS, 'exact');
    const query = buildTradeQuery(corrupted, built.filters, {
      profile: 'exact',
      listingType: 'online',
      currency: 'divine',
    });
    const filters = query.query.filters as any;
    expect(filters.type_filters.filters.ilvl.min).toBe(82);
    expect(filters.misc_filters.filters.corrupted.option).toBe('true');
    expect(filters.trade_filters.filters.price.option).toBe('divine');
    expect(query.query.stats[0].filters.length).toBe(built.filters.filter((f) => f.enabled).length);
  });

  it('uses name + type + unique rarity for unique items', () => {
    const unique = parseItem(SAMPLE_ITEMS.poe2[1].text);
    const query = buildTradeQuery(unique, [], { profile: 'quick', listingType: 'online' });
    expect(query.query.name).toBe('Headhunter');
    expect(query.query.type).toBe('Heavy Belt');
    expect((query.query.filters as any).type_filters.filters.rarity.option).toBe('unique');
  });

  it('uses category for currency and keeps stack size out of the query', () => {
    const currency = parseItem(SAMPLE_ITEMS.poe2[2].text, { game: 'poe2' });
    const query = buildTradeQuery(currency, [], { profile: 'quick', listingType: 'online' });
    expect(query.query.type).toBe('Divine Orb');
    expect(query.query.name).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('currency');
  });

  it('supports In Person, Instant Buyout, both and any seller statuses', () => {
    for (const status of ['online', 'securable', 'available', 'any'] as const) {
      const query = buildTradeQuery(item, [], { profile: 'quick', listingType: status });
      expect(query.query.status.option).toBe(status);
    }
    expect(buildTradeQuery(item, [], { profile: 'quick', listingType: 'securable' }).query.status.option).toBe(
      'securable',
    );
  });

  it('defaults the listed-age filter to 12 hours and maps every age option', () => {
    const defaultQuery = buildTradeQuery(item, [], { profile: 'quick', listingType: 'available' });
    expect((defaultQuery.query.filters as any).trade_filters.filters.indexed).toEqual({ option: '12hours' });

    const ages: Array<[ListingAge, string]> = [
      ['1hour', '1hour'],
      ['3hours', '3hours'],
      ['12hours', '12hours'],
      ['1day', '1day'],
      ['3days', '3days'],
      ['1week', '1week'],
    ];
    for (const [age, option] of ages) {
      const query = buildTradeQuery(item, [], { profile: 'quick', listingType: 'available', listingAge: age });
      expect((query.query.filters as any).trade_filters.filters.indexed).toEqual({ option });
    }

    const anyAge = buildTradeQuery(item, [], { profile: 'quick', listingType: 'available', listingAge: 'any' });
    expect((anyAge.query.filters as any).trade_filters?.filters?.indexed).toBeUndefined();
  });

  it('keeps the listed-age filter alongside price filters', () => {
    const query = buildTradeQuery(item, [], {
      profile: 'quick',
      listingType: 'securable',
      listingAge: '3days',
      currency: 'divine',
      priceMin: 10,
      priceMax: 50,
    });
    expect((query.query.filters as any).trade_filters.filters).toEqual({
      price: { option: 'divine', min: 10, max: 50 },
      indexed: { option: '3days' },
    });
  });

  it('merges duplicate stat filters that resolve to the same trade stat id', () => {
    const filters: StatFilter[] = [
      {
        key: 'spell-1',
        statId: 'explicit.stat_2886964002',
        text: '24% more Spell Damage',
        canonical: '#% more spell damage',
        kind: 'explicit',
        value: 24,
        min: 20,
        enabled: true,
        weight: 20,
      },
      {
        key: 'spell-2',
        statId: 'explicit.stat_2886964002',
        text: '52% more Spell Damage',
        canonical: '#% more spell damage',
        kind: 'explicit',
        value: 52,
        min: 44,
        enabled: true,
        weight: 20,
      },
    ];
    const query = buildTradeQuery(item, filters, { profile: 'quick', listingType: 'available' });
    expect(query.query.stats[0].filters).toEqual([{ id: 'explicit.stat_2886964002', value: { min: 44 } }]);
  });

  it('uses the general Item Class category instead of the base type for equipment in both games', () => {
    const stormDagger = parseItem(`Item Class: Daggers
Rarity: Rare
Rapture Needle
Storm Dagger
--------
Quality: +20% (augmented)
Physical Damage: 119-368 (augmented)
Lightning Damage: 6-95 (lightning)
Critical Hit Chance: 15.00%
Attacks per Second: 1.70
--------
Requires: Level 77, 98 Dex, 78 Int
--------
Item Level: 80
--------
{ Implicit Modifier }
Impales inflicted with this Weapon are Electrified
--------
{ Fractured Prefix Modifier "Arcing" (Tier: 5) - Damage, Elemental, Lightning, Attack }
Adds 2(1-4) to 70(63-82) Lightning Damage
{ Prefix Modifier "Cruel" (Tier: 3) - Damage, Physical, Attack }
149(135-154)% increased Physical Damage`);
    expect(stormDagger.itemClass).toBe('Daggers');
    expect(stormDagger.baseType).toBe('Storm Dagger');
    const query = buildTradeQuery(stormDagger, [], { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.category.option).toBe('weapon.dagger');
    expect(typeFilters.rarity.option).toBe('rare');

    const poe1Ring = parseItem(SAMPLE_ITEMS.poe1[0].text);
    const poe1Query = buildTradeQuery(poe1Ring, [], { profile: 'quick' });
    expect(poe1Query.query.type).toBeUndefined();
    expect((poe1Query.query.filters as any).type_filters.filters.category.option).toBe('accessory.ring');

    const classedPoe1Ring = parseItem(`Item Class: Rings\n${SAMPLE_ITEMS.poe1[0].text}`);
    const classedQuery = buildTradeQuery(classedPoe1Ring, [], { profile: 'quick' });
    expect(classedQuery.query.type).toBeUndefined();
    expect((classedQuery.query.filters as any).type_filters.filters.category.option).toBe('accessory.ring');

    const poe1Staff = parseItem(`Item Class: Staves
Rarity: Rare
Pandemonium Weaver
Primordial Staff
--------
Staff
Physical Damage: 55-165
Critical Strike Chance: 8.00%
Attacks per Second: 1.15
--------
Requirements:
Level: 64
Str: 121`);
    const staffQuery = buildTradeQuery(poe1Staff, [], { profile: 'quick' });
    expect(staffQuery.query.type).toBeUndefined();
    expect((staffQuery.query.filters as any).type_filters.filters.category.option).toBe('weapon.staff');
  });

  it('keeps the base type for PoE 1 uniques, broad categories and ambiguous legacy copies', () => {
    const unique = parseItem(SAMPLE_ITEMS.poe1[1].text);
    const uniqueQuery = buildTradeQuery(unique, [], { profile: 'quick' });
    expect(uniqueQuery.query.name).toBe('Headhunter');
    expect(uniqueQuery.query.type).toBe('Leather Belt');
    expect((uniqueQuery.query.filters as any).type_filters.filters.category).toBeUndefined();

    const map = parseItem(`Item Class: Maps
Rarity: Rare
Strand
Strand Map
--------
Map Tier: 16
--------
Item Level: 83
--------
{ Prefix Modifier "Overgrown" (Tier: 1) - Map }
Area contains many Totems`);
    const mapQuery = buildTradeQuery(map, [], { profile: 'quick' });
    expect(mapQuery.query.type).toBe('Strand Map');
    expect((mapQuery.query.filters as any).type_filters.filters.category).toBeUndefined();

    const ambiguousLegacy = parseItem(`Rarity: Rare
Doom Edge
Headman's Sword
--------
One Handed Sword
Physical Damage: 20-60
Attacks per Second: 1.50
--------
Requirements:
Level: 60
Str: 113
Dex: 113`);
    const ambiguousQuery = buildTradeQuery(ambiguousLegacy, [], { profile: 'quick' });
    expect(ambiguousQuery.query.type).toBe("Headman's Sword");
    expect((ambiguousQuery.query.filters as any).type_filters.filters.category).toBeUndefined();
  });

  it('never sends item quality in the lookup query or trade-site link', () => {
    const stormDagger = parseItem(`Item Class: Daggers
Rarity: Rare
Rapture Needle
Storm Dagger
--------
Quality: +20% (augmented)
Physical Damage: 119-368 (augmented)
Critical Hit Chance: 15.00%
Attacks per Second: 1.70
--------
Item Level: 80`);
    for (const profile of ['quick', 'exact', 'broad', 'crafting'] as const) {
      const query = buildTradeQuery(stormDagger, [], { profile, listingType: 'available' });
      const filters = query.query.filters as any;
      expect(filters.type_filters.filters.quality, profile).toBeUndefined();
    }
    const gem = parseItem(`Item Class: Skill Gems
Rarity: Gem
Spark
--------
Quality: +20% (augmented)
Level: 20
--------
Item Level: 80`);
    const gemQuery = buildTradeQuery(gem, [], { profile: 'quick', listingType: 'available' });
    expect((gemQuery.query.filters as any).type_filters.filters.quality).toBeUndefined();
  });

  it('supports optional min/max price bounds and the Orb Equivalent option', () => {
    const minOnly = buildTradeQuery(item, [], {
      profile: 'quick',
      listingType: 'available',
      currency: 'exalted',
      priceMin: 5,
    });
    expect((minOnly.query.filters as any).trade_filters.filters.price).toEqual({ option: 'exalted', min: 5 });

    const maxOnly = buildTradeQuery(item, [], {
      profile: 'quick',
      listingType: 'available',
      currency: 'chaos',
      priceMax: 20,
    });
    expect((maxOnly.query.filters as any).trade_filters.filters.price).toEqual({ option: 'chaos', max: 20 });

    const equivalent = buildTradeQuery(item, [], {
      profile: 'quick',
      listingType: 'available',
      currency: 'equivalent',
      priceMin: 1,
      priceMax: 10,
    });
    expect((equivalent.query.filters as any).trade_filters.filters.price).toEqual({ min: 1, max: 10 });
  });
});

describe('buildMarketQuery', () => {
  it('builds a name/price query with online status', () => {
    const query = buildMarketQuery({
      name: 'Headhunter',
      type: '',
      category: '',
      rarity: 'unique',
      priceMin: 100,
      priceMax: 300,
      priceCurrency: 'divine',
      onlineOnly: true,
    });
    expect(query.query.name).toBe('Headhunter');
    expect(query.query.status.option).toBe('online');
    const filters = query.query.filters as any;
    expect(filters.type_filters.filters.rarity.option).toBe('unique');
    expect(filters.trade_filters.filters.price).toEqual({ option: 'divine', min: 100, max: 300 });
  });

  it('creates an empty base query', () => {
    const q = emptyTradeQuery('any');
    expect(q.query.status.option).toBe('any');
    expect(q.sort.price).toBe('asc');
  });

  it('supports a max-only price and the Orb Equivalent option in market searches', () => {
    const query = buildMarketQuery({
      name: '',
      type: 'Waystone',
      category: '',
      rarity: '',
      priceMax: 5,
      priceCurrency: 'equivalent',
      onlineOnly: true,
    });
    const filters = query.query.filters as any;
    expect(filters.trade_filters.filters.price).toEqual({ max: 5 });
  });
});

describe('filter thresholds', () => {
  it('exposes editable numeric bounds on enabled filters', () => {
    const enabled: StatFilter[] = quick.filters.filter((f) => f.enabled);
    expect(enabled.length).toBeGreaterThan(0);
    expect(enabled.every((f) => typeof f.min === 'number' || f.value == null)).toBe(true);
  });
});
