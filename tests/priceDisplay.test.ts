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
      // 1 div = 20 chaos = 350 exalted; 1 div = 400 regal = 1600 transmute (4 per regal).
      rates: { chaos: 20, exalted: 350 },
      items: [
        item('divine', 'Divine Orb', 1),
        item('chaos', 'Chaos Orb', 0.05),
        item('exalted', 'Exalted Orb', 1 / 350),
        item('regal', 'Regal Orb', 1 / 400),
        item('transmute', 'Orb of Transmutation', 1 / 1600),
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
  it('keeps whole display-currency amounts and steps fractional divine down to whole chaos', () => {
    expect(adaptivePrice(1, 'divine', poe2)?.text).toBe('1 div');
    // 2.5 div is fractional: 50 chaos is a whole-number price.
    expect(adaptivePrice(2.5, 'divine', poe2)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
    // 2.33 div = 46.6 chaos -> 47 chaos is within 1%.
    expect(adaptivePrice(2.33, 'divine', poe2)).toMatchObject({ currency: 'chaos', text: '47 chaos' });
  });

  it('steps PoE 2 prices down to the currency closest to a whole number: divine -> chaos -> exalted -> regal -> transmute', () => {
    // 0.054 div = 1.08 chaos (8% off 1) = 18.9 exalted -> 19 exalted (0.5% off).
    expect(adaptivePrice(0.054, 'divine', poe2)).toMatchObject({ currency: 'exalted', text: '19 exalted' });
    // 0.014 div = 0.28 chaos = 4.9 exalted -> 5 exalted.
    expect(adaptivePrice(0.014, 'divine', poe2)).toMatchObject({ currency: 'exalted', text: '5 exalted' });
    // 0.009 div = 0.18 chaos = 3.15 exalted -> 3 exalted (within 5%).
    expect(adaptivePrice(0.009, 'divine', poe2)).toMatchObject({ currency: 'exalted', text: '3 exalted' });
    // 0.0028 div = 0.98 exalted = 1.12 regal -> 1 regal.
    expect(adaptivePrice(0.0028, 'divine', poe2)).toMatchObject({ currency: 'regal', text: '1 regal' });
    // 0.00065 div = 0.26 regal = 1.04 transmute -> 1 transmute (within 5%).
    expect(adaptivePrice(0.00065, 'divine', poe2)).toMatchObject({ currency: 'transmute', text: '1 transmute' });
    // Below 1 transmute: lowest rung shown as a fraction.
    expect(adaptivePrice(0.0002, 'divine', poe2)).toMatchObject({
      currency: 'transmute',
      text: '0.32 transmute',
    });
  });

  it('steps down from the selected display currency, not from divine unconditionally', () => {
    // Starting at chaos: 0.01 div = 0.2 chaos -> 3.5 exalted / 4 regal -> 4 regal whole.
    expect(adaptivePrice(0.01, 'chaos', poe2)).toMatchObject({ currency: 'regal', text: '4 regal' });
    // Starting at chaos: 2.5 div = 50 chaos stays whole in chaos.
    expect(adaptivePrice(2.5, 'chaos', poe2)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
    // Starting at mirror: 2.5 div steps down to 50 whole chaos.
    expect(adaptivePrice(2.5, 'mirror', poe2)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
  });

  it('works for PoE 1 (chaos -> exalted -> alchemy) and chooses the closest whole-number currency', () => {
    expect(adaptivePrice(50, 'chaos', poe1)?.text).toBe('50 chaos');
    // 0.5 chaos = 0.51 exalted = 2.78 alch -> 3 alch is the closest whole-number candidate.
    expect(adaptivePrice(0.5, 'chaos', poe1)).toMatchObject({ currency: 'alch', text: '3 alch' });
    // 50 chaos with divine selected: below 1 divine, shows 50 whole chaos.
    expect(adaptivePrice(50, 'divine', poe1)).toMatchObject({ currency: 'chaos', text: '50 chaos' });
    // 300 chaos with divine selected: 1.5 div is fractional; 300 chaos is whole.
    expect(adaptivePrice(300, 'divine', poe1)).toMatchObject({ currency: 'chaos', text: '300 chaos' });
  });

  it('exposes the ladder and supports fixed-currency formatting for ranges', () => {
    expect(adaptiveCurrencyLadder('poe2', 'divine')).toEqual(['divine', 'chaos', 'exalted', 'regal', 'transmute']);
    expect(adaptiveCurrencyLadder('poe2', 'exalted')).toEqual(['exalted', 'regal', 'transmute']);
    expect(adaptiveCurrencyLadder('poe1', 'chaos')).toEqual(['chaos', 'exalted', 'alch']);
    expect(priceInCurrency(0.014, 'exalted', poe2)).toMatchObject({ amount: 4.9, text: '4.9 exalted' });
    expect(priceInCurrency(0.014, 'exalted', null)).toBeNull();
    expect(adaptivePrice(1, 'divine', null)).toBeNull();
    expect(adaptivePrice(null, 'divine', poe2)).toBeNull();
  });
});
