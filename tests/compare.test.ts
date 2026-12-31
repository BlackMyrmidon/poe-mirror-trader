import { describe, expect, it } from 'vitest';
import {
  buildCompareSnapshot,
  compareAffixCanonicals,
  compareMetricRows,
  compareMetrics,
  isCurrentComparePin,
  sharedAffixTexts,
} from '../src/core/compare';
import { parseItem } from '../src/core/itemParser';
import { canonicalStatText } from '../src/core/stats';
import type { StatFilter } from '../src/core/types';

function weapon(name: string, lightningText: string, max: number): string {
  return `Item Class: Daggers
Rarity: Rare
${name}
Ritual Dagger
--------
Physical Damage: 100-${max}
Critical Hit Chance: 5.00%
Attacks per Second: 2.00
--------
Item Level: 80
--------
{ Prefix Modifier "Test" (Tier: 2) - Damage }
50% increased Physical Damage
{ Suffix Modifier "Test" (Tier: 2) }
${lightningText}`;
}

const RING = `Item Class: Rings
Rarity: Rare
Doom Loop
Sapphire Ring
--------
Item Level: 80
--------
{ Implicit Modifier - Resistance, Cold }
+22(20-30)% to Cold Resistance
--------
{ Prefix Modifier "Virile" (Tier: 5) - Life }
+98(90-99) to maximum Life`;

describe('item comparison helpers', () => {
  it('captures derived metrics and affix canonicals in a pin snapshot', () => {
    const first = parseItem(weapon('First', '+20% to Fire Resistance', 200), { game: 'poe2' });
    expect(compareMetrics(first)).toEqual({ pdps: 300 });
    expect(compareAffixCanonicals(first)).toContain(canonicalStatText('50% increased Physical Damage'));
    const pin = buildCompareSnapshot(first, 'raw-first', { estimatePrimary: 10, primaryCurrency: 'divine' });
    expect(pin).toMatchObject({
      game: 'poe2',
      rawText: 'raw-first',
      name: 'First',
      baseType: 'Ritual Dagger',
      estimatePrimary: 10,
      primaryCurrency: 'divine',
      metrics: { pdps: 300 },
    });
    expect(isCurrentComparePin(pin, first, 'raw-first')).toBe(true);
    expect(isCurrentComparePin(pin, first, 'raw-other')).toBe(false);
    expect(isCurrentComparePin(pin, null, 'raw-first')).toBe(false);
  });

  it('computes DPS deltas and shared affixes against the pinned item', () => {
    const first = parseItem(weapon('First', '+20% to Fire Resistance', 200), { game: 'poe2' });
    const second = parseItem(weapon('Second', '+30% to Cold Resistance', 240), { game: 'poe2' });
    const pin = buildCompareSnapshot(first, 'raw-first', { estimatePrimary: 10, primaryCurrency: 'divine' });
    const rows = compareMetricRows(pin, second);
    expect(rows).toEqual([{ id: 'pdps', label: 'Phys DPS', pinned: 300, current: 340, delta: 40 }]);
    const physical = canonicalStatText('50% increased Physical Damage');
    const filters: StatFilter[] = [
      {
        key: 'stat:one',
        statId: 'explicit.stat_phys',
        text: '50% increased Physical Damage',
        canonical: physical,
        kind: 'explicit',
        enabled: true,
        min: 42,
        weight: 48,
      },
      {
        key: 'stat:fire',
        statId: 'explicit.stat_fire',
        text: '+20% to Fire Resistance',
        canonical: canonicalStatText('+20% to Fire Resistance'),
        kind: 'explicit',
        enabled: false,
        min: 17,
        weight: 40,
      },
    ];
    expect(sharedAffixTexts(pin, second, filters)).toEqual(['50% increased Physical Damage']);
    const ring = parseItem(RING, { game: 'poe2' });
    expect(compareMetricRows(pin, ring)).toEqual([
      { id: 'pdps', label: 'Phys DPS', pinned: 300, current: null, delta: null },
    ]);
    expect(sharedAffixTexts(pin, ring, filters)).toEqual([]);
  });
});
