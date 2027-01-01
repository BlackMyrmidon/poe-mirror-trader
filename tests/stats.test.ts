import { describe, expect, it } from 'vitest';
import { parseItem } from '../src/core/itemParser';
import { SAMPLE_ITEMS } from '../src/core/sampleItems';
import {
  applyFilterUpdate,
  applyTolerance,
  buildStatFilters,
  buildStatsIndex,
  canonicalStatText,
  isImplicitSlotFilter,
  resolveStat,
  toleranceMinimum,
} from '../src/core/stats';
import { buildTradeQuery } from '../src/core/tradeQuery';
import type { StatFilter, TradeStat } from '../src/core/types';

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
  { id: 'explicit.stat_energy_shield', text: '# to maximum Energy Shield', type: 'explicit' },
  { id: 'explicit.stat_energy_shield_local', text: '# to maximum Energy Shield (Local)', type: 'explicit' },
  { id: 'explicit.stat_armour', text: '# to Armour', type: 'explicit' },
  { id: 'explicit.stat_armour_local', text: '# to Armour (Local)', type: 'explicit' },
  { id: 'explicit.stat_as_local', text: '#% increased Attack Speed (Local)', type: 'explicit' },
  { id: 'explicit.stat_as', text: '#% increased Attack Speed', type: 'explicit' },
  { id: 'explicit.stat_cast_speed', text: '#% increased Cast Speed', type: 'explicit' },
  { id: 'explicit.stat_spell_damage', text: '#% increased Spell Damage', type: 'explicit' },
  { id: 'explicit.stat_spell_level', text: '+# to Level of all Spell Skills', type: 'explicit' },
  { id: 'explicit.stat_added_cold', text: 'Adds # to # Cold Damage', type: 'explicit' },
  { id: 'explicit.stat_added_lightning', text: 'Adds # to # Lightning Damage', type: 'explicit' },
  { id: 'explicit.stat_spell_added_fire', text: 'Adds # to # Fire Damage to Spells', type: 'explicit' },
  { id: 'rune.stat_strength', text: '+# to Strength', type: 'rune' },
  { id: 'explicit.stat_1829102168', text: '#% increased Duration of Damaging Ailments on Enemies', type: 'explicit' },
  { id: 'explicit.stat_3863309166', text: 'Gain # Tailwind when you enter Stealth', type: 'explicit' },
  { id: 'explicit.stat_1303248024', text: '#% increased Magnitude of Ailments you inflict', type: 'explicit' },
  { id: 'explicit.stat_1658498488', text: 'Corrupted Blood cannot be inflicted on you', type: 'explicit' },
  { id: 'explicit.stat_3639275092', text: '#% increased Attribute Requirements', type: 'explicit' },
  { id: 'explicit.stat_1509134228', text: '#% increased Physical Damage', type: 'explicit' },
  { id: 'explicit.stat_709508406', text: 'Adds # to # Fire Damage', type: 'explicit' },
  { id: 'crafted.stat_1940865751', text: 'Adds # to # Physical Damage', type: 'crafted' },
  { id: 'crafted.stat_3035140377', text: '+# to Level of all Attack Skills', type: 'crafted' },
  { id: 'rune.stat_1963398329', text: 'Can have # additional Crafted Modifier', type: 'rune' },
  { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '# Empty Prefix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_empty_suffix_mods', text: '# Empty Suffix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_elemental_resistance', text: '+#% total Elemental Resistance', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_attributes', text: '+# total to Attributes', type: 'pseudo' },
  { id: 'pseudo.pseudo_total_life', text: '+# total maximum Life', type: 'pseudo' },
];

describe('canonicalStatText', () => {
  it('normalizes signs, numbers, ranges, markup and annotations', () => {
    expect(canonicalStatText('+45% to Fire Resistance')).toBe('#% to fire resistance');
    expect(canonicalStatText('+#% to Fire Resistance')).toBe('#% to fire resistance');
    expect(canonicalStatText('+59 to maximum Life')).toBe('# to maximum life');
    expect(canonicalStatText('# to maximum Life')).toBe('# to maximum life');
    expect(canonicalStatText('Adds 12(8-12) to 21(14-21) Physical Damage')).toBe('adds # to # physical damage');
    expect(canonicalStatText('22% increased [StunThreshold|Stun Threshold]')).toBe('#% increased stun threshold');
    expect(canonicalStatText('+5 to Strength (rune)')).toBe('# to strength');
  });
});

