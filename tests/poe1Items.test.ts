import { describe, expect, it } from 'vitest';
import { parseItem } from '../src/core/itemParser';
import { buildStatFilters } from '../src/core/stats';
import { buildTradeQuery } from '../src/core/tradeQuery';
import type { TradeStat } from '../src/core/types';

const POE1_STAFF = `Item Class: Staves
Rarity: Rare
Pandemonium Weaver
Primordial Staff
--------
Staff
Quality: +20% (augmented)
Physical Damage: 55-165
Critical Strike Chance: 8.00%
Attacks per Second: 1.15
Weapon Range: 1.3 metres
--------
Requirements:
Level: 64
Str: 121
Dex: 51
Int: 121
--------
Sockets: B-W-R-R-W W 
--------
Item Level: 86
--------
Quality does not increase Physical Damage (enchant)
Grants 1% increased Elemental Damage per 2% Quality (enchant)
--------
{ Implicit Modifier }
+25% Chance to Block Spell Damage
--------
{ Fractured Prefix Modifier "Electrocuting" (Tier: 1) — Damage, Elemental, Lightning, Caster }
Adds 24(11-31) to 427(405-429) Lightning Damage to Spells
{ Prefix Modifier "Typhoon Lord's" (Tier: 1) — Elemental, Lightning, Caster, Gem }
+4 to Level of all Lightning Spell Skill Gems
{ Master Crafted Prefix Modifier "Upgraded" (Rank: 4) — Damage, Caster }
104(96-115)% increased Spell Damage
{ Suffix Modifier "of Sortilege" (Tier: 2) — Caster, Speed }
41(38-43)% increased Cast Speed
{ Master Crafted Suffix Modifier "of Crafting" }
Can have up to 3 Crafted Modifiers — Unscalable Value
{ Master Crafted Suffix Modifier "of Craft" (Rank: 2) — Caster, Critical }
113(90-120)% increased Spell Critical Strike Chance
--------
Fractured Item`;

const POE1_STAFF_STATS: TradeStat[] = [
  { id: 'implicit.stat_block_spells', text: '+#% Chance to Block Spell Damage', type: 'implicit' },
  { id: 'enchant.stat_no_phys_quality', text: 'Quality does not increase Physical Damage', type: 'enchant' },
  {
    id: 'enchant.stat_ele_quality',
    text: 'Grants #% increased Elemental Damage per #% Quality',
    type: 'enchant',
  },
  {
    id: 'fractured.stat_spell_lightning',
    text: 'Adds # to # Lightning Damage to Spells',
    type: 'fractured',
  },
  {
    id: 'explicit.stat_spell_skill_level',
    text: '+# to Level of all Lightning Spell Skill Gems',
    type: 'explicit',
  },
  { id: 'crafted.stat_spell_damage', text: '#% increased Spell Damage', type: 'crafted' },
  { id: 'explicit.stat_cast_speed', text: '#% increased Cast Speed', type: 'explicit' },
  { id: 'crafted.stat_crafted_mods', text: 'Can have up to # Crafted Modifiers', type: 'crafted' },
  { id: 'crafted.stat_spell_crit', text: '#% increased Spell Critical Strike Chance', type: 'crafted' },
  { id: 'pseudo.pseudo_number_of_empty_prefix_mods', text: '# Empty Prefix Modifiers', type: 'pseudo' },
  { id: 'pseudo.pseudo_number_of_empty_suffix_mods', text: '# Empty Suffix Modifiers', type: 'pseudo' },
];

