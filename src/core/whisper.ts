import { CURRENCY_ALIASES, slugify } from './constants';
import type { AreaEvent, GameId, TradeOffer } from './types';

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
  divine: 'divine',
  exalted: 'exalted',
  chaos: 'chaos',
  mirror: 'mirror',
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
  const raw = value.trim();
  if (!raw) return 0;
  let normalized = raw;
  if (raw.includes(',') && raw.includes('.')) {
    const lastComma = raw.lastIndexOf(',');
    const lastDot = raw.lastIndexOf('.');
    normalized = lastComma > lastDot ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
  } else if (raw.includes(',')) {
    // English uses commas as thousands separators ("1,250"); most other
    // locales use a comma as the decimal separator ("1,5").
    normalized = /^\d{1,3}(,\d{3})+$/.test(raw) ? raw.replace(/,/g, '') : raw.replace(',', '.');
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : 0;
}

const FROM_MARKERS = ['from', 'von', 'de', 'от кого', '來自', '来自', '差出人', 'จาก', '보낸 사람'];
const TO_MARKERS = ['to', 'an', 'à', 'para', 'кому', '向', '宛先', 'ถึง', '받는 사람'];
const MARKER_DIRECTIONS = new Map<string, 'in' | 'out'>([
  ...FROM_MARKERS.map((marker) => [marker, 'in'] as const),
  ...TO_MARKERS.map((marker) => [marker, 'out'] as const),
]);
const WHISPER_MARKER_RE = new RegExp(
  `@(${[...MARKER_DIRECTIONS.keys()]
    .sort((a, b) => b.length - a.length)
    .map((marker) => marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})(?=\\s|<|$)`,
  'i',
);

/** True when a Client.txt line has a whisper direction marker (any language). */
export function looksLikeWhisperLine(line: string): boolean {
  return WHISPER_MARKER_RE.test(line);
}

const AREA_PREFIX = String.raw`(?:^|\]\s*):\s*(?:<[^>]*>\s*)?`;
const AREA_EVENT_PATTERNS: Array<{ kind: AreaEvent['kind']; re: RegExp }> = [
  { kind: 'joined', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) has joined the area\\.?$`, 'i') },
  { kind: 'left', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) has left the area\\.?$`, 'i') },
  { kind: 'joined', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) hat das Gebiet betreten\\.?$`, 'i') },
  { kind: 'left', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) hat das Gebiet verlassen\\.?$`, 'i') },
  { kind: 'joined', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) a rejoint la zone\\.?$`, 'i') },
  { kind: 'left', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) a quitt\u00e9 la zone\\.?$`, 'i') },
  { kind: 'joined', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) se uni\u00f3 al \u00e1rea\\.?$`, 'i') },
  { kind: 'left', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) abandon\u00f3 el \u00e1rea\\.?$`, 'i') },
  { kind: 'joined', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) entrou na \u00e1rea\\.?$`, 'i') },
  { kind: 'left', re: new RegExp(`${AREA_PREFIX}(?<player>.+?) saiu da \u00e1rea\\.?$`, 'i') },
  {
    kind: 'joined',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \u043f\u0440\u0438\u0441\u043e\u0435\u0434\u0438\u043d\u0438\u043b\u0441\u044f`,
      'i',
    ),
  },
  {
    kind: 'left',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \u043f\u043e\u043a\u0438\u043d\u0443\u043b \u043e\u0431\u043b\u0430\u0441\u0442\u044c`,
      'i',
    ),
  },
  {
    kind: 'joined',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \ub2d8\uc774 \uc9c0\uc5ed\uc5d0 \ub4e4\uc5b4\uc654\uc2b5\ub2c8\ub2e4\\.?$`,
    ),
  },
  {
    kind: 'left',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \ub2d8\uc774 \uc9c0\uc5ed\uc5d0\uc11c \ub098\uac14\uc2b5\ub2c8\ub2e4\\.?$`,
    ),
  },
  {
    kind: 'joined',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \u0e40\u0e02\u0e49\u0e32\u0e2a\u0e39\u0e48\u0e1e\u0e37\u0e49\u0e19\u0e17\u0e35\u0e48\\.?$`,
    ),
  },
  {
    kind: 'left',
    re: new RegExp(
      `${AREA_PREFIX}(?<player>.+?) \u0e2d\u0e2d\u0e01\u0e08\u0e32\u0e01\u0e1e\u0e37\u0e49\u0e19\u0e17\u0e35\u0e48\\.?$`,
    ),
  },
];

/** Parse a Client.txt area join/leave line (English or localized). */
export function parseAreaEvent(line: string): AreaEvent | null {
  for (const pattern of AREA_EVENT_PATTERNS) {
    const match = pattern.re.exec(line);
    const player = match?.groups?.player?.trim();
    if (player) return { kind: pattern.kind, player };
  }
  return null;
}

export function looksLikeAreaEvent(line: string): boolean {
  return parseAreaEvent(line) !== null;
}