describe('resolveStat', () => {
  const index = buildStatsIndex(STATS);

  it('prefers the matching modifier domain', () => {
    expect(resolveStat('+22% to Cold Resistance', 'implicit', index)?.id).toBe('implicit.stat_cold_res');
    expect(resolveStat('+38% to Fire Resistance', 'explicit', index)?.id).toBe('explicit.stat_fire_res');
    expect(resolveStat('+5 to Strength', 'rune', index)?.id).toBe('rune.stat_strength');
  });

  it('prefers (Local) modifiers on weapons and armour but not accessories', () => {
    const weapon = { category: 'weapon' as const };
    const armour = { category: 'armour' as const };
    const ring = { category: 'accessory' as const };
    expect(resolveStat('18% increased Attack Speed', 'explicit', index, weapon)?.id).toBe('explicit.stat_as_local');
    expect(resolveStat('18% increased Attack Speed', 'explicit', index, ring)?.id).toBe('explicit.stat_as');
    expect(resolveStat('+27 to maximum Energy Shield', 'explicit', index, armour)?.id).toBe(
      'explicit.stat_energy_shield_local',
    );
    expect(resolveStat('+27 to maximum Energy Shield', 'explicit', index, ring)?.id).toBe(
      'explicit.stat_energy_shield',
    );
    expect(resolveStat('+100 to Armour', 'explicit', index, armour)?.id).toBe('explicit.stat_armour_local');
    expect(resolveStat('+100 to Armour', 'explicit', index, ring)?.id).toBe('explicit.stat_armour');
  });

  it('uses the local Energy Shield stat for Doedre’s Tenure gloves', () => {
    const gloves = parseItem(`Item Class: Gloves
Rarity: Unique
Doedre's Tenure
Stitched Gloves
--------
Energy Shield: 45 (augmented)
--------
Requires: Level 16, 22 Int
--------
Item Level: 79
--------
{ Unique Modifier — Energy Shield }
+27(20-30) to maximum Energy Shield
{ Unique Modifier — Damage, Caster }
100% increased Spell Damage
{ Unique Modifier — Attribute }
+11(10-15) to Intelligence`);
    expect(gloves.category).toBe('armour');
    const built = buildStatFilters(gloves, STATS, 'quick');
    const energyShield = built.filters.find((f) => f.canonical === '# to maximum energy shield');
    expect(energyShield?.statId).toBe('explicit.stat_energy_shield_local');
    expect(built.filters.some((f) => f.statId === 'explicit.stat_energy_shield')).toBe(false);
    const query = buildTradeQuery(gloves, built.filters, { profile: 'quick', listingType: 'available' });
    expect(query.query.stats[0].filters.map((f) => f.id)).toContain('explicit.stat_energy_shield_local');
    expect(query.query.stats[0].filters.map((f) => f.id)).not.toContain('explicit.stat_energy_shield');
  });

  it('returns undefined for unknown modifiers', () => {
    expect(resolveStat('Some totally made up modifier', 'explicit', index)).toBeUndefined();
  });
});

