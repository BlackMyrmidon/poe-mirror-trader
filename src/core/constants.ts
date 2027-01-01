import type {
  AppSettings,
  GameId,
  ItemCategory,
  ListingAge,
  ListingType,
  ProfileId,
  Rarity,
  TradeMessageTemplates,
} from './types';

export const GAMES: Record<
  GameId,
  {
    id: GameId;
    short: string;
    name: string;
    tradeSite: string;
    wiki: string;
    poedb: string;
    defaultLeague: string;
    primaryCurrency: string;
    hubCurrency: string;
    accent: string;
  }
> = {
  poe1: {
    id: 'poe1',
    short: 'PoE 1',
    name: 'Path of Exile',
    tradeSite: 'https://www.pathofexile.com/trade',
    wiki: 'https://www.poewiki.net/wiki/',
    poedb: 'https://poedb.tw/us/',
    defaultLeague: 'Covens',
    primaryCurrency: 'chaos',
    hubCurrency: 'divine',
    accent: '#d9a84e',
  },
  poe2: {
    id: 'poe2',
    short: 'PoE 2',
    name: 'Path of Exile 2',
    tradeSite: 'https://www.pathofexile.com/trade2',
    wiki: 'https://www.poe2wiki.net/wiki/',
    poedb: 'https://poe2db.tw/us/',
    defaultLeague: 'Conquerors of Wraeclast',
    primaryCurrency: 'divine',
    hubCurrency: 'exalted',
    accent: '#d9a84e',
  },
};

export const CURRENCY_META: Record<string, { name: string; short: string; color?: string }> = {
  chaos: { name: 'Chaos Orb', short: 'chaos', color: '#d9b56b' },
  divine: { name: 'Divine Orb', short: 'div', color: '#f4e3a1' },
  exalted: { name: 'Exalted Orb', short: 'exalted', color: '#e8c36a' },
  mirror: { name: 'Mirror of Kalandra', short: 'mirror', color: '#b7d7ff' },
  alch: { name: 'Orb of Alchemy', short: 'alch', color: '#c9b27a' },
  aug: { name: 'Orb of Augmentation', short: 'aug', color: '#8db8e8' },
  alt: { name: 'Orb of Alteration', short: 'alt', color: '#8db8e8' },
  regal: { name: 'Regal Orb', short: 'regal', color: '#c58ee8' },
  transmute: { name: 'Orb of Transmutation', short: 'transmute', color: '#8db8e8' },
  annul: { name: 'Orb of Annulment', short: 'annul', color: '#d9a0a0' },
  vaal: { name: 'Vaal Orb', short: 'vaal', color: '#e06c6c' },
  chance: { name: 'Orb of Chance', short: 'chance', color: '#b9c4d6' },
  ex: { name: 'Exalted Orb', short: 'ex', color: '#e8c36a' },
  'divine-orb': { name: 'Divine Orb', short: 'div', color: '#f4e3a1' },
  'chaos-orb': { name: 'Chaos Orb', short: 'chaos', color: '#d9b56b' },
  'exalted-orb': { name: 'Exalted Orb', short: 'exalted', color: '#e8c36a' },
  'mirror-of-kalandra': { name: 'Mirror of Kalandra', short: 'mirror', color: '#b7d7ff' },
};

export const CURRENCY_ALIASES: Record<string, string> = {
  div: 'divine',
  divine: 'divine',
  exalted: 'exalted',
  ex: 'exalted',
  chaos: 'chaos',
  c: 'chaos',
  mirror: 'mirror',
  'mirror of kalandra': 'mirror',
  alch: 'alch',
  alchemy: 'alch',
  'orb of alchemy': 'alch',
  aug: 'aug',
  'orb of augmentation': 'aug',
  alt: 'alt',
  'orb of alteration': 'alt',
  regal: 'regal',
  transmute: 'transmute',
  transmutation: 'transmute',
  'orb of transmutation': 'transmute',
  annul: 'annul',
  vaal: 'vaal',
  chance: 'chance',
};

