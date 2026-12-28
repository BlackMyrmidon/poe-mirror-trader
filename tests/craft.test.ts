import { describe, expect, it } from 'vitest';
import { CRAFT_OF_EXILE_POE2_URL, craftOfExileUrl, looksLikeAdvancedItemText } from '../src/lib/craft';

describe('Craft of Exile copy helpers', () => {
  it('points PoE 2 at the beta Craft of Exile site and PoE 1 at the stable site', () => {
    expect(craftOfExileUrl('poe2')).toBe('https://beta.craftofexile.com/?game=poe2');
    expect(craftOfExileUrl('poe2')).toBe(CRAFT_OF_EXILE_POE2_URL);
    expect(craftOfExileUrl('poe1')).toBe('https://www.craftofexile.com/?game=poe1');
  });

  it('detects advanced Ctrl+Alt+C item text via modifier metadata or roll ranges', () => {
    expect(looksLikeAdvancedItemText('{ Prefix Modifier "Virile" (Tier: 5) — Life }\n+98(90-99) to maximum Life')).toBe(
      true,
    );
    expect(looksLikeAdvancedItemText('Rarity: Rare\nDoom Loop\nSapphire Ring\n--------\n+98 to maximum Life')).toBe(
      false,
    );
    expect(looksLikeAdvancedItemText('+22(20-30)% to Cold Resistance')).toBe(true);
    expect(looksLikeAdvancedItemText('')).toBe(false);
  });
});
