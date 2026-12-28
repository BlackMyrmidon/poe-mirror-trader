import { describe, expect, it } from 'vitest';
import { adaptiveCurrencyLadder, adaptivePrice, priceInCurrency } from '../src/core/format';
import type { ExchangeItem, ExchangeOverview, GameId } from '../src/core/types';

function item(id: string, name: string, primaryValue: number): ExchangeItem {
  return {
    id,
    name,
    primaryValue,
    volumePrimaryValue: 0,
    sparkline: [],
    changePercent: 0,
  };
}

function overviewFor(game: GameId): ExchangeOverview {
  if (game === 'poe2') {
    return {
      game: 'poe2',
      league: 'Test',
      primary: 'divine',
      secondary: 'chaos',
      // 1 div = 20 chaos = 350 exalted; 1 div = 400 regal (from item primaryValue).
      rates: { chaos: 20, exalted: 350 },
      items: [
        item('divine', 'Divine Orb', 1),
        item('chaos', 'Chaos Orb', 0.05),
        item('exalted', 'Exalted Orb', 1 / 350),
        item('regal', 'Regal Orb', 1 / 400),
        item('mirror', 'Mirror of Kalandra', 2700),
      ],
      fetchedAt: 0,
    };
  }
  return {
    game: 'poe1',
    league: 'Test',
    primary: 'chaos',
    secondary: 'divine',
    // 1 div = 200 chaos; 1 ex = 0.98 chaos; 1 alch = 0.18 chaos.
    rates: { divine: 1 / 200 },
    items: [
      item('divine', 'Divine Orb', 200),
      item('chaos', 'Chaos Orb', 1),
      item('exalted', 'Exalted Orb', 0.98),
      item('alch', 'Orb of Alchemy', 0.18),
      item('mirror', 'Mirror of Kalandra', 250_000),
    ],
    fetchedAt: 0,
  };
}

const poe2 = overviewFor('poe2');
const poe1 = overviewFor('poe1');

describe('adaptive price display', () => {
  it('uses the selected display currency when the amount is at least 1', () => {
    expect(adaptivePrice(2.5, 'divine', poe2)).toMatchObject({ amount: 2.5, currency: 'divine', text: '2.5 div' });
    expect(adaptivePrice(1, 'divine', poe2)?.text).toBe('1 div');
  });

  it('steps PoE 2 prices down: divine -> chaos -> exalted -> regal', () => {
    // 0.054 div = 1.08 chaos (>= 1 chaos)
    expect(adaptivePrice(0.054, 'divine', poe2)).toMatchObject({ currency: 'chaos', text: '1.08 chaos' });
    // 0.014 div = 0.28 chaos (< 1) = 4.9 exalted (>= 1)
    expect(adaptivePrice(0.014, 'divine', poe2)).toMatchObject({ currency: 'exalted', text: '4.9 exalted' });
    // 0.009 div = 0.18 chaos = 3.15 exalted (>= 1)
    expect(adaptivePrice(0.009, 'divine', poe2)).toMatchObject({ currency: 'exalted', text: '3.15 exalted' });
    // 0.0028 div = 0.98 exalted (< 1) = 1.12 regal (>= 1)
    expect(adaptivePrice(0.0028, 'divine', poe2)).toMatchObject({ currency: 'regal', text: '1.12 regal' });
    // Below 1 regal: stays in regal as a fraction.
    expect(adaptivePrice(0.0005, 'divine', poe2)).toMatchObject({ currency: 'regal', text: '0.2 regal' });
  });

  it('steps down from the selected display currency, not from divine unconditionally', () => {
    // Starting at chaos: 0.01 div = 0.2 chaos -> 3.5 exalted.
    expect(adaptivePrice(0.01, 'chaos', poe2)).toMatchObject({ currency: 'exalted', text: '3.5 exalted' });
    // Starting at chaos: 2.5 div stays in chaos (50 chaos).
    expect(adaptivePrice(2.5, 'chaos', poe2)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
    // Starting at mirror: 2.5 div steps down to divine, not chaos.
    expect(adaptivePrice(2.5, 'mirror', poe2)).toMatchObject({ currency: 'divine', text: '2.5 div' });
  });

  it('works for PoE 1 (chaos -> exalted -> alchemy) and keeps high values in the selected unit', () => {
    expect(adaptivePrice(50, 'chaos', poe1)?.text).toBe('50 chaos');
    // 0.5 chaos = 0.51 exalted (< 1) = 2.78 alch (>= 1)
    expect(adaptivePrice(0.5, 'chaos', poe1)).toMatchObject({ currency: 'alch', text: '2.78 alch' });
    // 50 chaos with divine selected: below 1 divine, shows chaos.
    expect(adaptivePrice(50, 'divine', poe1)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
    // 300 chaos with divine selected: above 1 divine, stays divine.
    expect(adaptivePrice(300, 'divine', poe1)).toMatchObject({ currency: 'divine', text: '1.5 div' });
  });

  it('exposes the ladder and supports fixed-currency formatting for ranges', () => {
    expect(adaptiveCurrencyLadder('poe2', 'divine')).toEqual(['divine', 'chaos', 'exalted', 'regal']);
    expect(adaptiveCurrencyLadder('poe2', 'exalted')).toEqual(['exalted', 'regal']);
    expect(adaptiveCurrencyLadder('poe1', 'chaos')).toEqual(['chaos', 'exalted', 'alch']);
    expect(priceInCurrency(0.014, 'exalted', poe2)).toMatchObject({ amount: 4.9, text: '4.9 exalted' });
    expect(priceInCurrency(0.014, 'exalted', null)).toBeNull();
    expect(adaptivePrice(1, 'divine', null)).toBeNull();
    expect(adaptivePrice(null, 'divine', poe2)).toBeNull();
  });
});