export interface NinjaCategory {
  id: string;
  label: string;
  group: 'Exchange' | 'Unique' | 'Other';
}

export const NINJA_CATEGORIES: Record<GameId, NinjaCategory[]> = {
  poe1: [
    { id: 'Currency', label: 'Currency', group: 'Exchange' },
    { id: 'Fragment', label: 'Fragments', group: 'Exchange' },
    { id: 'DivinationCard', label: 'Divination Cards', group: 'Exchange' },
    { id: 'Scarab', label: 'Scarabs', group: 'Exchange' },
    { id: 'Essence', label: 'Essences', group: 'Exchange' },
    { id: 'Oil', label: 'Oils', group: 'Exchange' },
    { id: 'Fossil', label: 'Fossils', group: 'Exchange' },
    { id: 'Resonator', label: 'Resonators', group: 'Exchange' },
    { id: 'DeliriumOrb', label: 'Delirium Orbs', group: 'Exchange' },
    { id: 'Omen', label: 'Omens', group: 'Exchange' },
    { id: 'Tattoo', label: 'Tattoos', group: 'Exchange' },
    { id: 'Artifact', label: 'Artifacts', group: 'Exchange' },
    { id: 'UniqueWeapon', label: 'Unique Weapons', group: 'Unique' },
    { id: 'UniqueArmour', label: 'Unique Armour', group: 'Unique' },
    { id: 'UniqueAccessory', label: 'Unique Accessories', group: 'Unique' },
    { id: 'UniqueFlask', label: 'Unique Flasks', group: 'Unique' },
    { id: 'UniqueJewel', label: 'Unique Jewels', group: 'Unique' },
    { id: 'SkillGem', label: 'Skill Gems', group: 'Other' },
    { id: 'Map', label: 'Maps', group: 'Other' },
    { id: 'BaseType', label: 'Base Types', group: 'Other' },
    { id: 'ForbiddenJewel', label: 'Forbidden Jewels', group: 'Other' },
  ],
  poe2: [
    { id: 'Currency', label: 'Currency', group: 'Exchange' },
    { id: 'Fragments', label: 'Fragments', group: 'Exchange' },
    { id: 'Runes', label: 'Runes', group: 'Exchange' },
    { id: 'SoulCores', label: 'Soul Cores', group: 'Exchange' },
    { id: 'Essences', label: 'Essences', group: 'Exchange' },
    { id: 'UncutGems', label: 'Uncut Gems', group: 'Exchange' },
    { id: 'LineageSupportGems', label: 'Lineage Gems', group: 'Exchange' },
    { id: 'Expedition', label: 'Expedition', group: 'Exchange' },
    { id: 'Delirium', label: 'Liquid Emotions', group: 'Exchange' },
    { id: 'Breach', label: 'Catalysts', group: 'Exchange' },
    { id: 'Ritual', label: 'Omens', group: 'Exchange' },
    { id: 'Abyss', label: 'Abyssal Bones', group: 'Exchange' },
    { id: 'Idols', label: 'Idols', group: 'Exchange' },
    { id: 'Verisium', label: 'Verisium', group: 'Exchange' },
    { id: 'Forgemarks', label: 'Forgemarks & Bloodmarks', group: 'Exchange' },
    { id: 'UniqueWeapons', label: 'Unique Weapons', group: 'Unique' },
    { id: 'UniqueArmours', label: 'Unique Armours', group: 'Unique' },
    { id: 'UniqueAccessories', label: 'Unique Accessories', group: 'Unique' },
    { id: 'UniqueFlasks', label: 'Unique Flasks', group: 'Unique' },
    { id: 'UniqueCharms', label: 'Unique Charms', group: 'Unique' },
    { id: 'UniqueJewels', label: 'Unique Jewels', group: 'Unique' },
    { id: 'UniqueTablets', label: 'Unique Tablets', group: 'Unique' },
  ],
};

