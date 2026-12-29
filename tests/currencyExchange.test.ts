import { describe, expect, it } from 'vitest';
import { isExchangeCurrencyItem } from '../src/core/currency';
import { parseItem } from '../src/core/itemParser';
import { buildTradeQuery } from '../src/core/tradeQuery';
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
