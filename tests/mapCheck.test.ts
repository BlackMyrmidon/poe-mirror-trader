import { describe, expect, it } from 'vitest';
import { analyzeMap } from '../src/core/mapCheck';
import { SAMPLE_MAPS } from '../src/core/sampleItems';

describe('analyzeMap — Path of Exile 2 waystone', () => {
  const sample = SAMPLE_MAPS.poe2[0].text;

  it('flags the waystone as dangerous and resolves properties', () => {
    const result = analyzeMap(sample, 'xp', { game: 'poe2' });
    expect(result.item.mapTier).toBe(15);
    expect(result.verdict).toBe('danger');
    expect(result.deadlyCount).toBeGreaterThanOrEqual(1);
    expect(result.results.some((r) => r.text.startsWith('Waystone Tier'))).toBe(false);
    expect(result.results.every((r) => !/Item Quantity/.test(r.text) || r.fromProperty)).toBe(true);
    expect(result.rewardCount).toBeGreaterThanOrEqual(2);
  });

  it('uses the PoE 2 critical hit rule (tier 3), not the PoE 1 rule', () => {
    const result = analyzeMap(sample, 'currency', { game: 'poe2' });
    const crit = result.results.find((r) => /Critical Hit Chance/.test(r.text));
    expect(crit?.ruleId).toBe('poe2-crit-chance');
    expect(crit?.severity).toBe(3);
    const damage = result.results.find((r) => /Monsters deal/.test(r.text));
    expect(damage?.ruleId).toBe('poe2-extra-damage');
    expect(damage?.severity).toBe(2);
    const stun = result.results.find((r) => /Stun Buildup/.test(r.text));
    expect(stun?.ruleId).toBe('poe2-stun');
    expect(stun?.severity).toBe(2);
  });

  it('produces a compact stash regex covering matched rules', () => {
    const result = analyzeMap(sample, 'xp', { game: 'poe2' });
    expect(result.stashRegex).toContain('Critical Hit Chance');
    expect(result.stashRegex).toContain('Stun Buildup');
    expect(result.stashRegex).toContain('Rare Monsters');
    expect(result.stashRegex.length).toBeLessThanOrEqual(240);
  });

  it('safe profile hides reward rules but keeps dangers', () => {
    const result = analyzeMap(sample, 'safe', { game: 'poe2' });
    expect(result.results.some((r) => r.kind !== 'danger' && r.matched)).toBe(false);
    expect(result.verdict).toBe('danger');
  });

  it('currency profile prioritises quantity and pack size', () => {
    const result = analyzeMap(sample, 'currency', { game: 'poe2' });
    expect(result.results.some((r) => r.ruleId === 'prop:High Item Quantity' && r.matched)).toBe(true);
    expect(result.results.some((r) => r.ruleId === 'reward-rare-packs' && r.matched)).toBe(true);
  });
});

describe('analyzeMap — Path of Exile 1 map', () => {
  const sample = SAMPLE_MAPS.poe1[0].text;

  it('matches reflect, no regen, crit and extra damage at the right tiers', () => {
    const result = analyzeMap(sample, 'xp', { game: 'poe1' });
    expect(result.item.mapTier).toBe(16);
    expect(result.verdict).toBe('danger');
    const byRule = new Map(result.results.map((r) => [r.ruleId, r]));
    expect(byRule.get('poe1-reflect-ele')?.severity).toBe(3);
    expect(byRule.get('poe1-no-regen')?.severity).toBe(3);
    expect(byRule.get('poe1-extra-damage')?.severity).toBe(3);
    expect(byRule.get('poe1-monster-crit')?.severity).toBe(2);
    expect(byRule.get('poe1-ground')?.severity).toBe(2);
    expect(byRule.has('poe2-crit-chance')).toBe(false);
    expect(result.stashRegex).toContain('cannot regenerate');
  });

  it('applies custom rules', () => {
    const result = analyzeMap(sample, 'safe', {
      game: 'poe1',
      customRules: [
        {
          id: 'custom-leech',
          label: 'No leech',
          pattern: 'cannot leech',
          severity: 3,
        },
      ],
    });
    // The sample has no leech line, so custom rules must not invent matches.
    expect(result.results.some((r) => r.ruleId === 'custom-leech')).toBe(false);
    const withLeech = sample.replace(
      'Area has patches of Burning Ground',
      'Area has patches of Burning Ground\nPlayers cannot Leech Life, Mana or Energy Shield',
    );
    const result2 = analyzeMap(withLeech, 'safe', {
      game: 'poe1',
      customRules: [{ id: 'custom-leech', label: 'No leech', pattern: 'cannot leech', severity: 3 }],
    });
    expect(result2.results.some((r) => r.ruleId === 'custom-leech' && r.severity === 3)).toBe(true);
  });
});
