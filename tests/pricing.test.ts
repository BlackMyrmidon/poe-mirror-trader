import { describe, expect, it } from 'vitest';
import {
  convertCurrency,
  convertToPrimary,
  findExchangeMatch,
  formatAmount,
  primaryToCurrency,
  shortCurrency,
} from '../src/core/format';
import {
  estimateFromExchange,
  estimateFromListings,
  median,
  priceListings,
  quantile,
  withDisplayValues,
} from '../src/core/pricing';
import type { ExchangeItem, ExchangeOverview, StatFilter, TradeListing } from '../src/core/types';

const OVERVIEW: ExchangeOverview = {
  game: 'poe2',
  league: 'Test League',
  primary: 'divine',
  secondary: 'chaos',
  rates: { exalted: 350, chaos: 20 },
  fetchedAt: Date.now(),
  items: [
    { id: 'divine', name: 'Divine Orb', primaryValue: 1, volumePrimaryValue: 100, sparkline: [0, 1], changePercent: 1 },
    {
      id: 'exalted',
      name: 'Exalted Orb',
      primaryValue: 1 / 350,
      volumePrimaryValue: 200,
      sparkline: [0, -2],
      changePercent: -2,
    },
    {
      id: 'chaos',
      name: 'Chaos Orb',
      primaryValue: 1 / 20,
      volumePrimaryValue: 300,
      sparkline: [0, 3],
      changePercent: 3,
    },
    {
      id: 'mirror',
      name: 'Mirror of Kalandra',
      primaryValue: 2500,
      volumePrimaryValue: 50,
      sparkline: [0, 4],
      changePercent: 4,
    },
  ],
};

function listing(id: string, amount: number, currency: string, mods: string[] = []): TradeListing {
  return {
    id,
    price: { amount, currency },
    account: { name: `seller${id}#1`, ign: `seller${id}`, status: 'online' },
    item: {
      name: 'Test Item',
      typeLine: 'Sapphire Ring',
      rarity: 'Rare',
      properties: [],
      requirements: [],
      enchantMods: [],
      runeMods: [],
      implicitMods: [],
      explicitMods: mods,
      craftedMods: [],
      fracturedMods: [],
      desecratedMods: [],
      pseudoMods: [],
    },
  };
}

describe('currency conversion', () => {
  it('converts listing currencies to primary and display currencies', () => {
    expect(convertToPrimary(350, 'exalted', OVERVIEW)).toBeCloseTo(1);
    expect(convertToPrimary(20, 'chaos', OVERVIEW)).toBeCloseTo(1);
    expect(convertToPrimary(1, 'mirror', OVERVIEW)).toBe(2500);
    expect(convertToPrimary(5, 'unknown-orb', OVERVIEW)).toBeNull();
    expect(primaryToCurrency(2, 'exalted', OVERVIEW)).toBe(700);
    expect(primaryToCurrency(700, 'divine', OVERVIEW)).toBe(700);
    expect(primaryToCurrency(2, 'chaos', OVERVIEW)).toBe(40);
    expect(convertCurrency(1, 'divine', 'chaos', OVERVIEW)).toBe(20);
    expect(convertCurrency(1, 'divine', 'exalted', OVERVIEW)).toBe(350);
  });

  it('formats amounts and currency labels cleanly', () => {
    expect(formatAmount(12.345)).toBe('12.35');
    expect(formatAmount(1234)).toBe('1,234');
    expect(formatAmount(12345)).toBe('12.3k');
    expect(formatAmount(null)).toBe('—');
    expect(shortCurrency('divine')).toBe('div');
    expect(shortCurrency('exalted')).toBe('exalted');
  });

  it('matches currency names to exchange entries', () => {
    expect(findExchangeMatch(OVERVIEW, 'Divine Orb')?.id).toBe('divine');
    expect(findExchangeMatch(OVERVIEW, 'Mirror of Kalandra')?.id).toBe('mirror');
    expect(findExchangeMatch(OVERVIEW, 'Exalted Orb')?.id).toBe('exalted');
    expect(findExchangeMatch(OVERVIEW, 'Headhunter')).toBeUndefined();
  });
});