interface WhisperEnvelope {
  direction: 'in' | 'out';
  partner: string;
  message: string;
}

function parseWhisperEnvelope(line: string): WhisperEnvelope | null {
  const marker = WHISPER_MARKER_RE.exec(line);
  if (!marker) return null;
  const direction = MARKER_DIRECTIONS.get(marker[1].toLowerCase());
  if (!direction) return null;
  let rest = line.slice(marker.index + marker[0].length).trimStart();
  // Optional guild tags such as "<Guild> Player: message".
  for (let i = 0; i < 3; i++) {
    const tag = rest.match(/^<[^>]*>\s*/);
    if (!tag) break;
    rest = rest.slice(tag[0].length);
  }
  const body = rest.match(/^([\s\S]*?):\s*([\s\S]*)$/);
  if (!body) return null;
  const partner = body[1].trim();
  if (!partner) return null;
  return { direction, partner, message: body[2].trim() };
}

interface TradeMessageFields {
  item: string;
  priceAmount: number;
  priceCurrency: string;
  league?: string;
}

interface TradeWhisperPattern {
  re: RegExp;
  bulk?: boolean;
}

/**
 * Trade-site direct-whisper templates for all supported PoE client languages
 * (English, German, French, Spanish, Portuguese, Russian, Thai, Traditional /
 * Simplified Chinese, Korean, Japanese). The patterns are adapted from
 * SlimTrade's LangRegex.java (MIT, Copyright (c) 2020 zmilla93) and
 * poe-price-tool's whisper.mjs, with updated wording from real trade-API
 * whispers (for example Spanish "listado por" and Korean/Japanese forms).
 */
