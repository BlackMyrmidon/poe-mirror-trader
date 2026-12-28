import { describe, expect, it } from 'vitest';
import { calculateCraftCost } from '../src/core/craftCost';
import type { ExchangeOverview } from '../src/core/types';

const overview: ExchangeOverview = {
  game: 'poe2',
  league: 'Test League',
  primary: 'divine',
  secondary: 'chaos',
  rates: { chaos: 20, exalted: 350 },
  items: [
    { id: 'divine', name: 'Divine Orb', primaryValue: 1, volumePrimaryValue: 0, sparkline: [], changePercent: 0 },
    { id: 'chaos', name: 'Chaos Orb', primaryValue: 0.05, volumePrimaryValue: 0, sparkline: [], changePercent: 0 },
    {
      id: 'exalted',
      name: 'Exalted Orb',
      primaryValue: 1 / 350,
      volumePrimaryValue: 0,
      sparkline: [],
      changePercent: 0,
    },
  ],
  fetchedAt: Date.now(),
};

describe('calculateCraftCost', () => {
  it('sums material costs, attempts and expected profit in primary currency', () => {
    const result = calculateCraftCost(overview, {
      materials: [{ id: 'chaos', qty: 100 }],
      attempts: 2,
      saleAmount: 12,
      saleCurrency: 'divine',
    });
    expect(result.costPerAttemptPrimary).toBeCloseTo(5, 6);
    expect(result.totalCostPrimary).toBeCloseTo(10, 6);
    expect(result.salePrimary).toBeCloseTo(12, 6);
    expect(result.profitPrimary).toBeCloseTo(2, 6);
    expect(result.marginPercent).toBeCloseTo((2 / 12) * 100, 6);
  });

  it('handles mixed currencies and losses', () => {
    const result = calculateCraftCost(overview, {
      materials: [
        { id: 'divine', qty: 1 },
        { id: 'chaos', qty: 20 },
      ],
      attempts: 3,
      saleAmount: 5,
      saleCurrency: 'divine',
    });
    expect(result.costPerAttemptPrimary).toBeCloseTo(2, 6);
    expect(result.totalCostPrimary).toBeCloseTo(6, 6);
    expect(result.profitPrimary).toBeCloseTo(-1, 6);
    expect(result.marginPercent).toBeCloseTo(-20, 6);
  });

  it('ignores unknown materials and leaves profit empty without a sale value', () => {
    const result = calculateCraftCost(overview, {
      materials: [
        { id: 'unknown-orb', qty: 10 },
        { id: 'chaos', qty: 20 },
      ],
      attempts: 1,
    });
    expect(result.costPerAttemptPrimary).toBeCloseTo(1, 6);
    expect(result.totalCostPrimary).toBeCloseTo(1, 6);
    expect(result.salePrimary).toBeNull();
    expect(result.profitPrimary).toBeNull();
    expect(result.marginPercent).toBeNull();
    expect(calculateCraftCost(null, { materials: [{ id: 'chaos', qty: 20 }], attempts: 2 }).totalCostPrimary).toBe(0);
  });
});