describe('statistics helpers', () => {
  it('computes quantiles and medians', () => {
    const values = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect(median(values)).toBe(5.5);
    expect(quantile(values, 0.2)).toBeCloseTo(2.8);
    expect(quantile(values, 1)).toBe(10);
  });
});

describe('estimateFromListings', () => {
  it('converts listings and trims low/high outliers', () => {
    const raw = [
      listing('troll', 0.001, 'divine'), // 0.001 div (outlier low)
      listing('a', 10, 'divine'),
      listing('b', 11, 'divine'),
      listing('c', 12, 'chaos'), // 0.6 div
      listing('d', 12, 'divine'),
      listing('e', 13, 'divine'),
      listing('f', 14, 'divine'),
      listing('g', 15, 'divine'),
      listing('h', 3500, 'exalted'), // 10 div
      listing('i', 16, 'divine'),
      listing('j', 17, 'divine'),
      listing('k', 18, 'divine'),
      listing('l', 19, 'divine'),
      listing('m', 500, 'divine'), // absurd outlier high
    ];
    const priced = priceListings(raw, OVERVIEW, 'exalted');
    expect(priced[0].displayValue).toBeCloseTo(0.35);
    const base = estimateFromListings(priced, 'exalted', []);
    expect(base).not.toBeNull();
    const est = withDisplayValues(base!, OVERVIEW);
    expect(est.sampleSize).toBe(14);
    expect(est.usedSampleSize).toBe(12); // 1 low + 1 high trimmed
    expect(est.amountPrimary).toBeGreaterThan(10);
    expect(est.amountPrimary).toBeLessThan(20);
    expect(est.amountDisplay).toBeCloseTo(est.amountPrimary * 350);
    expect(est.lowPrimary).toBeLessThan(est.amountPrimary);
    expect(est.highPrimary).toBeGreaterThan(est.amountPrimary);
    expect(['low', 'medium', 'high']).toContain(est.reliability);
    expect(est.confidence).toBeGreaterThan(50);
  });

  it('reports observed modifier impact with enough with/without samples', () => {
    const raw: TradeListing[] = [];
    // 6 listings with "+# to maximum Life" around 20 div, 6 without around 10 div.
    for (let i = 0; i < 6; i++) raw.push(listing(`w${i}`, 19 + i * 0.4, 'divine', ['+90 to maximum Life']));
    for (let i = 0; i < 6; i++) raw.push(listing(`o${i}`, 9 + i * 0.4, 'divine', ['+40% to Fire Resistance']));
    const priced = priceListings(raw, OVERVIEW, 'divine');
    const filters: StatFilter[] = [
      {
        key: 'life',
        statId: 'explicit.stat_life',
        text: '+90 to maximum Life',
        canonical: '# to maximum life',
        kind: 'explicit',
        value: 90,
        enabled: true,
        weight: 60,
      },
    ];
    const est = withDisplayValues(estimateFromListings(priced, 'divine', filters)!, OVERVIEW);
    expect(est.modImpacts).toHaveLength(1);
    expect(est.modImpacts[0].factor).toBeGreaterThan(1.5);
    expect(est.modImpacts[0].withCount).toBe(6);
    expect(est.modImpacts[0].withoutCount).toBe(6);
  });

  it('returns null when there are no usable prices', () => {
    expect(estimateFromListings(priceListings([listing('x', 0, 'divine')], OVERVIEW, 'divine'), 'divine')).toBeNull();
  });
});

describe('estimateFromExchange', () => {
  it('uses the live rate and multiplies by stack size', () => {
    const item = OVERVIEW.items.find((i) => i.id === 'chaos') as ExchangeItem;
    const est = estimateFromExchange(item, OVERVIEW, 'exalted', 40);
    expect(est.method).toBe('exchange');
    expect(est.amountPrimary).toBeCloseTo(2);
    expect(est.amountDisplay).toBeCloseTo(700);
    expect(est.unitPrimary).toBeCloseTo(0.05);
    expect(est.lowDisplay!).toBeLessThan(est.amountDisplay!);
    expect(est.changePercent).toBe(3);
    expect(est.reliability).toBe('low');
  });
});
