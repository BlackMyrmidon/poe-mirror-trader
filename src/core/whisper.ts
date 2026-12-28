import { CURRENCY_ALIASES, slugify } from './constants';
import type { GameId, TradeOffer } from './types';

export interface ParsedWhisper {
  direction: 'in' | 'out';
  partner: string;
  message: string;
  item?: string;
  priceAmount?: number;
  priceCurrency?: string;
  league?: string;
}

const CURRENCY_NAME_TO_ID: Record<string, string> = {
  'divine orb': 'divine',
  'chaos orb': 'chaos',
  'exalted orb': 'exalted',
  'mirror of kalandra': 'mirror',
  'orb of alchemy': 'alch',
  'orb of augmentation': 'aug',
  'orb of alteration': 'alt',
  'regal orb': 'regal',
  'orb of annulment': 'annul',
  'vaal orb': 'vaal',
  'orb of chance': 'chance',
  'orb of transmutation': 'transmute',
  'orb of scouring': 'scour',
  'orb of fusing': 'fuse',
  'orb of binding': 'binding',
  'orb of horizons': 'horizon',
  'orb of unmaking': 'unmaking',
  'divine': 'divine',
  'exalted': 'exalted',
  'chaos': 'chaos',
  'mirror': 'mirror',
};

export function currencyNameToId(name: string): string {
  const cleaned = name.trim().toLowerCase().replace(/\s+/g, ' ');
  if (CURRENCY_NAME_TO_ID[cleaned]) return CURRENCY_NAME_TO_ID[cleaned];
  if (CURRENCY_ALIASES[cleaned]) return CURRENCY_ALIASES[cleaned];
  const withoutOrb = cleaned.replace(/\s+orbs?$/, '');
  if (CURRENCY_NAME_TO_ID[withoutOrb]) return CURRENCY_NAME_TO_ID[withoutOrb];
  if (CURRENCY_ALIASES[withoutOrb]) return CURRENCY_ALIASES[withoutOrb];
  return slugify(withoutOrb);
}

function parseAmount(value: string): number {
  const n = Number(value.replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function extractWhisper(line: string): string | null {
  const idx = line.search(/@(From|To) /);
  if (idx < 0) return null;
  return line.slice(idx).trim();
}

/** Parse a Client.txt / chat line containing a whisper. */
export function parseWhisperLine(line: string): ParsedWhisper | null {
  const text = extractWhisper(line);
  if (!text) return null;
  const generic = text.match(/^@(From|To) ([^:]+):\s*(.*)$/);
  if (!generic) return null;
  const direction = generic[1] === 'From' ? 'in' : 'out';
  const partner = generic[2].trim();
  const message = generic[3].trim();
  const base: ParsedWhisper = { direction, partner, message };

  // Standard trade whisper:
  // "Hi, I would like to buy your Item listed for 10 divine in League (stash tab ...)".
  let m = message.match(
    /^(?:Hi|Hello|Hey),? (?:I would like to buy|I'd like to buy|I want to buy|can I buy) your (.+?)(?: listed)? for ([\d.,]+) ([\w'’\- ]+?) in (.+?)(?: \(stash tab "[^"]*"; position: left \d+, top \d+\))?\.?$/i,
  );
  if (m) {
    const stashIdx = m[4].indexOf(' (stash tab');
    const league = stashIdx >= 0 ? m[4].slice(0, stashIdx) : m[4];
    return {
      ...base,
      item: m[1].trim(),
      priceAmount: parseAmount(m[2]),
      priceCurrency: currencyNameToId(m[3]),
      league: league.trim(),
    };
  }

  // Bulk exchange whisper:
  // "Hi, I'd like to buy your 190 Chaos Orb for my 10 Divine Orb in League".
  m = message.match(
    /^(?:Hi|Hello|Hey),? (?:I'd like to buy|I would like to buy) your ([\d.,]+) (.+?) for my ([\d.,]+) (.+?) in (.+?)\.?$/i,
  );
  if (m) {
    return {
      ...base,
      item: `${parseAmount(m[1])} ${m[2].replace(/\s+orbs?$/i, ' Orb')}`,
      priceAmount: parseAmount(m[3]),
      priceCurrency: currencyNameToId(m[4]),
      league: m[5].trim(),
    };
  }

  return base;
}

export function offerFromWhisper(
  parsed: ParsedWhisper,
  game: GameId,
  fallbackLeague: string,
): Omit<TradeOffer, 'id'> | null {
  if (!parsed.item || parsed.priceAmount == null || !parsed.priceCurrency) return null;
  return {
    game,
    league: parsed.league || fallbackLeague,
    direction: parsed.direction,
    buyer: parsed.partner,
    item: parsed.item,
    priceAmount: parsed.priceAmount,
    priceCurrency: parsed.priceCurrency,
    message: parsed.message,
    receivedAt: Date.now(),
    status: parsed.direction === 'out' ? 'invited' : 'new',
    source: 'log',
  };
}

/** Build the official trade-site whisper for a listing. */
export function buildWhisper(
  ign: string,
  itemName: string,
  price: { amount: number; currency: string } | undefined,
  league: string,
): string {
  if (!price) return `@${ign} Hi, I would like to buy your ${itemName} in ${league}.`;
  return `@${ign} Hi, I would like to buy your ${itemName} listed for ${price.amount} ${price.currency} in ${league}.`;
}

/**
 * Build a bulk exchange whisper from the trade API template:
 * "@Seller Hi, I'd like to buy your {0} for my {1} in League".
 * {0} is what you receive (getAmount), {1} is what you pay.
 */
export function fillBulkWhisper(
  template: string,
  getAmount: number,
  getWhisper: string,
  payAmount: number,
  payWhisper: string,
): string {
  return template
    .replace('{0}', getWhisper.replace('{0}', String(getAmount)))
    .replace('{1}', payWhisper.replace('{0}', String(payAmount)));
}

export function defaultMacros() {
  return [
    { id: 'hideout', label: 'Hideout', text: '/hideout', hotkey: 'F5', send: true },
    { id: 'exit', label: 'Exit to login', text: '/exit', hotkey: 'F9', send: true },
    { id: 'thanks', label: 'Thank buyer', text: '@last ty', hotkey: '', send: true },
    { id: 'invite', label: 'Invite buyer', text: '/invite @last', hotkey: '', send: true },
    { id: 'tradewith', label: 'Trade with buyer', text: '/tradewith @last', hotkey: '', send: true },
    { id: 'hideout-buyer', label: 'Hideout with buyer', text: '/hideout @last', hotkey: '', send: true },
    { id: 'kick', label: 'Kick buyer', text: '/kick @last', hotkey: '', send: true },
  ];
}
