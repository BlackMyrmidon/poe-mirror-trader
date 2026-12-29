import { describe, expect, it } from 'vitest';
import { exchangeCategoryCandidates } from '../src/lib/currencyExchange';

describe('exchange category routing', () => {
  it('routes PoE 2 essences to the Essences feed before Currency', () => {
    const candidates = exchangeCategoryCandidates('poe2', 'Perfect Essence of Battle');
    expect(candidates[0]).toBe('Essences');
    expect(candidates).toContain('Currency');
  });

  it('routes PoE 2 currency-like item families to their poe.ninja feeds', () => {
    expect(exchangeCategoryCandidates('poe2', 'Perfect Rune of the Titan')[0]).toBe('Runes');
    expect(exchangeCategoryCandidates('poe2', 'Uncut Skill Gem')[0]).toBe('UncutGems');
    expect(exchangeCategoryCandidates('poe2', 'Soul Core of Tacati')[0]).toBe('SoulCores');
    expect(exchangeCategoryCandidates('poe2', 'Omen of Whittling')[0]).toBe('Ritual');
    expect(exchangeCategoryCandidates('poe1', 'Deafening Essence of Woe')[0]).toBe('Essence');
    expect(exchangeCategoryCandidates('poe1', 'Deafening Essence of Woe')).toContain('Currency');
  });
});
