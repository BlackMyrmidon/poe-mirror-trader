import { describe, expect, it } from 'vitest';
import { deriveEquipmentFilters, parseDamageRanges } from '../src/core/equipmentFilters';
import { parseItem } from '../src/core/itemParser';
import { applyTolerance, buildStatFilters } from '../src/core/stats';
import { buildTradeQuery } from '../src/core/tradeQuery';

const POE2_WEAPON = `Item Class: Crossbows
Rarity: Rare
Doom Shooter
Expert Double Crossbow
--------
Physical Damage: 40-120 (augmented)
Elemental Damage: 10-20, 30-50 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.60 (augmented)
--------
Item Level: 82`;

const POE1_ARMOUR = `Rarity: Rare
Doom Shell
Vaal Regalia
--------
Quality: +20% (augmented)
Armour: 1,250 (augmented)
Evasion Rating: 640 (augmented)
Energy Shield: 210 (augmented)
--------
Item Level: 86`;

const POE2_ELEMENTAL_WEAPON = `Item Class: Wands
Rarity: Rare
Doom Bite
Attuned Wand
--------
Elemental Damage: 33-66 (augmented)
Critical Hit Chance: 7.00%
Attacks per Second: 1.50 (augmented)
--------
Item Level: 80`;

describe('equipment threshold filters (pseudo DPS / defences)', () => {
  it('parses damage ranges in clipboard and wiki styles', () => {
    expect(parseDamageRanges('17-68')).toEqual([{ min: 17, max: 68 }]);
    expect(parseDamageRanges('5-10, 20-30')).toEqual([
      { min: 5, max: 10 },
      { min: 20, max: 30 },
    ]);
    expect(parseDamageRanges('5 to 10, 20 to 30')).toEqual([
      { min: 5, max: 10 },
      { min: 20, max: 30 },
    ]);
    expect(parseDamageRanges('83-97 to 123-153')).toEqual([
      { min: 83, max: 97 },
      { min: 123, max: 153 },
    ]);
    expect(parseDamageRanges('')).toEqual([]);
  });

  it('derives Physical DPS, Elemental DPS and Total DPS for a weapon, grayed out and off by default', () => {
    const item = parseItem(POE2_WEAPON);
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => f.text)).toEqual(['Physical DPS', 'Elemental DPS', 'Total DPS']);
    expect(derived.every((f) => f.derived && f.pseudo && !f.enabled)).toBe(true);
    const phys = derived.find((f) => f.tradeFilterId === 'pdps')!;
    // (40+120)/2 * 1.60 = 128; the disabled preview shows the exact value.
    expect(phys.value).toBe(128);
    expect(phys.min).toBe(128);
    expect(phys.tradeGroup).toBe('equipment_filters');
    const ele = derived.find((f) => f.tradeFilterId === 'edps')!;
    // ((10+20)/2 + (30+50)/2) * 1.60 = 55 * 1.60 = 88
    expect(ele.value).toBe(88);
    expect(ele.min).toBe(88);
    expect(ele.contributors?.[0]).toBe('10–20, 30–50 elemental (mods incl.) × 1.6 APS = 88 DPS');
    const total = derived.find((f) => f.tradeFilterId === 'dps')!;
    // (80 + 55) * 1.60 = 216 total DPS.
    expect(total.value).toBe(216);
    expect(total.min).toBe(216);
    expect(total.tradeGroup).toBe('equipment_filters');
    expect(total.contributors?.[0]).toBe('40–120 phys + 10–20, 30–50 elemental × 1.6 APS = 216 DPS');
  });

  it('derives Total DPS including chaos damage for mixed-damage weapons', () => {
    const item = parseItem(`Item Class: Daggers
Rarity: Rare
Entropy Sever
Cinquedea
--------
Quality: +20% (augmented)
Physical Damage: 39-118 (augmented)
Chaos Damage: 175-300 (chaos)
Critical Hit Chance: 15.00%
Attacks per Second: 1.75
--------
Requires: Level 64, 69 Dex, 49 Int
--------
Item Level: 82`);
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => f.text)).toEqual(['Physical DPS', 'Total DPS']);
    expect(derived.find((f) => f.tradeFilterId === 'pdps')?.value).toBe(137.38);
    const total = derived.find((f) => f.tradeFilterId === 'dps')!;
    // ((39+118)/2 + (175+300)/2) * 1.75 = 316 * 1.75 = 553 Total DPS.
    expect(total.value).toBe(553);
    expect(total.min).toBe(553);
    expect(total.tradeGroup).toBe('equipment_filters');
    expect(total.contributors?.[0]).toBe('39–118 phys + 175–300 chaos × 1.75 APS = 553 DPS');
    const query = buildTradeQuery(item, [{ ...total, enabled: true }], { profile: 'quick' });
    expect((query.query.filters as any).equipment_filters.filters.dps).toEqual({ min: 553 });
    expect(applyTolerance(derived, 85).find((f) => f.tradeFilterId === 'dps')?.min).toBe(470);
  });

  it('keeps derived options disabled in every profile, including exact', () => {
    const item = parseItem(POE2_WEAPON);
    for (const profile of ['quick', 'broad', 'exact'] as const) {
      const built = buildStatFilters(item, [], profile);
      const derived = built.filters.filter((f) => f.derived);
      expect(derived.length).toBe(3);
      expect(derived.every((f) => !f.enabled)).toBe(true);
      // They are appended after the regular modifier rows.
      expect(built.filters.slice(-3).every((f) => f.derived)).toBe(true);
    }
    // Every profile previews the exact calculated value (no 85%/65% surprise).
    for (const profile of ['quick', 'broad', 'exact'] as const) {
      const built = buildStatFilters(item, [], profile);
      expect(built.filters.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(128);
      expect(built.filters.find((f) => f.tradeFilterId === 'edps')?.min).toBe(88);
      expect(built.filters.find((f) => f.tradeFilterId === 'dps')?.min).toBe(216);
    }
  });

  it('scales derived filters with the 75–100% tolerance helper', () => {
    const item = parseItem(POE2_WEAPON);
    const built = buildStatFilters(item, [], 'quick');
    const scaled = applyTolerance(built.filters, 80);
    expect(scaled.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(102.4);
    expect(scaled.find((f) => f.tradeFilterId === 'edps')?.min).toBe(70.4);
    expect(scaled.find((f) => f.tradeFilterId === 'dps')?.min).toBe(172.8);
    const exact = applyTolerance(built.filters, 100);
    expect(exact.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(128);
    expect(exact.find((f) => f.tradeFilterId === 'edps')?.min).toBe(88);
    expect(exact.find((f) => f.tradeFilterId === 'dps')?.min).toBe(216);
  });

  it('sends enabled DPS options as PoE 2 equipment_filters thresholds, not stats', () => {
    const item = parseItem(POE2_WEAPON);
    const built = buildStatFilters(item, [], 'quick');
    const enabled = built.filters.map((f) =>
      f.tradeFilterId === 'dps' || f.tradeFilterId === 'pdps' || f.tradeFilterId === 'edps'
        ? { ...f, enabled: true }
        : f,
    );
    const query = buildTradeQuery(item, enabled, { profile: 'quick' });
    const filters = query.query.filters as any;
    expect(filters.equipment_filters.filters.dps).toEqual({ min: 216 });
    expect(filters.equipment_filters.filters.pdps).toEqual({ min: 128 });
    expect(filters.equipment_filters.filters.edps).toEqual({ min: 88 });
    expect(query.query.stats[0].filters).toEqual([]);
    // Editable max values are passed through too.
    const withMax = enabled.map((f) => (f.tradeFilterId === 'pdps' ? { ...f, min: 100, max: 150 } : f));
    const q2 = buildTradeQuery(item, withMax, { profile: 'quick' });
    expect((q2.query.filters as any).equipment_filters.filters.pdps).toEqual({ min: 100, max: 150 });
  });

  it('shows the exact calculated DPS in the min preview (Soul Skewer example)', () => {
    const item = parseItem(`Item Class: Daggers
Rarity: Rare
Soul Skewer
Ritual Dagger
--------
Quality: +20% (augmented)
Physical Damage: 121-286 (augmented)
Lightning Damage: 3-80 (lightning)
Chaos Damage: 19-29 (chaos)
Critical Hit Chance: 16.00%
Attacks per Second: 1.70
--------
Requires: Level 78, 65 (augmented) Dex, 52 (augmented) Int
--------
Sockets: S
--------
Item Level: 80`);
    const exact = deriveEquipmentFilters(item, 'exact');
    const exactPhys = exact.find((f) => f.tradeFilterId === 'pdps')!;
    const exactEle = exact.find((f) => f.tradeFilterId === 'edps')!;
    // 121-286 avg = 203.5; * 1.70 APS = 345.95 PDPS. Chaos is not elemental.
    expect(exactPhys.value).toBe(345.95);
    expect(exactPhys.min).toBe(345.95);
    expect(exactPhys.contributors?.[0]).toBe('121–286 phys (quality & mods incl.) × 1.7 APS = 345.95 DPS');
    // 3-80 avg = 41.5; * 1.70 APS = 70.55 EDPS.
    expect(exactEle.value).toBe(70.55);
    expect(exactEle.min).toBe(70.55);
    const exactTotal = exact.find((f) => f.tradeFilterId === 'dps')!;
    // Physical 203.5 + Lightning 41.5 + Chaos 24 = 269 * 1.70 = 457.3 Total DPS.
    expect(exactTotal.value).toBe(457.3);
    expect(exactTotal.min).toBe(457.3);
    expect(exactTotal.contributors?.[0]).toBe('121–286 phys + 3–80 elemental + 19–29 chaos × 1.7 APS = 457.3 DPS');
    const quick = deriveEquipmentFilters(item, 'quick');
    // Every profile previews the exact calculated value in the min box.
    expect(quick.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(345.95);
    expect(quick.find((f) => f.tradeFilterId === 'edps')?.min).toBe(70.55);
    expect(quick.find((f) => f.tradeFilterId === 'dps')?.min).toBe(457.3);
    // The 85% tolerance chip scales all thresholds; 100% keeps the full value.
    const loosened = applyTolerance(quick, 85);
    expect(loosened.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(294);
    expect(loosened.find((f) => f.tradeFilterId === 'edps')?.min).toBe(59.9);
    expect(loosened.find((f) => f.tradeFilterId === 'dps')?.min).toBe(388.7);
    const full = applyTolerance(quick, 100);
    expect(full.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(345.95);
    expect(full.find((f) => f.tradeFilterId === 'edps')?.min).toBe(70.55);
    expect(full.find((f) => f.tradeFilterId === 'dps')?.min).toBe(457.3);
  });

  it('only offers Elemental DPS when the weapon has no physical damage', () => {
    const item = parseItem(POE2_ELEMENTAL_WEAPON);
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => f.text)).toEqual(['Elemental DPS']);
    // (33+66)/2 * 1.50 = 74.25 (two decimals kept)
    expect(derived[0].value).toBe(74.25);
    expect(derived[0].min).toBe(74.25);
  });

  it('uses quality-adjusted hit damage and displayed attack speed (no double quality)', () => {
    // Real-format PoE 2 clipboard example: Quality +14% is already reflected in
    // the displayed 177-289 Physical Damage; 233 avg * 1.20 aps = 279.6 PDPS,
    // 57 avg Cold * 1.20 aps = 68.4 EDPS.
    const item = parseItem(`Item Class: Bows
Rarity: Rare
Brood Fletch
Expert Composite Bow
--------
Quality: +14% (augmented)
Physical Damage: 177-289 (augmented)
Cold Damage: 39-75 (augmented)
Critical Hit Chance: 5.00%
Attacks per Second: 1.20
--------
Item Level: 76`);
    expect(item.properties.find((p) => p.label === 'Quality')?.value).toBe('+14%');
    expect(item.properties.find((p) => p.label === 'Physical Damage')?.value).toBe('177-289');
    expect(item.properties.find((p) => p.label === 'Cold Damage')?.value).toBe('39-75');
    const derived = deriveEquipmentFilters(item, 'exact');
    const phys = derived.find((f) => f.tradeFilterId === 'pdps')!;
    const ele = derived.find((f) => f.tradeFilterId === 'edps')!;
    expect(phys.value).toBe(279.6);
    expect(phys.min).toBe(279.6);
    expect(phys.contributors?.[0]).toBe('177–289 phys (quality & mods incl.) × 1.2 APS = 279.6 DPS');
    expect(ele.value).toBe(68.4);
    expect(ele.min).toBe(68.4);
    expect(ele.contributors?.[0]).toBe('39–75 elemental (mods incl.) × 1.2 APS = 68.4 DPS');
    const total = derived.find((f) => f.tradeFilterId === 'dps')!;
    expect(total.value).toBe(348);
    expect(total.contributors?.[0]).toBe('177–289 phys + 39–75 elemental × 1.2 APS = 348 DPS');
    // Quick previews the exact value too; the 85% chip scales to 237.6 / 58.1 / 295.8.
    const quick = deriveEquipmentFilters(item, 'quick');
    expect(quick.find((f) => f.tradeFilterId === 'pdps')?.min).toBe(279.6);
    expect(quick.find((f) => f.tradeFilterId === 'edps')?.min).toBe(68.4);
    expect(quick.find((f) => f.tradeFilterId === 'dps')?.min).toBe(348);
    expect(applyTolerance(quick, 85).find((f) => f.tradeFilterId === 'pdps')?.min).toBe(237.6);
    expect(applyTolerance(quick, 85).find((f) => f.tradeFilterId === 'edps')?.min).toBe(58.1);
    expect(applyTolerance(quick, 85).find((f) => f.tradeFilterId === 'dps')?.min).toBe(295.8);
    // Lightning/Fire damage lines with element annotations are also counted.
    const lightning = parseItem(`Item Class: Bows
Rarity: Rare
Doom Arc
Composite Bow
--------
Physical Damage: 20-40 (augmented)
Fire Damage: 4-8 (fire)
Lightning Damage: 6-18 (lightning)
Attacks per Second: 1.20
--------
Item Level: 80`);
    expect(lightning.properties.find((p) => p.label === 'Lightning Damage')?.value).toBe('6-18');
    const dual = deriveEquipmentFilters(lightning, 'exact');
    // Fire avg 6 + Lightning avg 12 = 18 * 1.2 = 21.6 EDPS; phys 30 * 1.2 = 36 PDPS;
    // Total DPS = (30 + 18) * 1.2 = 57.6.
    expect(dual.find((f) => f.tradeFilterId === 'pdps')?.value).toBe(36);
    expect(dual.find((f) => f.tradeFilterId === 'edps')?.value).toBe(21.6);
    expect(dual.find((f) => f.tradeFilterId === 'dps')?.value).toBe(57.6);
  });

  it('derives Armour, Evasion Rating and Energy Shield and routes PoE 1 filters correctly', () => {
    const item = parseItem(POE1_ARMOUR);
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => [f.text, f.value, f.tradeGroup, f.tradeFilterId])).toEqual([
      ['Armour', 1250, 'armour_filters', 'ar'],
      ['Evasion Rating', 640, 'armour_filters', 'ev'],
      ['Energy Shield', 210, 'armour_filters', 'es'],
    ]);
    expect(derived.every((f) => !f.enabled && f.derived)).toBe(true);
    const built = buildStatFilters(item, [], 'quick');
    const enabled = built.filters.map((f) => (f.derived ? { ...f, enabled: true } : f));
    const query = buildTradeQuery(item, enabled, { profile: 'quick' });
    const filters = query.query.filters as any;
    expect(filters.armour_filters.filters).toEqual({
      ar: { min: 1250 },
      ev: { min: 640 },
      es: { min: 210 },
    });
    expect(filters.equipment_filters).toBeUndefined();
    expect(filters.weapon_filters).toBeUndefined();
    expect(query.query.stats[0].filters).toEqual([]);
  });

  it('routes PoE 1 weapon DPS to weapon_filters', () => {
    const text = POE2_WEAPON.replace('Item Class: Crossbows\n', '').replace('Expert Double Crossbow', 'Siege Axe');
    const item = parseItem(text);
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => f.tradeGroup)).toEqual(['weapon_filters', 'weapon_filters', 'weapon_filters']);
    const enabled = derived.map((f) => ({ ...f, enabled: true }));
    const query = buildTradeQuery(item, enabled, { profile: 'quick' });
    expect((query.query.filters as any).weapon_filters.filters.dps).toBeTruthy();
    expect((query.query.filters as any).weapon_filters.filters.pdps).toBeTruthy();
    expect((query.query.filters as any).weapon_filters.filters.edps).toBeTruthy();
    expect((query.query.filters as any).armour_filters).toBeUndefined();
  });

  it('derives intrinsic Chance to Block for shields and routes it as a block threshold', () => {
    const shield = parseItem(`Item Class: Shields
Rarity: Rare
Doom Wall
Grand Targe
--------
Armour: 112 (augmented)
Evasion Rating: 102 (augmented)
Energy Shield: 45 (augmented)
Block chance: 25%
--------
Requires: Level 70
--------
Item Level: 82`);
    expect(shield.properties.find((p) => /block/i.test(p.label))?.value).toBe('25%');
    const derived = deriveEquipmentFilters(shield, 'quick');
    expect(derived.map((f) => [f.text, f.value, f.tradeFilterId])).toEqual([
      ['Armour', 112, 'ar'],
      ['Evasion Rating', 102, 'ev'],
      ['Energy Shield', 45, 'es'],
      ['Chance to Block', 25, 'block'],
    ]);
    expect(derived.every((f) => !f.enabled && f.derived)).toBe(true);
    const block = derived.find((f) => f.tradeFilterId === 'block')!;
    expect(block.min).toBe(25);
    expect(block.tradeGroup).toBe('equipment_filters');
    const enabled = derived.map((f) => ({ ...f, enabled: true }));
    const query = buildTradeQuery(shield, enabled, { profile: 'quick' });
    const filters = query.query.filters as any;
    expect(filters.equipment_filters.filters).toEqual({
      ar: { min: 112 },
      ev: { min: 102 },
      es: { min: 45 },
      block: { min: 25 },
    });
    // 75–100% tolerance scales block chance like every other numeric filter.
    const scaled = applyTolerance(derived, 80).find((f) => f.tradeFilterId === 'block');
    expect(scaled?.min).toBe(Math.floor(25 * 0.8));
    expect(applyTolerance(derived, 100).find((f) => f.tradeFilterId === 'block')?.min).toBe(25);

    // PoE 1 shields put block in armour_filters.
    const poe1Shield = parseItem(`Rarity: Rare
Gloom Spell
Titanium Spirit Shield
--------
Quality: +20% (augmented)
Chance to Block: 43% (augmented)
Energy Shield: 226 (augmented)
--------
Item Level: 85`);
    const poe1Derived = deriveEquipmentFilters(poe1Shield, 'quick');
    expect(poe1Derived.map((f) => [f.text, f.value, f.tradeGroup, f.tradeFilterId])).toEqual([
      ['Energy Shield', 226, 'armour_filters', 'es'],
      ['Chance to Block', 43, 'armour_filters', 'block'],
    ]);
    const q1 = buildTradeQuery(
      poe1Shield,
      poe1Derived.map((f) => ({ ...f, enabled: true })),
      { profile: 'quick' },
    );
    const f1 = q1.query.filters as any;
    expect(f1.armour_filters.filters.block).toEqual({ min: 43 });
    expect(f1.armour_filters.filters.es).toEqual({ min: 226 });
    expect(f1.equipment_filters).toBeUndefined();
  });

  it('derives Runic Ward and Spirit thresholds for PoE 2 and routes them as equipment filters', () => {
    const item = parseItem(`Item Class: Shields
Rarity: Rare
Doom Wall
Grand Targe
--------
Armour: 112 (augmented)
Evasion Rating: 102 (augmented)
Energy Shield: 45 (augmented)
Runic Ward: 185 (augmented)
Spirit: 120 (augmented)
Block chance: 25%
--------
Requires: Level 70
--------
Item Level: 82`);
    expect(item.properties.find((p) => p.label === 'Runic Ward')?.value).toBe('185');
    expect(item.properties.find((p) => p.label === 'Spirit')?.value).toBe('120');
    const derived = deriveEquipmentFilters(item, 'quick');
    expect(derived.map((f) => [f.text, f.value, f.tradeGroup, f.tradeFilterId])).toEqual([
      ['Armour', 112, 'equipment_filters', 'ar'],
      ['Evasion Rating', 102, 'equipment_filters', 'ev'],
      ['Energy Shield', 45, 'equipment_filters', 'es'],
      ['Runic Ward', 185, 'equipment_filters', 'ward'],
      ['Spirit', 120, 'equipment_filters', 'spirit'],
      ['Chance to Block', 25, 'equipment_filters', 'block'],
    ]);
    expect(derived.every((f) => !f.enabled && f.min === f.value)).toBe(true);
    const enabled = derived.map((f) => ({ ...f, enabled: true }));
    const query = buildTradeQuery(item, enabled, { profile: 'quick' });
    expect((query.query.filters as any).equipment_filters.filters).toEqual({
      ar: { min: 112 },
      ev: { min: 102 },
      es: { min: 45 },
      ward: { min: 185 },
      spirit: { min: 120 },
      block: { min: 25 },
    });
    // PoE 1 does not derive the PoE 2-only Runic Ward / Spirit thresholds.
    const poe1 = parseItem(
      `Rarity: Rare
Doom Wall
Grand Targe
--------
Armour: 112
Spirit: 50
Runic Ward: 20
--------
Item Level: 82`,
      { foregroundGame: 'poe1' },
    );
    expect(deriveEquipmentFilters(poe1, 'quick').map((f) => f.tradeFilterId)).toEqual(['ar']);
  });

  it('derives nothing for items without weapon or defence properties', () => {
    const item = parseItem(`Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring\n--------\nItem Level: 82`);
    expect(deriveEquipmentFilters(item, 'quick')).toEqual([]);
  });
});