describe('buildStatFilters', () => {
  const item = parseItem(SAMPLE_ITEMS.poe2[0].text);
  const index = buildStatsIndex(STATS);

  it('creates an elemental resistance pseudo from implicit and explicit rolls', () => {
    const { filters, unmatched } = buildStatFilters(item, STATS, 'quick');
    const pseudo = filters.find((f) => f.statId === 'pseudo.pseudo_total_elemental_resistance');
    expect(pseudo).toBeDefined();
    expect(pseudo?.pseudo).toBe(true);
    // Trade-site pseudo totals count explicit-like modifiers, not implicits.
    expect(pseudo?.value).toBe(38 + 41);
    expect(pseudo?.min).toBe(Math.floor(79 * 0.9));
    expect(pseudo?.enabled).toBe(true);
    expect(pseudo?.contributors?.length).toBe(2);
    // All rolled item modifiers are selected by default; weight only highlights
    // high-value rows, and pseudo sums do not suppress their contributors.
    const fire = filters.find((f) => f.statId === 'explicit.stat_fire_res');
    const life = filters.find((f) => f.statId === 'explicit.stat_life');
    const int = filters.find((f) => f.statId === 'explicit.stat_int');
    expect(fire).toMatchObject({ enabled: true, highValue: true });
    expect(life).toMatchObject({ enabled: true, highValue: true });
    expect(int).toMatchObject({ enabled: true, highValue: false });
    // Unmatched only contains real leftovers, not Requirements/Level lines.
    expect(unmatched.map((u) => u.text)).not.toContain('Requirements:');
    expect(unmatched).toHaveLength(0);
    expect(index.byId.get('pseudo.pseudo_total_attributes')).toBeDefined();
  });

  it('keeps advanced-copy affix metadata for expandable affix details', () => {
    const { filters } = buildStatFilters(item, STATS, 'quick');
    expect(filters.find((f) => f.statId === 'explicit.stat_life')).toMatchObject({
      tier: 'T5',
      affix: 'Virile',
      rollRange: [90, 99],
    });
    expect(filters.find((f) => f.statId === 'explicit.stat_fire_res')).toMatchObject({
      tier: 'T4',
      affix: 'Burning',
      rollRange: [36, 40],
    });
    const pseudo = filters.find((f) => f.pseudo && !f.derived);
    expect(pseudo?.contributors?.length).toBeGreaterThan(0);
  });

  it('enables every matched stat in exact profile and disables pseudo sums', () => {
    const { filters } = buildStatFilters(item, STATS, 'exact');
    expect(filters.filter((f) => f.enabled).length).toBeGreaterThan(5);
    expect(filters.some((f) => f.pseudo && f.enabled)).toBe(false);
    const life = filters.find((f) => f.statId === 'explicit.stat_life');
    expect(life?.min).toBe(98);
  });

  it('uses looser thresholds in broad profile while still selecting all non-implicit rolled modifiers', () => {
    const { filters } = buildStatFilters(item, STATS, 'broad');
    const enabled = filters.filter((f) => f.enabled);
    const rolled = filters.filter((f) => !f.pseudo && !f.openAffix && f.kind !== 'rune' && f.kind !== 'implicit');
    expect(rolled.length).toBeGreaterThan(0);
    expect(rolled.every((f) => f.enabled)).toBe(true);
    expect(filters.find((f) => f.kind === 'implicit')?.enabled).toBe(false);
    const pseudo = enabled.find((f) => f.pseudo);
    expect(pseudo?.min).toBe(Math.floor(79 * 0.72));
  });

  it('leaves implicits unchecked by default in every pricing profile', () => {
    for (const profile of ['quick', 'broad', 'exact'] as const) {
      const { filters } = buildStatFilters(item, STATS, profile);
      expect(filters.find((f) => f.statId === 'implicit.stat_cold_res')?.enabled, profile).toBe(false);
    }
    const { filters } = buildStatFilters(item, STATS, 'quick');
    const query = buildTradeQuery(item, filters, { profile: 'quick' });
    expect(query.query.stats[0].filters.map((f) => f.id)).not.toContain('implicit.stat_cold_res');
  });

  it('returns no stat filters for crafting-base profile', () => {
    const { filters } = buildStatFilters(item, STATS, 'crafting');
    expect(filters).toHaveLength(0);
  });

  it('builds a Total Attributes pseudo instead of the non-summing all-attributes stat', () => {
    const { filters } = buildStatFilters(item, STATS, 'exact');
    const attrs = filters.find((f) => f.statId === 'pseudo.pseudo_total_attributes');
    expect(attrs?.value).toBe(28 + 31);
    expect(filters.some((f) => f.statId === 'pseudo.pseudo_total_all_attributes')).toBe(false);
  });

  it('builds Total maximum Life from flat Life and Strength (2 Life per Strength in PoE 2, 0.5 in PoE 1)', () => {
    const ring = parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requires: Level 65
--------
{ Prefix Modifier "Virile" (Tier: 5) - Life }
+80 to maximum Life
{ Suffix Modifier "of the Titan" (Tier: 3) - Attribute }
+30 to Strength`);
    const life = buildStatFilters(ring, STATS, 'quick').filters.find((f) => f.statId === 'pseudo.pseudo_total_life');
    expect(life).toMatchObject({ value: 140, min: 126, enabled: true });
    expect(life?.contributors).toEqual(['+80 to maximum Life', '+30 to Strength']);
    expect(life?.pseudoCanonicals).toEqual(['# to maximum life', '# to strength']);

    const hybridStats = [
      ...STATS,
      { id: 'explicit.stat_str_int', text: '+# to Strength and Intelligence', type: 'explicit' },
    ];
    const hybrid = parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requires: Level 65
--------
+40 to maximum Life
+12 to Strength and Intelligence`);
    expect(
      buildStatFilters(hybrid, hybridStats, 'quick').filters.find((f) => f.statId === 'pseudo.pseudo_total_life')
        ?.value,
    ).toBe(40 + 24);

    const strengthOnly = parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requires: Level 65
--------
+30 to Strength`);
    expect(
      buildStatFilters(strengthOnly, STATS, 'quick').filters.find((f) => f.statId === 'pseudo.pseudo_total_life')
        ?.value,
    ).toBe(60);

    const poe1Ring = parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Requirements:
Level: 60
--------
+80 to maximum Life
+30 to Strength`);
    expect(poe1Ring.game).toBe('poe1');
    const poe1Life = buildStatFilters(poe1Ring, STATS, 'quick').filters.find(
      (f) => f.statId === 'pseudo.pseudo_total_life',
    );
    expect(poe1Life?.value).toBe(80 + 15);

    // A single flat Life roll is already represented by its explicit filter.
    expect(buildStatFilters(item, STATS, 'quick').filters.some((f) => f.statId === 'pseudo.pseudo_total_life')).toBe(
      false,
    );
  });

  it('maps reduced modifiers to increased trade stats with negative bounds', () => {
    const ring = parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
{ Suffix Modifier "of the Talented" (Tier: 3) }
25% reduced Attribute Requirements`);
    const quick = buildStatFilters(ring, STATS, 'quick');
    const filter = quick.filters.find((f) => f.statId === 'explicit.stat_3639275092');
    expect(filter).toMatchObject({
      text: '25% reduced Attribute Requirements',
      reducedAsNegative: true,
      value: 25,
      max: -21,
      enabled: true,
      highValue: false,
    });
    expect(filter?.min).toBeUndefined();
    const query = buildTradeQuery(ring, [filter!], { profile: 'quick', listingType: 'available' });
    expect(query.query.stats[0].filters).toEqual([{ id: 'explicit.stat_3639275092', value: { max: -21 } }]);

    const exact = buildStatFilters(ring, STATS, 'exact').filters.find((f) => f.statId === 'explicit.stat_3639275092');
    expect(exact?.max).toBe(-25);
    const scaled = applyTolerance([filter!], 100)[0];
    expect(scaled.min).toBeUndefined();
    expect(scaled.max).toBe(-25);
    const broad = buildStatFilters(ring, STATS, 'broad').filters.find((f) => f.statId === 'explicit.stat_3639275092');
    expect(broad?.max).toBe(-16);
  });

  it('does not let the rune crafted-modifier slot push a weapon flat physical craft out of Quick', () => {
    const dagger = parseItem(`Item Class: Daggers
Rarity: Rare
Havoc Sever
Ritual Dagger
--------
Can have 1 additional Crafted Modifier (rune)
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
162(155-169)% increased Physical Damage
{ Prefix Modifier "Scorching" (Tier: 5) — Damage, Elemental, Fire, Attack }
Adds 30(25-33) to 47(38-54) Fire Damage
{ Crafted Prefix Modifier "Razor-sharp" (Tier: 3) — Damage, Physical, Attack }
Adds 16(16-24) to 31(28-42) Physical Damage
{ Desecrated Suffix Modifier "of Mastery" (Tier: 6) — Attack, Speed }
13(11-13)% increased Attack Speed
{ Crafted Suffix Modifier "of the Essence" (Tier: 1) — Attack }
+2 to Level of all Attack Skills`);
    const { filters } = buildStatFilters(dagger, STATS, 'quick');
    const enabledIds = filters.filter((f) => f.enabled).map((f) => f.statId);
    expect(enabledIds).toContain('crafted.stat_1940865751');
    expect(enabledIds).toContain('explicit.stat_1509134228');
    expect(enabledIds).toContain('explicit.stat_709508406');
    expect(enabledIds).not.toContain('rune.stat_1963398329');
    expect(filters.find((f) => f.statId === 'rune.stat_1963398329')?.weight).toBeLessThanOrEqual(10);
    const itemOrder = filters.filter((f) => !f.pseudo && !f.openAffix).map((f) => f.text);
    expect(itemOrder).toEqual([
      'Can have 1 additional Crafted Modifier',
      '162% increased Physical Damage',
      'Adds 30 to 47 Fire Damage',
      'Adds 16 to 31 Physical Damage',
      '13% increased Attack Speed',
      '+2 to Level of all Attack Skills',
    ]);
  });

  it('weights attack weapon physical/added damage higher and caster attack mods lower', () => {
    const attackBow = parseItem(`Item Class: Bows
Rarity: Rare
Storm Song
Composite Bow
--------
{ Prefix Modifier "Tyrannical" (Tier: 2) — Damage, Physical, Attack }
150(140-160)% increased Physical Damage
{ Prefix Modifier "Scorching" (Tier: 3) — Damage, Elemental, Fire, Attack }
Adds 30(25-33) to 47(38-54) Fire Damage
{ Prefix Modifier "Frigid" (Tier: 3) — Damage, Elemental, Cold, Attack }
Adds 20(18-24) to 35(30-40) Cold Damage
{ Suffix Modifier "of the Storm" (Tier: 2) — Attack, Speed }
18(16-19)% increased Attack Speed`);
    const attack = buildStatFilters(attackBow, STATS, 'quick');
    const enabledAttack = attack.filters.filter((f) => f.enabled).map((f) => f.statId);
    expect(enabledAttack).toContain('explicit.stat_1509134228');
    expect(enabledAttack).toContain('explicit.stat_709508406');
    expect(enabledAttack).toContain('explicit.stat_added_cold');
    expect(attack.filters.find((f) => f.statId === 'explicit.stat_709508406')?.weight).toBeGreaterThanOrEqual(46);
    expect(attack.filters.find((f) => f.statId === 'explicit.stat_added_cold')?.weight).toBeGreaterThanOrEqual(46);

    const casterWand = parseItem(`Item Class: Wands
Rarity: Rare
Doom Bane
Withered Wand
--------
{ Prefix Modifier "Runed" (Tier: 1) — Gem }
+2 to Level of all Spell Skills
{ Prefix Modifier "Arcane" (Tier: 2) — Spell, Damage }
40(35-45)% increased Spell Damage
{ Suffix Modifier "of the Wind" (Tier: 2) — Speed }
16(14-18)% increased Cast Speed
{ Suffix Modifier "of Fury" (Tier: 2) — Attack, Speed }
14(12-15)% increased Attack Speed`);
    const caster = buildStatFilters(casterWand, STATS, 'quick');
    const castSpeed = caster.filters.find((f) => f.statId === 'explicit.stat_cast_speed');
    const spellDamage = caster.filters.find((f) => f.statId === 'explicit.stat_spell_damage');
    const spellLevel = caster.filters.find((f) => f.statId === 'explicit.stat_spell_level');
    const attackSpeed = caster.filters.find((f) => f.statId === 'explicit.stat_as_local');
    expect(spellLevel?.enabled).toBe(true);
    expect(castSpeed?.enabled).toBe(true);
    expect(castSpeed?.weight).toBeGreaterThanOrEqual(50);
    expect(spellDamage?.enabled).toBe(true);
    expect(spellDamage?.weight).toBeGreaterThanOrEqual(48);
    expect(attackSpeed?.enabled).toBe(true);
    expect(attackSpeed?.weight).toBeLessThan(26);
    expect(attackSpeed?.highValue).toBe(false);

    const casterAdded = parseItem(`Item Class: Wands
Rarity: Rare
Doom Bane
Withered Wand
--------
{ Prefix Modifier "Runed" (Tier: 1) — Gem }
+2 to Level of all Spell Skills
{ Prefix Modifier "Scorching" (Tier: 3) — Spell, Fire }
Adds 10(8-12) to 18(15-22) Fire Damage to Spells`);
    const addedSpells = buildStatFilters(casterAdded, STATS, 'quick').filters.find(
      (f) => f.statId === 'explicit.stat_spell_added_fire',
    );
    expect(addedSpells?.enabled).toBe(true);
    expect(addedSpells?.weight).toBeGreaterThanOrEqual(46);
  });

  it('averages two-number Adds X to Y damage stats for trade thresholds', () => {
    const wand = parseItem(`Item Class: Wands
Rarity: Rare
Doom Bane
Withered Wand
--------
{ Prefix Modifier "Scorching" (Tier: 3) - Spell, Fire }
Adds 10(8-12) to 18(15-22) Fire Damage to Spells
{ Prefix Modifier "Blazing" (Tier: 3) - Damage, Elemental, Fire, Attack }
Adds 30(25-33) to 47(38-54) Fire Damage`);
    const built = buildStatFilters(wand, STATS, 'quick');
    const spellFire = built.filters.find((filter) => filter.statId === 'explicit.stat_spell_added_fire');
    expect(spellFire).toMatchObject({ text: 'Adds 10 to 18 Fire Damage to Spells', value: 14, averaged: true });
    expect(spellFire?.min).toBe(11);
    const attackFire = built.filters.find((filter) => filter.statId === 'explicit.stat_709508406');
    expect(attackFire).toMatchObject({ text: 'Adds 30 to 47 Fire Damage', value: 38.5, averaged: true });
    expect(attackFire?.min).toBe(32);

    const exact = buildStatFilters(wand, STATS, 'exact');
    const exactQuery = buildTradeQuery(wand, exact.filters, { profile: 'exact' });
    expect(exactQuery.query.stats[0].filters).toContainEqual({
      id: 'explicit.stat_spell_added_fire',
      value: { min: 14 },
    });
    expect(exactQuery.query.stats[0].filters).toContainEqual({
      id: 'explicit.stat_709508406',
      value: { min: 38.5 },
    });
  });

  it('adds a higher weight bonus for T1-T3 rolls while keeping low-impact T1 mods below threshold', () => {
    const make = (tier: number, text: string) =>
      buildStatFilters(
        parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
{ Prefix Modifier "Testing" (Tier: ${tier}) — Resistance }
${text}`),
        [
          ...STATS,
          { id: 'explicit.stat_fire_res', text: '+#% to Fire Resistance', type: 'explicit' },
          { id: 'explicit.stat_blind', text: '#% increased Blind Effect', type: 'explicit' },
        ],
        'quick',
      ).filters.find((f) => !f.pseudo && !f.openAffix && f.text.includes(text.split(' ').pop()!));
    const t1 = make(1, '+35% to Fire Resistance');
    const t4 = make(4, '+35% to Fire Resistance');
    expect((t1?.weight ?? 0) - (t4?.weight ?? 0)).toBeCloseTo(10, 5);
    const blindT1 = buildStatFilters(
      parseItem(`Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
{ Prefix Modifier "Virile" (Tier: 5) — Life }
+80 to maximum Life
{ Suffix Modifier "Testing" (Tier: 1) — Effect }
10% increased Blind Effect`),
      [...STATS, { id: 'explicit.stat_blind', text: '#% increased Blind Effect', type: 'explicit' }],
      'quick',
    ).filters.find((f) => f.statId === 'explicit.stat_blind');
    expect(blindT1?.weight).toBeLessThan(26);
    expect(blindT1?.enabled).toBe(true);
    expect(blindT1?.highValue).toBe(false);
    expect(t1?.highValue).toBe(true);
    expect(t4?.highValue).toBe(true);
  });

  it('caps rune/augment modifiers below rolled stats and never auto-enables them', () => {
    const runeItem = parseItem(`Item Class: Daggers
Rarity: Rare
Havoc Sever
Ritual Dagger
--------
{ Prefix Modifier "Virile" (Tier: 5) — Life }
+80 to maximum Life
--------
{ Rune Modifier }
15% increased Attack Speed (rune)`);
    const { filters } = buildStatFilters(runeItem, STATS, 'quick');
    const life = filters.find((f) => f.statId === 'explicit.stat_life');
    const rune = filters.find((f) => f.kind === 'rune');
    expect(life?.enabled).toBe(true);
    expect(rune?.enabled).toBe(false);
    expect(rune?.weight).toBeLessThanOrEqual(10);
    expect(rune?.weight ?? 0).toBeLessThan(life?.weight ?? 0);

    const magicRune = parseItem(`Item Class: Coin
Rarity: Magic
Prospero's Coin - Intricate Sigils
--------
Item Level: 81
--------
{ Suffix Modifier "- Intricate Sigils" (Tier: 1) }
+80 to maximum Life
--------
{ Rune Modifier }
15% increased Attack Speed (rune)`);
    const magicBuilt = buildStatFilters(magicRune, STATS, 'quick');
    expect(magicBuilt.filters.find((f) => f.statId === 'explicit.stat_life')?.enabled).toBe(true);
    expect(magicBuilt.filters.find((f) => f.kind === 'rune')?.enabled).toBe(false);
    expect(magicBuilt.filters.find((f) => f.kind === 'rune')?.weight).toBeLessThanOrEqual(10);
  });

  it('groups implicit modifiers at the top before explicit and pseudo filters', () => {
    const { filters } = buildStatFilters(item, STATS, 'quick');
    const implicit = filters.filter(isImplicitSlotFilter);
    expect(implicit.map((f) => f.statId)).toEqual(['implicit.stat_cold_res']);
    expect(implicit[0]?.enabled).toBe(false);
    expect(isImplicitSlotFilter(filters[0])).toBe(true);
    expect(filters.slice(1).some(isImplicitSlotFilter)).toBe(false);
  });

  it('adds opt-in Empty Prefix and Empty Suffix Modifiers filters at the bottom', () => {
    const { filters } = buildStatFilters(item, STATS, 'quick');
    const open = filters.filter((f) => f.openAffix);
    expect(open.map((f) => [f.openAffix, f.statId])).toEqual([
      ['prefix', 'pseudo.pseudo_number_of_empty_prefix_mods'],
      ['suffix', 'pseudo.pseudo_number_of_empty_suffix_mods'],
    ]);
    expect(filters.slice(-2)).toEqual(open);
    for (const filter of open) {
      expect(filter).toMatchObject({
        enabled: false,
        pseudo: true,
        value: 1,
        min: 1,
        text: filter.openAffix === 'prefix' ? 'Empty Prefix Modifiers' : 'Empty Suffix Modifiers',
      });
    }
    const prefix = open[0];
    expect(applyFilterUpdate(prefix, { enabled: true })).toMatchObject({ enabled: true, min: 1 });
    const custom = { ...prefix, enabled: true, min: 2 };
    expect(applyTolerance([custom], 75)[0].min).toBe(2);
    // Clearing both boxes and re-enabling restores the default minimum of 1.
    expect(applyFilterUpdate({ ...prefix, min: undefined }, { enabled: true }).min).toBe(1);
    // Unique items do not get open-slot crafting filters.
    const unique = parseItem(SAMPLE_ITEMS.poe2[1].text);
    expect(buildStatFilters(unique, STATS, 'quick').filters.some((f) => f.openAffix)).toBe(false);
  });

  it('auto-enables both matched affixes for Magic Coin items', () => {
    const coin = parseItem(`Item Class: Coin
Rarity: Magic
 Prospero's Coin - Gathering Winds
--------
Item Level: 79
--------
{ Prefix Modifier "" (Tier: 1) — Ailment }
22(14-25)% increased Duration of Damaging Ailments on Enemies
{ Suffix Modifier "- Gathering Winds" (Tier: 1) }
Gain 1 Tailwind when you enter Stealth
--------
Corrupted`);
    for (const profile of ['quick', 'broad'] as const) {
      const { filters, unmatched } = buildStatFilters(coin, STATS, profile);
      expect(unmatched).toEqual([]);
      const prefix = filters.find((f) => f.statId === 'explicit.stat_1829102168');
      const suffix = filters.find((f) => f.statId === 'explicit.stat_3863309166');
      expect(prefix?.enabled).toBe(true);
      expect(prefix?.min).toBe(profile === 'broad' ? 14 : 18);
      expect(suffix?.enabled).toBe(true);
      expect(suffix?.min).toBe(1);
      expect(suffix?.weight).toBeGreaterThanOrEqual(26);
    }
  });

  it('strips the Unscalable Value annotation and matches the Wildwood Coin suffix', () => {
    const coin = parseItem(`Item Class: Coin
Rarity: Magic
 Prospero's Coin - Wildwood Persistence
--------
Item Level: 80
--------
{ Prefix Modifier "" (Tier: 1) — Damage, Ailment }
20(14-25)% increased Magnitude of Ailments you inflict
{ Suffix Modifier "- Wildwood Persistence" (Tier: 1) — Physical, Ailment }
Corrupted Blood cannot be inflicted on you — Unscalable Value
--------
Corrupted`);
    expect(coin.mods.find((m) => m.text.includes('Corrupted Blood'))?.text).toBe(
      'Corrupted Blood cannot be inflicted on you',
    );
    const { filters, unmatched } = buildStatFilters(coin, STATS, 'quick');
    expect(unmatched).toEqual([]);
    const prefix = filters.find((f) => f.statId === 'explicit.stat_1303248024');
    const suffix = filters.find((f) => f.statId === 'explicit.stat_1658498488');
    expect(prefix?.enabled).toBe(true);
    expect(prefix?.min).toBe(17);
    expect(suffix?.text).toBe('Corrupted Blood cannot be inflicted on you');
    expect(suffix?.enabled).toBe(true);
  });
});

