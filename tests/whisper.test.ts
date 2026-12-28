import { describe, expect, it } from 'vitest';
import {
  buildWhisper,
  currencyNameToId,
  defaultMacros,
  fillBulkWhisper,
  offerFromWhisper,
  parseWhisperLine,
} from '../src/core/whisper';

describe('parseWhisperLine', () => {
  it('parses a standard PoE 2 incoming trade whisper', () => {
    const line =
      '2026/12/28 10:12:44 123456 [INFO Client 1] @From Kayn_Buyer: Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Conquerors of Wraeclast (stash tab "sales"; position: left 7, top 7)';
    const parsed = parseWhisperLine(line);
    expect(parsed).not.toBeNull();
    expect(parsed?.direction).toBe('in');
    expect(parsed?.partner).toBe('Kayn_Buyer');
    expect(parsed?.item).toBe('Headhunter Heavy Belt');
    expect(parsed?.priceAmount).toBe(280);
    expect(parsed?.priceCurrency).toBe('divine');
    expect(parsed?.league).toBe('Conquerors of Wraeclast');
  });

  it('parses a bulk exchange whisper', () => {
    const line =
      "@From TradeEnjoyer: Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Conquerors of Wraeclast";
    const parsed = parseWhisperLine(line);
    expect(parsed?.item).toBe('190 Chaos Orb');
    expect(parsed?.priceAmount).toBe(10);
    expect(parsed?.priceCurrency).toBe('divine');
    expect(parsed?.league).toBe('Conquerors of Wraeclast');
  });

  it('parses outgoing whispers and ignores normal chat', () => {
    const out = parseWhisperLine(
      '@To Seller: Hi, I would like to buy your Doom Loop Sapphire Ring listed for 12 divine in Conquerors of Wraeclast',
    );
    expect(out?.direction).toBe('out');
    expect(out?.partner).toBe('Seller');
    expect(out?.item).toBe('Doom Loop Sapphire Ring');
    expect(parseWhisperLine('2026/12/28 10:00:00 [INFO Client 1] #<Trade> WTB Headhunter')).toBeNull();
    expect(parseWhisperLine('@From Friend: hello there')).toMatchObject({
      direction: 'in',
      partner: 'Friend',
      message: 'hello there',
    });
  });

  it('builds offers for the tracker', () => {
    const parsed = parseWhisperLine(
      '@From Buyer: Hi, I would like to buy your Divine Orb listed for 1,250 chaos in Standard',
    )!;
    const offer = offerFromWhisper(parsed, 'poe1', 'Coven');
    expect(offer).toMatchObject({
      game: 'poe1',
      league: 'Standard',
      direction: 'in',
      buyer: 'Buyer',
      item: 'Divine Orb',
      priceAmount: 1250,
      priceCurrency: 'chaos',
      status: 'new',
    });
  });
});

describe('whisper helpers', () => {
  it('normalizes currency names', () => {
    expect(currencyNameToId('Divine Orb')).toBe('divine');
    expect(currencyNameToId('Exalted Orb')).toBe('exalted');
    expect(currencyNameToId('Orb of Alchemy')).toBe('alch');
    expect(currencyNameToId('Mirror of Kalandra')).toBe('mirror');
    expect(currencyNameToId('Sacred Orb')).toBe('sacred');
  });

  it('builds a trade whisper', () => {
    expect(buildWhisper('Seller#1234', 'Headhunter Heavy Belt', { amount: 280, currency: 'divine' }, 'Standard')).toBe(
      '@Seller#1234 Hi, I would like to buy your Headhunter Heavy Belt listed for 280 divine in Standard.',
    );
  });

  it('fills bulk exchange whisper templates', () => {
    const whisper = fillBulkWhisper(
      "@Buyer Hi, I'd like to buy your {0} for my {1} in Standard",
      190,
      '{0} Chaos Orb',
      10,
      '{0} Divine Orb',
    );
    expect(whisper).toBe("@Buyer Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in Standard");
  });

  it('ships sensible default macros', () => {
    const macros = defaultMacros();
    expect(macros.find((m) => m.text === '/hideout')?.hotkey).toBe('F5');
    expect(macros.find((m) => m.text === '@last ty')).toBeDefined();
    expect(macros.every((m) => m.send)).toBe(true);
  });
});
