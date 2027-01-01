import { describe, expect, it } from 'vitest';
import { parseRateLimit } from '../server/http';
import { isAllowedImageUrl, localImageProxyUrl } from '../server/images';
import { normalizeNinjaImageUrl } from '../server/ninja';
import {
  interpretTravelResponse,
  normalizeBulkResponse,
  normalizeFetchEntry,
  travelToHideout,
  verifyTradeLogin,
} from '../server/trade';

describe('normalizeNinjaImageUrl', () => {
  it('resolves relative poe.ninja icon paths against the PoE CDN', () => {
    expect(normalizeNinjaImageUrl('/gen/image/chaos.png')).toBe('https://web.poecdn.com/gen/image/chaos.png');
    expect(normalizeNinjaImageUrl('gen/image/chaos.png')).toBe('https://web.poecdn.com/gen/image/chaos.png');
    expect(normalizeNinjaImageUrl('https://assets.poe.ninja/poe2/items/chaos.webp')).toBe(
      'https://assets.poe.ninja/poe2/items/chaos.webp',
    );
    expect(normalizeNinjaImageUrl('//web.poecdn.com/gen/image/chaos.png')).toBe(
      'https://web.poecdn.com/gen/image/chaos.png',
    );
    expect(normalizeNinjaImageUrl('')).toBeUndefined();
    expect(normalizeNinjaImageUrl(null)).toBeUndefined();
  });
});

describe('localImageProxyUrl', () => {
  it('routes allowed PoE CDN icons through the local image proxy', () => {
    expect(localImageProxyUrl('https://assets.poe.ninja/poe2/items/chaos.webp')).toBe(
      '/api/image?url=https%3A%2F%2Fassets.poe.ninja%2Fpoe2%2Fitems%2Fchaos.webp',
    );
    expect(localImageProxyUrl('https://web.poecdn.com/gen/image/chaos.png')).toBe(
      '/api/image?url=https%3A%2F%2Fweb.poecdn.com%2Fgen%2Fimage%2Fchaos.png',
    );
  });

  it('rejects non-HTTPS URLs and unrelated hosts', () => {
    expect(isAllowedImageUrl('http://assets.poe.ninja/poe2/items/chaos.webp')).toBe(false);
    expect(isAllowedImageUrl('https://evilpoe.ninja/poe2/items/chaos.webp')).toBe(false);
    expect(isAllowedImageUrl('https://example.com/chaos.png')).toBe(false);
    expect(isAllowedImageUrl('not a url')).toBe(false);
    expect(localImageProxyUrl('https://example.com/chaos.png')).toBeUndefined();
  });
});

describe('normalizeBulkResponse', () => {
  const fixture = {
    id: 'query',
    result: {
      aaaa: {
        id: 'aaaa',
        item: null,
        listing: {
          indexed: '2026-12-28T05:26:42-05:00',
          account: {
            name: 'andreyome#7345',
            online: { league: 'Conquerors of Wraeclast', status: 'afk' },
            lastCharacterName: 'RIotHamsterDarkSide',
            language: 'en_US',
            realm: 'poe2',
          },
          offers: [
            {
              exchange: { currency: 'divine', amount: 10, whisper: '{0} Divine Orb' },
              item: { currency: 'chaos', amount: 190, stock: 998, id: 'aaaa', whisper: '{0} Chaos Orb' },
            },
          ],
          whisper: "@RIotHamsterDarkSide Hi, I'd like to buy your {0} for my {1} in Conquerors of Wraeclast",
        },
      },
      bbbb: {
        id: 'bbbb',
        item: null,
        listing: {
          indexed: '2026-12-28T05:30:00-05:00',
          account: { name: 'Second#1', online: { league: 'L' }, lastCharacterName: 'Second' },
          offers: [
            {
              exchange: { currency: 'divine', amount: 10, whisper: '{0} Divine Orb' },
              item: { currency: 'chaos', amount: 215, stock: 40, whisper: '{0} Chaos Orb' },
            },
          ],
          whisper: "@Second Hi, I'd like to buy your {0} for my {1} in L",
        },
      },
    },
  };

  it('flattens offers, fills whisper templates and sorts by best rate', () => {
    const offers = normalizeBulkResponse(fixture);
    expect(offers).toHaveLength(2);
    expect(offers[0].id).toBe('bbbb');
    expect(offers[0].rate).toBeCloseTo(21.5);
    const second = offers[1];
    expect(second.pay).toEqual({ amount: 10, currency: 'divine' });
    expect(second.get).toEqual({ amount: 190, currency: 'chaos' });
    expect(second.stock).toBe(998);
    expect(second.account.status).toBe('afk');
    expect(second.account.ign).toBe('RIotHamsterDarkSide');
    expect(second.whisper).toBe(
      "@RIotHamsterDarkSide Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Conquerors of Wraeclast",
    );
    expect(second.template).toContain('{0}');
    expect(second.getWhisper).toBe('{0} Chaos Orb');
    expect(second.payWhisper).toBe('{0} Divine Orb');
  });

  it('ignores malformed offers and empty responses', () => {
    expect(normalizeBulkResponse(null)).toEqual([]);
    expect(normalizeBulkResponse({ result: {} })).toEqual([]);
    expect(
      normalizeBulkResponse({
        result: {
          x: {
            listing: {
              account: { name: 'x' },
              offers: [{ exchange: { currency: 'divine', amount: 0 }, item: { currency: 'chaos', amount: 5 } }],
            },
          },
        },
      }),
    ).toEqual([]);
  });
});

