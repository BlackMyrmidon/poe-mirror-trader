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
  { id: 'explicit.stat_as_local', text: '#% increased Attack Speed (Local)', type: 'explicit' },
  { id: 'explicit.stat_as', text: '#% increased Attack Speed', type: 'explicit' },
  { id: 'rune.stat_strength', text: '+# to Strength', type: 'rune' },
  { id: 'explicit.stat_1829102168', text: '#% increased Duration of Damaging Ailments on Enemies', type: 'explicit' },
  { id: 'explicit.stat_3863309166', text: 'Gain # Tailwind when you enter Stealth', type: 'explicit' },
  { id: 'explicit.stat_1303248024', text: '#% increased Magnitude of Ailments you inflict', type: 'explicit' },
  { id: 'explicit.stat_1658498488', text: 'Corrupted Blood cannot be inflicted on you', type: 'explicit' },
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

  it('only prefers (Local) modifiers on weapons', () => {
    const weapon = { category: 'weapon' as const };
    const ring = { category: 'accessory' as const };
    expect(resolveStat('18% increased Attack Speed', 'explicit', index, weapon)?.id).toBe('explicit.stat_as_local');
    expect(resolveStat('18% increased Attack Speed', 'explicit', index, ring)?.id).toBe('explicit.stat_as');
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
    // Explicit resistances are shadowed by the enabled pseudo and disabled by default.
    const fire = filters.find((f) => f.statId === 'explicit.stat_fire_res');
    expect(fire?.enabled).toBe(false);
    // Life and mana are high enough priority to be enabled, attributes are not.
    expect(filters.find((f) => f.statId === 'explicit.stat_life')?.enabled).toBe(true);
    expect(filters.find((f) => f.statId === 'explicit.stat_int')?.enabled).toBe(false);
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

  it('uses looser thresholds and fewer filters in broad profile', () => {
    const { filters } = buildStatFilters(item, STATS, 'broad');
    const enabled = filters.filter((f) => f.enabled);
    expect(enabled.length).toBeLessThanOrEqual(2);
    const pseudo = enabled.find((f) => f.pseudo);
    expect(pseudo?.min).toBe(Math.floor(79 * 0.72));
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

  it('groups implicit modifiers at the top before explicit and pseudo filters', () => {
    const { filters } = buildStatFilters(item, STATS, 'quick');
    const implicit = filters.filter(isImplicitSlotFilter);
    expect(implicit.map((f) => f.statId)).toEqual(['implicit.stat_cold_res']);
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