describe('PoE 1 advanced item copy', () => {
  it('parses weapon archetype properties, requirements, sockets and advanced affix metadata', () => {
    const item = parseItem(POE1_STAFF);
    expect(item.game).toBe('poe1');
    expect(item.category).toBe('weapon');
    expect(item.baseType).toBe('Primordial Staff');
    expect(item.quality).toBe(20);
    expect(item.itemLevel).toBe(86);
    expect(item.requirements).toEqual({ level: 64, str: 121, dex: 51, int: 121 });
    expect(item.sockets).toBe('B-W-R-R-W W');
    expect(item.links).toBe(5);
    expect(item.properties.find((p) => p.label === 'Physical Damage')?.value).toBe('55-165');
    expect(item.properties.find((p) => p.label === 'Attacks per Second')?.value).toBe('1.15');
    expect(item.enchantMods).toHaveLength(2);
    expect(item.implicitMods).toEqual(['+25% Chance to Block Spell Damage']);
    expect(item.fracturedMods).toEqual(['Adds 24 to 427 Lightning Damage to Spells']);
    expect(item.explicitMods).toContain('+4 to Level of all Lightning Spell Skill Gems');
    expect(item.explicitMods).toContain('41% increased Cast Speed');
    expect(item.craftedMods).toContain('104% increased Spell Damage');
    expect(item.craftedMods).toContain('Can have up to 3 Crafted Modifiers');
    expect(item.craftedMods).toContain('113% increased Spell Critical Strike Chance');
    expect(item.explicitMods).not.toContain('Staff');
    expect(item.mods.some((m) => /^(?:Quality:|Physical Damage:|Attacks per Second:)/.test(m.text))).toBe(false);
    expect(item.isFractured).toBe(true);
  });

  it('auto-selects every rolled non-implicit affix for a PoE 1 caster staff', () => {
    const item = parseItem(POE1_STAFF);
    const { filters, unmatched } = buildStatFilters(item, POE1_STAFF_STATS, 'quick');
    expect(unmatched).toEqual([]);
    const byId = new Map(filters.map((filter) => [filter.statId, filter]));
    for (const id of [
      'fractured.stat_spell_lightning',
      'explicit.stat_spell_skill_level',
      'crafted.stat_spell_damage',
      'explicit.stat_cast_speed',
      'crafted.stat_crafted_mods',
      'crafted.stat_spell_crit',
    ]) {
      expect(byId.get(id)?.enabled).toBe(true);
    }
    expect(byId.get('implicit.stat_block_spells')?.enabled).toBe(false);
    expect(byId.get('enchant.stat_no_phys_quality')?.enabled).toBe(false);
    expect(byId.get('enchant.stat_ele_quality')?.enabled).toBe(false);
    expect(byId.get('fractured.stat_spell_lightning')).toMatchObject({
      value: 225.5,
      averaged: true,
      min: 191,
    });
    const pdps = filters.find((filter) => filter.tradeFilterId === 'pdps');
    expect(pdps).toMatchObject({ derived: true, enabled: false, tradeGroup: 'weapon_filters' });
    expect(pdps?.value).toBeCloseTo(((55 + 165) / 2) * 1.15, 2);
    const query = buildTradeQuery(item, filters, { profile: 'quick' });
    expect(query.query.type).toBeUndefined();
    expect((query.query.filters as any).type_filters.filters.category.option).toBe('weapon.staff');
  });

  it('leaves PoE 1 enchanted modifiers unchecked and out of trade queries in every profile', () => {
    const item = parseItem(POE1_STAFF);
    for (const profile of ['quick', 'broad', 'exact'] as const) {
      const { filters } = buildStatFilters(item, POE1_STAFF_STATS, profile);
      const byId = new Map(filters.map((filter) => [filter.statId, filter]));
      expect(byId.get('enchant.stat_no_phys_quality')?.enabled, profile).toBe(false);
      expect(byId.get('enchant.stat_ele_quality')?.enabled, profile).toBe(false);
      expect(byId.get('explicit.stat_cast_speed')?.enabled, profile).toBe(true);
      const query = buildTradeQuery(item, filters, { profile });
      const statIds = query.query.stats[0].filters.map((filter) => filter.id);
      expect(statIds).not.toContain('enchant.stat_no_phys_quality');
      expect(statIds).not.toContain('enchant.stat_ele_quality');
      expect(statIds).toContain('explicit.stat_cast_speed');
      const spellLightning = query.query.stats[0].filters.find(
        (filter) => filter.id === 'fractured.stat_spell_lightning',
      );
      const expectedMin = profile === 'exact' ? 225.5 : profile === 'quick' ? 191 : 146;
      expect(spellLightning?.value?.min).toBe(expectedMin);
    }
  });

  it('does not auto-enable a PoE 1 enchant when the item has no rolled affixes', () => {
    const item = parseItem(`Item Class: Staves
Rarity: Normal
Primordial Staff
--------
Staff
Quality: +20% (augmented)
Physical Damage: 55-165
Critical Strike Chance: 8.00%
Attacks per Second: 1.15
Weapon Range: 1.3 metres
--------
Requirements:
Level: 64
Str: 121
Dex: 51
Int: 121
--------
Sockets: B-W-R-R-W W 
--------
Item Level: 86
--------
Quality does not increase Physical Damage (enchant)
Grants 1% increased Elemental Damage per 2% Quality (enchant)
--------
{ Implicit Modifier }
+25% Chance to Block Spell Damage`);
    const { filters } = buildStatFilters(item, POE1_STAFF_STATS, 'quick');
    expect(filters.some((filter) => filter.kind === 'enchant' && filter.enabled)).toBe(false);
    expect(filters.some((filter) => filter.kind === 'implicit' && filter.enabled)).toBe(false);
  });

  it('keeps unique flavour text out of modifiers and builds a unique trade query', () => {
    const item = parseItem(`Item Class: Helmets
Rarity: Unique
Veil of Flesh
Callous Mask
--------
Quality: +20% (augmented)
Evasion Rating: 376 (augmented)
Energy Shield: 78 (augmented)
--------
Requirements:
Level: 70
Str: 111
Dex: 68
Int: 98
--------
Sockets: W-W-B-W 
--------
Item Level: 85
--------
{ Corruption Implicit Modifier — Elemental, Lightning, Ailment }
27(25-30)% increased Effect of Shock
--------
{ Unique Modifier — Critical }
+0.47(0.3-0.5)% to Critical Strike Chance
{ Unique Modifier — Defences, Evasion, Energy Shield }
132(100-160)% increased Evasion and Energy Shield
{ Unique Modifier — Life }
19(14-20)% increased maximum Life
{ Unique Modifier — Life }
Skills Cost Life instead of 100% of Mana Cost
{ Unique Modifier }
Gain Bitterblood equal to Life spent
Maximum Bitterblood is equal to your Maximum Life
--------
The rite demanded the blood of its practitioner.
And so, hands stained by fratricide, the witch doctor
chose for his fallen twin a most grisly remembrance.
--------
Corrupted`);
    expect(item.game).toBe('poe1');
    expect(item.name).toBe('Veil of Flesh');
    expect(item.baseType).toBe('Callous Mask');
    expect(item.category).toBe('armour');
    expect(item.requirements).toEqual({ level: 70, str: 111, dex: 68, int: 98 });
    expect(item.sockets).toBe('W-W-B-W');
    expect(item.links).toBe(4);
    expect(item.implicitMods).toEqual(['27% increased Effect of Shock']);
    expect(item.explicitMods).toHaveLength(6);
    expect(item.flavourText.join(' ')).toContain('The rite demanded the blood of its practitioner.');
    expect(item.mods.some((mod) => /rite demanded|fratricide|grisly remembrance/i.test(mod.text))).toBe(false);
    const query = buildTradeQuery(item, [], { profile: 'quick' });
    expect(query.query.name).toBe('Veil of Flesh');
    expect(query.query.type).toBe('Callous Mask');
    expect((query.query.filters as any).type_filters.filters.category).toBeUndefined();
  });
});