describe('normalizeFetchEntry', () => {
  const raw = {
    id: 'listing-1',
    listing: {
      indexed: '2026-12-28T10:19:53Z',
      stash: { name: 'sales', x: 6, y: 6 },
      price: { type: '~price', amount: 280, currency: 'divine' },
      account: {
        name: 'Azeer#1273',
        online: { league: 'Conquerors of Wraeclast' },
        lastCharacterName: 'Azeer',
      },
      whisper: '@Azeer Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine',
    },
    item: {
      realm: 'poe2',
      w: 2,
      h: 1,
      icon: 'https://web.poecdn.com/icon.png',
      name: 'Headhunter',
      typeLine: 'Heavy Belt',
      baseType: 'Heavy Belt',
      rarity: 'Unique',
      ilvl: 79,
      identified: true,
      corrupted: true,
      properties: [{ name: 'Belt', values: [] }],
      requirements: [{ name: 'Level', values: [['50', 0]] }],
      implicitMods: [
        { description: 'Has 2 [Charm] Slots', hash: 'x', mods: [] },
        { description: '22% increased [StunThreshold|Stun Threshold]', hash: 'y', mods: [] },
      ],
      explicitMods: [
        { description: '+59 to maximum Life', hash: 'z', mods: [] },
        { description: '+10 to [Strength|Strength]', hash: 'w', mods: [] },
      ],
      note: '~price 280 divine',
    },
  };

  it('normalizes a PoE 2 fetch result', () => {
    const listing = normalizeFetchEntry(raw)!;
    expect(listing.price).toEqual({ amount: 280, currency: 'divine' });
    expect(listing.account.status).toBe('online');
    expect(listing.account.ign).toBe('Azeer');
    expect(listing.instant).toBeUndefined();
    expect(listing.fee).toBeUndefined();
    expect(listing.hideoutReady).toBeUndefined();
    expect(listing.stash).toEqual({ name: 'sales', x: 6, y: 6 });
    expect(listing.item.name).toBe('Headhunter');
    expect(listing.item.typeLine).toBe('Heavy Belt');
    expect(listing.item.rarity).toBe('Unique');
    expect(listing.item.corrupted).toBe(true);
    expect(listing.item.ilvl).toBe(79);
    // Markup is stripped, empty-valued properties are dropped.
    expect(listing.item.implicitMods).toEqual(['Has 2 Charm Slots', '22% increased Stun Threshold']);
    expect(listing.item.explicitMods).toEqual(['+59 to maximum Life', '+10 to Strength']);
    expect(listing.item.properties).toEqual([]);
    expect(listing.item.requirements).toEqual([{ label: 'Level', value: '50' }]);
  });

  it('handles offline accounts, missing prices and invalid entries', () => {
    const offline = normalizeFetchEntry({
      id: 'x',
      listing: { account: { name: 'Off#1', online: null } },
      item: { typeLine: 'Sapphire Ring', rarity: 'Rare' },
    })!;
    expect(offline.account.status).toBe('offline');
    expect(offline.price).toBeUndefined();
    expect(offline.item.explicitMods).toEqual([]);
    expect(normalizeFetchEntry(null)).toBeNull();
    expect(normalizeFetchEntry({ id: 'no-item' })).toBeNull();
  });

  it('marks Instant Buyout listings and keeps the gold fee', () => {
    const listing = normalizeFetchEntry({
      id: 'instant-1',
      listing: {
        method: 'psapi',
        indexed: '2026-12-28T10:19:53Z',
        stash: { name: '5', x: 8, y: 11 },
        price: { type: '~b/o', amount: 1, currency: 'regal' },
        fee: 814,
        account: { name: 'Genesis113#4072', online: null },
      },
      item: { typeLine: 'Sapphire Ring', baseType: 'Sapphire Ring', rarity: 'Normal' },
    })!;
    expect(listing.instant).toBe(true);
    expect(listing.fee).toBe(814);
    expect(listing.whisper).toBeUndefined();
    expect(listing.account.name).toBe('Genesis113#4072');

    // hideout_token also identifies an Instant Buyout listing when no fee is sent.
    const tokenOnly = normalizeFetchEntry({
      id: 'instant-2',
      listing: {
        indexed: '2026-12-28T10:19:53Z',
        price: { type: '~b/o', amount: 2, currency: 'divine' },
        hideout_token: 'abc123',
        account: { name: 'Seller#1', online: null },
      },
      item: { typeLine: 'Sapphire Ring', rarity: 'Rare' },
    })!;
    expect(tokenOnly.instant).toBe(true);
    expect(tokenOnly.fee).toBeUndefined();
    expect(tokenOnly.hideoutReady).toBe(true);
    // The token itself is never included in the normalized listing sent to the renderer.
    expect(JSON.stringify(tokenOnly)).not.toContain('abc123');
  });
});

