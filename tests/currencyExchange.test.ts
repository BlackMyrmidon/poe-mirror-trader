import { describe, expect, it } from 'vitest';
import {
  bestWholeCurrencyTradeFor,
  currencyLookupLabel,
  currencyTradeAnchor,
  isExchangeCurrencyItem,
  wholeCurrencyTrade,
  wholeCurrencyTradeFor,
  wholeCurrencyTradeText,
} from '../src/core/currency';
import { parseItem } from '../src/core/itemParser';
import { buildTradeQuery } from '../src/core/tradeQuery';
import type { ExchangeOverview } from '../src/core/types';
import { exchangeCategoryCandidates } from '../src/lib/currencyExchange';

const OVERVIEW: ExchangeOverview = {
  game: 'poe2',
  league: 'Test League',
  primary: 'divine',
  secondary: 'chaos',
  rates: { chaos: 20, exalted: 350 },
  items: [
    {
      id: 'divine',
      name: 'Divine Orb',
      primaryValue: 1,
      volumePrimaryValue: 100,
      sparkline: [],
      changePercent: 0,
    },
    {
      id: 'chaos',
      name: 'Chaos Orb',
      primaryValue: 0.05,
      volumePrimaryValue: 100,
      sparkline: [],
      changePercent: 0,
    },
    {
      id: 'essence',
      name: 'Perfect Essence of Battle',
      primaryValue: 0.1073,
      volumePrimaryValue: 100,
      sparkline: [],
      changePercent: 0,
    },
    {
      id: 'big-ticket',
      name: 'Big Ticket',
      primaryValue: 2.5,
      volumePrimaryValue: 100,
      sparkline: [],
      changePercent: 0,
    },
  ],
  fetchedAt: Date.now(),
};