describe('tolerance ranges for similar-item searches', () => {
  const life = {
    value: 98,
    canonical: '# to maximum life',
    pseudo: false as const,
  };
  const level = {
    value: 1,
    canonical: '# to level of all skill gems',
    pseudo: false as const,
  };
  const pseudoEle = {
    value: 79,
    canonical: '#% total elemental resistance',
    pseudo: true,
  };

  it('scales rolled values down by the chosen percentage', () => {
    expect(toleranceMinimum(life, 100)).toBe(98);
    expect(toleranceMinimum(life, 90)).toBe(88);
    expect(toleranceMinimum(life, 85)).toBe(83);
    expect(toleranceMinimum(life, 80)).toBe(78);
    expect(toleranceMinimum(life, 75)).toBe(73);
    // Very small percentages are clamped to 1% and never produce zero.
    expect(toleranceMinimum(life, 5)).toBe(4);
    expect(toleranceMinimum({ value: 40, canonical: '#% to fire resistance', pseudo: false }, 0)).toBe(1);
  });

  it('never shrinks discrete values such as +1 to Level of all Skill Gems', () => {
    expect(toleranceMinimum(level, 75)).toBe(1);
    expect(toleranceMinimum({ value: 3, canonical: '# to maximum #', pseudo: false }, 75)).toBe(3);
    expect(toleranceMinimum({ value: 4, canonical: 'some flag', pseudo: false }, 75)).toBe(3);
  });

  it('scales pseudo sums directly', () => {
    expect(toleranceMinimum(pseudoEle, 90)).toBe(71);
    expect(toleranceMinimum(pseudoEle, 80)).toBe(63);
    expect(toleranceMinimum(pseudoEle, 75)).toBe(59);
    expect(toleranceMinimum(pseudoEle, 100)).toBe(79);
  });

  it('applyTolerance resets max bounds and preserves non-numeric filters', () => {
    const filters = [
      {
        key: 'a',
        statId: 'life',
        text: '+98 to maximum Life',
        canonical: '# to maximum life',
        kind: 'explicit' as const,
        value: 98,
        min: 83,
        max: 110,
        enabled: true,
        weight: 60,
      },
      {
        key: 'b',
        statId: 'flag',
        text: 'Cannot be Frozen',
        canonical: 'cannot be frozen',
        kind: 'explicit' as const,
        enabled: true,
        weight: 10,
      },
      {
        key: 'c',
        statId: 'pseudo',
        text: 'Total Elemental Resistance',
        canonical: '#% total elemental resistance',
        kind: 'pseudo' as const,
        value: 79,
        min: 71,
        enabled: false,
        pseudo: true,
        weight: 90,
      },
    ];
    const eighty = applyTolerance(filters, 80);
    expect(eighty[0]).toMatchObject({ value: 98, min: 78, enabled: true });
    expect(eighty[0].max).toBeUndefined();
    expect(eighty[1].min).toBeUndefined();
    expect(eighty[1].value).toBeUndefined();
    expect(eighty[2]).toMatchObject({ value: 79, min: 63, enabled: false, pseudo: true });
    // The original objects are not mutated.
    expect(filters[0].min).toBe(83);
    expect(filters[0].max).toBe(110);
  });
});