export const PROFILES: Array<{
  id: ProfileId;
  label: string;
  hint: string;
}> = [
  {
    id: 'quick',
    label: 'Quick Price',
    hint: 'Best mods at ~85% of their rolls — the fastest useful search.',
  },
  {
    id: 'exact',
    label: 'Exact Match',
    hint: 'Every mod at its exact roll, plus item level, quality and corruption.',
  },
  {
    id: 'broad',
    label: 'Broad',
    hint: 'Top three mods at ~65% of their rolls. More listings, looser match.',
  },
  {
    id: 'crafting',
    label: 'Crafting Base',
    hint: 'Base type only. PoE 1 includes non-unique bases; PoE 2 keeps the current rarity.',
  },
];

export const RARITY_LABEL: Record<Rarity, string> = {
  normal: 'Normal',
  magic: 'Magic',
  rare: 'Rare',
  unique: 'Unique',
  currency: 'Currency',
  gem: 'Gem',
  divination: 'Divination Card',
  quest: 'Quest Item',
  other: 'Other',
};

export const KIND_LABEL: Record<string, string> = {
  explicit: 'Explicit',
  implicit: 'Implicit',
  crafted: 'Crafted',
  fractured: 'Fractured',
  enchant: 'Enchanted',
  rune: 'Rune / Augment',
  desecrated: 'Desecrated',
  scourge: 'Scourged',
  veiled: 'Veiled',
  pseudo: 'Pseudo',
};

/**
 * Seller status options for trade searches, matching the official trade site.
 * `available` = Instant Buyout or In Person (both); `securable` = Instant
 * Buyout only; `online` = In Person from online sellers; `any` = everything.
 */
export const LISTING_TYPES: Array<{ id: ListingType; label: string; hint: string }> = [
  {
    id: 'online',
    label: 'In Person',
    hint: 'In Person only — online sellers you whisper and trade with in game',
  },
  {
    id: 'securable',
    label: 'Instant',
    hint: "Instant Buyout only — buy from the seller's hideout merchant, even while the seller is offline",
  },
  {
    id: 'available',
    label: 'Both',
    hint: 'Instant Buyout and In Person listings from online sellers',
  },
  {
    id: 'any',
    label: 'Any',
    hint: 'Any listing, including offline sellers and older trade notes',
  },
];

/**
 * "Listed" age options for price checks, mapped to the official trade API
 * `trade_filters.filters.indexed.option` values. `any` omits the filter.
 */
export const LISTING_AGES: Array<{ id: ListingAge; label: string; hint: string }> = [
  { id: '1hour', label: '1h', hint: 'Posted in the last hour' },
  { id: '3hours', label: '3h', hint: 'Posted in the last 3 hours' },
  { id: '12hours', label: '12h', hint: 'Posted in the last 12 hours (default)' },
  { id: '1day', label: '1d', hint: 'Posted in the last day' },
  { id: '3days', label: '3d', hint: 'Posted in the last 3 days' },
  { id: '1week', label: '7d', hint: 'Posted in the last 7 days' },
  { id: 'any', label: 'Any', hint: 'Any listing age, including older posts' },
];

export const DEFAULT_LISTING_AGE: ListingAge = '12hours';

export interface TradePriceCurrency {
  id: string;
  label: string;
  short: string;
}

/**
 * Official Buyout Price currency options from GGG `/api/trade{,2}/data/filters`
 * (`trade_filters.filters.price.option`). `equivalent` is the special
 * trade-site "Orb Equivalent" option: the price filter is sent without an
 * explicit currency so the site compares listings across currencies.
 */