describe('whole-number currency trades', () => {
  it('turns fractional divine prices into whole-number item amounts', () => {
    expect(wholeCurrencyTrade(0.25, 'divine')).toEqual({
      payAmount: 1,
      payCurrency: 'divine',
      getAmount: 4,
      approximate: false,
    });
    expect(wholeCurrencyTrade(0.1073, 'divine')).toEqual({
      payAmount: 1,
      payCurrency: 'divine',
      getAmount: 9,
      approximate: true,
    });
    expect(wholeCurrencyTrade(0.05, 'divine')).toEqual({
      payAmount: 1,
      payCurrency: 'divine',
      getAmount: 20,
      approximate: false,
    });
    expect(wholeCurrencyTrade(0.4, 'chaos')).toEqual({
      payAmount: 1,
      payCurrency: 'chaos',
      getAmount: 3,
      approximate: true,
    });
    expect(wholeCurrencyTrade(0, 'divine')).toBeNull();
  });

  it('shows the cost of one whole unit for expensive currencies', () => {
    // 1 div is worth ~17.92 chaos: show 1 div ≈ 18 chaos rather than 215 chaos ≈ 12 div.
    expect(wholeCurrencyTrade(17.9167, 'chaos')).toEqual({
      payAmount: 18,
      payCurrency: 'chaos',
      getAmount: 1,
      approximate: true,
    });
    expect(wholeCurrencyTrade(2.146, 'chaos')).toEqual({
      payAmount: 2,
      payCurrency: 'chaos',
      getAmount: 1,
      approximate: true,
    });
    expect(wholeCurrencyTrade(2500, 'divine')).toEqual({
      payAmount: 2500,
      payCurrency: 'divine',
      getAmount: 1,
      approximate: false,
    });
  });

  it('uses small whole-number ratios when rounding one unit is far off', () => {
    expect(wholeCurrencyTrade(2.5, 'divine')).toEqual({
      payAmount: 5,
      payCurrency: 'divine',
      getAmount: 2,
      approximate: false,
    });
  });

  it('converts primary values into an anchor currency and switches anchors for the primary itself', () => {
    expect(currencyTradeAnchor('essence', OVERVIEW)).toBe('divine');
    expect(currencyTradeAnchor('divine', OVERVIEW)).toBe('chaos');
    expect(wholeCurrencyTradeFor(0.05, 'chaos', OVERVIEW)).toEqual({
      payAmount: 1,
      payCurrency: 'chaos',
      getAmount: 1,
      approximate: false,
    });
    expect(wholeCurrencyTradeText(wholeCurrencyTrade(0.25, 'divine')!, 'Perfect Essence of Battle')).toBe(
      '4 Perfect Essence of Battle = 1 div',
    );
    expect(wholeCurrencyTradeText(wholeCurrencyTrade(0.1073, 'divine')!, 'Perfect Essence of Battle')).toBe(
      '9 Perfect Essence of Battle ≈ 1 div',
    );
    expect(wholeCurrencyTradeText(wholeCurrencyTrade(17.9167, 'chaos')!, 'div')).toBe('1 div ≈ 18 chaos');
    expect(currencyLookupLabel('divine', 'Divine Orb')).toBe('div');
    expect(currencyLookupLabel('perfect-essence-of-battle', 'Perfect Essence of Battle')).toBe(
      'Perfect Essence of Battle',
    );
  });

  it('steps down the anchor when one primary unit buys unwieldy item counts', () => {
    // 1 div = 1500 Orbs of Augmentation -> 1 chaos = 75 (under the 100-item soft limit).
    expect(bestWholeCurrencyTradeFor(1 / 1500, 'aug', OVERVIEW)).toEqual({
      payAmount: 1,
      payCurrency: 'chaos',
      getAmount: 75,
      approximate: false,
    });
    // 1 div = 5000 -> switch to chaos (1 chaos = 250) and keep chaos since
    // cheaper items are still transacted in chaos orbs.
    expect(bestWholeCurrencyTradeFor(1 / 5000, 'aug', OVERVIEW)).toEqual({
      payAmount: 1,
      payCurrency: 'chaos',
      getAmount: 250,
      approximate: false,
    });
    expect(bestWholeCurrencyTradeFor(0.1073, 'essence', OVERVIEW)).toEqual({
      payAmount: 1,
      payCurrency: 'divine',
      getAmount: 9,
      approximate: true,
    });
    // Looking up the primary currency itself uses the secondary anchor.
    const liveRates = { ...OVERVIEW, rates: { ...OVERVIEW.rates, chaos: 17.9167 } };
    expect(bestWholeCurrencyTradeFor(1, 'divine', liveRates)).toEqual({
      payAmount: 18,
      payCurrency: 'chaos',
      getAmount: 1,
      approximate: true,
    });
    expect(bestWholeCurrencyTradeFor(1 / 17.9167, 'chaos', liveRates)).toEqual({
      payAmount: 1,
      payCurrency: 'divine',
      getAmount: 18,
      approximate: true,
    });
    expect(bestWholeCurrencyTradeFor(1, 'divine', OVERVIEW)).toEqual({
      payAmount: 20,
      payCurrency: 'chaos',
      getAmount: 1,
      approximate: false,
    });
  });
});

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

  it('prices Wombgifts through trade listings instead of the Currency Exchange', () => {
    const wombgift = parseItem(`Item Class: Wombgifts
Rarity: Currency
Lavish Wombgift
--------
Item Level: 78
Requires 327 Hiveblood
--------
Can grow into a Currency item on the Genesis Tree
--------
Place this item into the currency womb on the Genesis Tree. Right click to retrieve from the Genesis Tree.`);
    expect(isExchangeCurrencyItem(wombgift)).toBe(false);
    const essence = parseItem(`Item Class: Stackable Currency
Rarity: Currency
Perfect Essence of Battle
--------
Stack Size: 1/10`);
    expect(isExchangeCurrencyItem(essence)).toBe(true);
    const query = buildTradeQuery(wombgift, [], { profile: 'quick', listingType: 'available' });
    expect(query.query.type).toBe('Lavish Wombgift');
    const typeFilters = (query.query.filters as any).type_filters.filters;
    expect(typeFilters.category.option).toBe('wombgift');
    expect(typeFilters.category.option).not.toBe('currency');
  });
});