const TRADE_WHISPER_PATTERNS: TradeWhisperPattern[] = [
  // English single item.
  {
    re: /^(?:Hi|Hello|Hey),?\s+(?:I would like to buy|I'd like to buy|I want to buy|can I buy) your (?<name>.+?)(?: listed)? for (?<price>[\d.,]+) (?<currency>.+?) in (?<league>.+?)(?: \(stash tab \\?"[^"]*\\?"; position: left \d+, top \d+\))?\.?$/i,
  },
  // German single item.
  {
    re: /^Hi, ich möchte '(?<name>.+?)' zum angebotenen Preis von (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) in der '?(?<league>.+?)'?-Liga kaufen(?: \(Truhenfach \\?"[^"]*\\?"; Position: \d+ von links, \d+ von oben\))?\.?$/s,
  },
  // French single item.
  {
    re: /^Bonjour, je souhaiterais t'acheter (?<name>.+?) pour (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) dans la ligue (?<league>.+?)(?: \(onglet de réserve \\?"[^"]*\\?" ; \d+e en partant de la gauche, \d+e en partant du haut\))?\.?$/s,
  },
  // Spanish single item.
  {
    re: /^Hola, quisiera comprar tu (?<name>.+?) listado por (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) en (?<league>.+?)(?: \(pestaña de alijo \\?"[^"]*\\?"; posición: izquierda\s*\d+, arriba \d+\))?\.?$/s,
  },
  // Portuguese single item.
  {
    re: /^Olá, eu gostaria de comprar o seu item (?<name>.+?) listado por (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) na (?<league>.+?)(?: \(aba do baú: \\?"[^"]*\\?"; posição: esquerda \d+, topo \d+\))?\.?$/s,
  },
  // Russian single item.
  {
    re: /^Здравствуйте, хочу купить у вас (?<name>.+?) за (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) в лиге (?<league>.+?)(?: \(секция \\?"[^"]*\\?"; позиция: \d+ столбец, \d+ ряд\))?\.?$/s,
  },
  // Korean single item (price first / league-second form).
  {
    re: /^안녕하세요,\s*(?<price>\d+(?:[.,]\d+)?)\s+(?<currency>.+?)(?:\(으\))?로 올려놓은 (?<league>.+?) 리그의 (?<name>.+?)(?:\(을\))?를 구매하고 싶습니다\s*\(보관함 탭 \\?"[^"]*\\?"\s*,\s*위치: 왼쪽 \d+,\s*상단 \d+\)\.?$/s,
  },
  // Korean single item (league/stash first form).
  {
    re: /^안녕하세요,\s*(?<league>.+?)\(보관함 탭 \\?"[^"]*\\?"\s*,\s*위치: 왼쪽 \d+,\s*상단 \d+\)에\s*(?<price>\d+(?:[.,]\d+)?)\s+(?<currency>.+?)(?:\(으\))?로 올려놓은\s*(?<name>.+?)(?:\(을\))?를 구매하고 싶습니다\.?$/s,
  },
  // Japanese single item.
  {
    re: /^こんにちは、\s*(?<league>.+?)\s*リーグで\s*(?<price>\d+(?:[.,]\d+)?)\s+(?<currency>.+?)\s*で売っている、あなたの\s*(?<name>.+?)\s*を購入したいです\s*\(スタッシュタブ \\?"[^"]*\\?";\s*位置: 左から \d+,\s*上から \d+\)\.?$/s,
  },
  // Chinese (Traditional and Simplified) single item.
  {
    re: /^你好[，,]\s*我想[購购][買买]\s*(?<name>.+?)\s*[標标][價价]\s*(?<price>\d+(?:[.,]\d+)?)\s+(?<currency>.+?)\s*在\s*(?<league>.+?)\s*\([倉仓][庫库][頁页]\s*\\?"[^"]*\\?"\s*;\s*位置:\s*左\s*\d+,\s*上\s*\d+\)\.?$/s,
  },
  // Thai single item.
  {
    re: /^สวัสดี,?\s*เราต้องการจะ[ชซ]ื้อของคุณ\s*(?<name>.+?)\s*ใน\s*ราคา\s*(?<price>\d+(?:[.,]\d+)?)\s+(?<currency>.+?)\s*ใน\s*(?<league>.+?)\s*\(stash tab\s*\\?"[^"]*\\?";\s*ตำแหน่ง:\s*ซ้าย\s*\d+,\s*บน\s*\d+\)\.?$/s,
  },
  // English bulk exchange.
  {
    bulk: true,
    re: /^(?:Hi|Hello|Hey),?\s+(?:I'd like to buy|I would like to buy) your (?<qty>[\d.,]+) (?<name>.+?) for my (?<price>[\d.,]+) (?<currency>.+?) in (?<league>.+?)\.?$/i,
  },
  // German bulk exchange.
  {
    bulk: true,
    re: /^Hi, ich möchte '(?<qty>\d+(?:[.,]\d+)?) (?<name>.+?)' zum angebotenen Preis von '?(?<price>\d+(?:[.,]\d+)?) (?<currency>.+?)'? in der '?(?<league>.+?)'?-Liga kaufen\.?$/s,
  },
  // French bulk exchange.
  {
    bulk: true,
    re: /^Bonjour, je voudrais t'acheter (?<qty>\d+(?:[.,]\d+)?) (?<name>.+?) contre (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) dans la ligue (?<league>.+?)\.?$/s,
  },
  // Spanish bulk exchange.
  {
    bulk: true,
    re: /^Hola, me gustaría comprar tu\(s\) (?<qty>\d+(?:[.,]\d+)?) (?<name>.+?) por mi (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) en (?<league>.+?)\.?$/s,
  },
  // Portuguese bulk exchange.
  {
    bulk: true,
    re: /^Olá, eu gostaria de comprar seu\(s\) (?<qty>\d+(?:[.,]\d+)?) (?<name>.+?) pelo\(s\) meu\(s\) (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) na (?<league>.+?)\.?$/s,
  },
  // Russian bulk exchange.
  {
    bulk: true,
    re: /^Здравствуйте, хочу купить у вас (?<qty>\d+(?:[.,]\d+)?) (?<name>.+?) за (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) в лиге (?<league>.+?)\.?$/s,
  },
  // Korean bulk exchange.
  {
    bulk: true,
    re: /^안녕하세요,\s*(?<league>.+?)에 올려놓은\s*(?<qty>\d+(?:[.,]\d+)?) (?<name>.+?)\s*(?:\(을\))?를 제 (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?)\s*(?:\(으\))?로 구매하고 싶습니다\.?$/s,
  },
  // Thai bulk exchange.
  {
    bulk: true,
    re: /^สวัสดี\s+เรามีความต้องการจะ[ชซ]ื้อ\s+(?<qty>\d+(?:[.,]\d+)?) (?<name>.+?) ของคุณ ฉันมี (?<price>\d+(?:[.,]\d+)?) (?<currency>.+?) ใน (?<league>.+?)\.?$/s,
  },
];

function parseTradeMessage(message: string): TradeMessageFields | null {
  for (const pattern of TRADE_WHISPER_PATTERNS) {
    const match = pattern.re.exec(message);
    const groups = match?.groups;
    if (!groups) continue;
    const amount = parseAmount(groups.price ?? '');
    if (!Number.isFinite(amount)) continue;
    const item = `${groups.qty ? `${groups.qty.trim()} ` : ''}${(groups.name ?? '').trim()}`.trim();
    if (!item) continue;
    const league = groups.league?.trim().replace(/\.$/, '');
    return {
      item,
      priceAmount: amount,
      priceCurrency: currencyNameToId(groups.currency ?? ''),
      ...(league ? { league } : {}),
    };
  }
  return null;
}

/** Parse a Client.txt / chat line containing a whisper. */
export function parseWhisperLine(line: string): ParsedWhisper | null {
  const envelope = parseWhisperEnvelope(line);
  if (!envelope) return null;
  const base: ParsedWhisper = { ...envelope };
  const trade = parseTradeMessage(envelope.message);
  return trade ? { ...base, ...trade } : base;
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