export const TRADE_PRICE_CURRENCIES: Record<GameId, TradePriceCurrency[]> = {
  poe1: [
    { id: 'chaos', label: 'Chaos Orb', short: 'chaos' },
    { id: 'divine', label: 'Divine Orb', short: 'div' },
    { id: 'exalted', label: 'Exalted Orb', short: 'exalted' },
    { id: 'equivalent', label: 'Chaos Orb Equivalent', short: 'chaos equiv' },
    { id: 'mirror', label: 'Mirror of Kalandra', short: 'mirror' },
    { id: 'vaal', label: 'Vaal Orb', short: 'vaal' },
    { id: 'alch', label: 'Orb of Alchemy', short: 'alch' },
    { id: 'regal', label: 'Regal Orb', short: 'regal' },
    { id: 'alt', label: 'Orb of Alteration', short: 'alt' },
    { id: 'chance', label: 'Orb of Chance', short: 'chance' },
    { id: 'fusing', label: 'Orb of Fusing', short: 'fusing' },
    { id: 'scour', label: 'Orb of Scouring', short: 'scour' },
    { id: 'regret', label: 'Orb of Regret', short: 'regret' },
    { id: 'jewellers', label: "Jeweller's Orb", short: 'jewellers' },
    { id: 'gcp', label: "Gemcutter's Prism", short: 'gcp' },
    { id: 'chrome', label: 'Chromatic Orb', short: 'chrome' },
    { id: 'blessed', label: 'Blessed Orb', short: 'blessed' },
  ],
  poe2: [
    { id: 'divine', label: 'Divine Orb', short: 'div' },
    { id: 'exalted', label: 'Exalted Orb', short: 'exalted' },
    { id: 'chaos', label: 'Chaos Orb', short: 'chaos' },
    { id: 'equivalent', label: 'Exalted Orb Equivalent', short: 'exalted equiv' },
    { id: 'regal', label: 'Regal Orb', short: 'regal' },
    { id: 'alch', label: 'Orb of Alchemy', short: 'alch' },
    { id: 'vaal', label: 'Vaal Orb', short: 'vaal' },
    { id: 'annul', label: 'Orb of Annulment', short: 'annul' },
    { id: 'aug', label: 'Orb of Augmentation', short: 'aug' },
    { id: 'transmute', label: 'Orb of Transmutation', short: 'transmute' },
    { id: 'mirror', label: 'Mirror of Kalandra', short: 'mirror' },
  ],
};

export function defaultTradePriceCurrency(game: GameId): string {
  return TRADE_PRICE_CURRENCIES[game][0]?.id ?? (game === 'poe1' ? 'chaos' : 'divine');
}

export function isTradePriceCurrency(game: GameId, id: string | undefined): boolean {
  return Boolean(id && TRADE_PRICE_CURRENCIES[game].some((option) => option.id === id));
}

export function normalizeTradePriceCurrency(game: GameId, id: string | undefined): string {
  return isTradePriceCurrency(game, id) ? (id as string) : defaultTradePriceCurrency(game);
}

export function tradePriceCurrencyLabel(game: GameId, id: string | undefined, compact = false): string {
  const option = TRADE_PRICE_CURRENCIES[game].find((entry) => entry.id === id);
  if (!option) return compact ? shortTradePriceCurrency(id) : (id ?? '');
  return compact ? option.short : option.label;
}

function shortTradePriceCurrency(id: string | undefined): string {
  if (!id) return '';
  return id === 'equivalent' ? 'equiv' : id;
}

export const DEFAULT_RULES: string[] = [
  'One server action per key press.',
  'Clipboard and Client.txt are the only game inputs — no memory reading, no injection.',
  'POESESSID is only forwarded to pathofexile.com when you explicitly import a stash tab.',
  'No analytics, no ads, no auto-updater popups. Your data stays on this PC.',
];

export const RELEASES_URL = 'https://github.com/BlackMyrmidon/poe-mirror-trader/releases';

export const DEFAULT_TRADE_MESSAGE_TEMPLATES: TradeMessageTemplates = {
  invite: '/invite {player}',
  myHideout: '/hideout',
  sellerHideout: '/hideout {player}',
  trade: '/tradewith {player}',
  stillInterested: '@{player} are you still interested in {item} for {price}?',
  stillAvailable: '@{player} is the {item} for {price} still available?',
  thankBuyer: '@{player} ty',
  thankSeller: '@{player} ty',
  // Blank falls back to resending the original outgoing trade whisper.
  whisperAgain: '',
  alreadySold: '@{player} Sorry, {item} has already sold.',
};