describe('applyFilterUpdate — enabling filters', () => {
  const derived: StatFilter = {
    key: 'equipment:pdps',
    statId: 'equipment:pdps',
    text: 'Physical DPS',
    canonical: 'physical dps',
    kind: 'pseudo',
    value: 345.95,
    min: 294,
    enabled: false,
    pseudo: true,
    derived: true,
    weight: 50,
  };

  it('fills the calculated value in the min box when a derived pseudo threshold is enabled', () => {
    const enabled = applyFilterUpdate(derived, { enabled: true });
    expect(enabled.enabled).toBe(true);
    expect(enabled.min).toBe(345.95);
    expect(enabled.value).toBe(345.95);
    // Original object is not mutated.
    expect(derived.min).toBe(294);
    expect(derived.enabled).toBe(false);
  });

  it('leaves manual min edits alone once a derived threshold is enabled', () => {
    const edited = applyFilterUpdate(applyFilterUpdate(derived, { enabled: true }), { min: 310 });
    expect(edited.min).toBe(310);
    expect(edited.enabled).toBe(true);
  });

  it('fills a cleared pseudo sum with its rolled value when re-enabled', () => {
    const pseudo: StatFilter = {
      key: 'pseudo:res',
      statId: 'pseudo.pseudo_total_elemental_resistance',
      text: 'Total Elemental Resistance',
      canonical: '#% total elemental resistance',
      kind: 'pseudo',
      value: 79,
      min: undefined,
      enabled: false,
      pseudo: true,
      weight: 90,
    };
    expect(applyFilterUpdate(pseudo, { enabled: true }).min).toBe(79);
    // An existing pseudo minimum is kept instead of being overwritten.
    expect(applyFilterUpdate({ ...pseudo, min: 71, enabled: false }, { enabled: true }).min).toBe(71);
  });

  it('does not overwrite explicit modifier minimums when enabling them', () => {
    const explicit: StatFilter = {
      key: 'stat:life',
      statId: 'explicit.stat_life',
      text: '+98 to maximum Life',
      canonical: '# to maximum life',
      kind: 'explicit',
      value: 98,
      min: 83,
      enabled: false,
      weight: 60,
    };
    const enabled = applyFilterUpdate(explicit, { enabled: true });
    expect(enabled.min).toBe(83);
    expect(enabled.enabled).toBe(true);
  });
});