describe('Travel to Hideout session handling', () => {
  it('returns not-signed-in without a cookie and rejects unsafe cookies before any request', async () => {
    const result = await travelToHideout('poe2', 'listing-1');
    expect(result.status).toBe('not-signed-in');
    const bad = await verifyTradeLogin('abc; injected=1');
    expect(bad.loggedIn).toBe(false);
    expect(bad.error).toMatch(/invalid/i);
  });

  it('interprets success, in-demand continue confirmation and API errors', () => {
    expect(interpretTravelResponse('poe2', 'l1', 200, '{"success":true}')).toMatchObject({ status: 'success' });
    expect(interpretTravelResponse('poe2', 'l1', 200, '{"continue":"confirm-token"}')).toMatchObject({
      status: 'in-demand',
    });
    // A second in-demand answer keeps the flow retryable.
    expect(interpretTravelResponse('poe2', 'l1', 200, '{"continue":"confirm-token"}').status).toBe('in-demand');
    expect(interpretTravelResponse('poe2', 'l1', 200, '{"success":true}').status).toBe('success');
    expect(
      interpretTravelResponse(
        'poe2',
        'l1',
        400,
        '{"error":{"code":2,"message":"Invalid query; You must be online to use this feature"}}',
      ),
    ).toMatchObject({ status: 'failed', message: 'You must be online to use this feature' });
    expect(
      interpretTravelResponse('poe2', 'l1', 400, '{"error":{"code":8,"message":"Invalid query; Not logged in"}}'),
    ).toMatchObject({ status: 'failed', message: expect.stringMatching(/session expired/i) });
    expect(interpretTravelResponse('poe2', 'l1', 429, '{}')).toMatchObject({
      status: 'failed',
      message: expect.stringMatching(/rate limit/i),
    });
    expect(interpretTravelResponse('poe2', 'l1', 200, 'not json')).toMatchObject({ status: 'failed' });
  });
});

describe('parseRateLimit', () => {
  it('parses GGG rate-limit headers into UI-friendly rules', () => {
    const info = parseRateLimit({
      'x-rate-limit-policy': 'trade-search-request-limit',
      'x-rate-limit-ip': '5:10:60,15:60:300',
      'x-rate-limit-ip-state': '2:10:0,4:60:0',
    });
    expect(info).toBeDefined();
    expect(info!.rules).toHaveLength(2);
    expect(info!.rules[0]).toMatchObject({ max: 5, windowSeconds: 10, used: 2, retrySeconds: 0 });
    expect(info!.rules[1]).toMatchObject({ max: 15, windowSeconds: 60, used: 4, retrySeconds: 0 });
  });

  it('returns undefined without rate-limit headers', () => {
    expect(parseRateLimit({})).toBeUndefined();
  });
});