export const DEFAULT_SETTINGS: AppSettings = {
  displayCurrency: { poe1: 'chaos', poe2: 'divine' },
  defaultProfile: 'quick',
  compactListings: false,
  soundAlerts: true,
  reduceMotion: false,
  overlayKey: 'Shift+Space',
  priceCheckKey: 'Ctrl+D',
  lookupKey: 'Ctrl+Q',
  hideoutKey: 'F5',
  clientLogPath: '',
  autoDetectLog: true,
  closeOverlayOnBlur: true,
  overlayOpacity: 1,
  overlayScale: 1,
  overlayStartCollapsed: false,
  tradeOverlayOpacity: 1,
  tradeOverlayDisplay: 'auto',
  tradeOverlayLocked: false,
  tradeMessageTemplates: { ...DEFAULT_TRADE_MESSAGE_TEMPLATES },
  showTrialBanner: false,
};

/** Trade category option by internal category, used for non-equipment searches. */
export const CATEGORY_TO_TRADE_OPTION: Record<GameId, Partial<Record<ItemCategory, string>>> = {
  poe1: {
    currency: 'currency',
    card: 'card',
    gem: 'gem',
    map: 'map',
    flask: 'flask',
    jewel: 'jewel',
    quiver: 'armour.quiver',
  },
  poe2: {
    currency: 'currency',
    card: 'card',
    gem: 'gem',
    map: 'map.waystone',
    tablet: 'map.tablet',
    flask: 'flask',
    jewel: 'jewel',
  },
};

export const TRADE_SITE_BASE = 'https://www.pathofexile.com';

export function tradeApiBase(game: GameId): string {
  return game === 'poe1' ? 'https://www.pathofexile.com/api/trade' : 'https://www.pathofexile.com/api/trade2';
}

export function tradeSearchUrl(game: GameId, league: string): string {
  const l = encodeURIComponent(league);
  return game === 'poe1' ? `${tradeApiBase(game)}/search/${l}` : `${tradeApiBase(game)}/search/poe2/${l}`;
}

export function tradeExchangeUrl(game: GameId, league: string): string {
  const l = encodeURIComponent(league);
  return game === 'poe1' ? `${tradeApiBase(game)}/exchange/${l}` : `${tradeApiBase(game)}/exchange/poe2/${l}`;
}

export function tradeWebUrl(game: GameId, league: string, queryId?: string): string {
  const l = encodeURIComponent(league);
  const base = game === 'poe1' ? `${TRADE_SITE_BASE}/trade/search/${l}` : `${TRADE_SITE_BASE}/trade2/search/poe2/${l}`;
  return queryId ? `${base}/${queryId}` : base;
}

/**
 * Official trade-site URL showing the given seller's listings in the same item
 * category and rarity (using the stateless `?q=` payload). Examples:
 * `weapon.onesword` + `magic` for a blue One-Handed Sword, `weapon.dagger` +
 * `rare` for a rare Dagger. Status is widened to `any` so Instant Buyout
 * listings stay visible even if the seller is offline; the seller's page
 * carries the site's "Travel to Hideout" action.
 */
export function tradeSellerUrl(
  game: GameId,
  league: string,
  account: string,
  categoryOption?: string | null,
  rarityOption?: string | null,
): string {
  const l = encodeURIComponent(league);
  const base = game === 'poe1' ? `${TRADE_SITE_BASE}/trade/search/${l}` : `${TRADE_SITE_BASE}/trade2/search/poe2/${l}`;
  const filters: Record<string, unknown> = {
    trade_filters: { filters: { account: { input: account } } },
  };
  const typeFilters: Record<string, { option: string }> = {};
  if (categoryOption) typeFilters.category = { option: categoryOption };
  if (rarityOption) typeFilters.rarity = { option: rarityOption };
  if (Object.keys(typeFilters).length) filters.type_filters = { filters: typeFilters };
  const payload = {
    query: {
      status: { option: 'any' },
      stats: [{ type: 'and', filters: [] }],
      filters,
    },
    sort: { price: 'asc' },
  };
  return `${base}?q=${encodeURIComponent(JSON.stringify(payload))}`;
}

export function ninjaBase(game: GameId): string {
  return `https://poe.ninja/${game}/api/economy`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
