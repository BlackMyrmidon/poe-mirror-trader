export type GameId = 'poe1' | 'poe2';

/** Trade-site seller status options: In Person, Instant Buyout, both, or any. */
export type ListingType = 'online' | 'securable' | 'available' | 'any';

/** Trade-site "Listed" age options. `any` ignores the age of the post. */
export type ListingAge = '1hour' | '3hours' | '12hours' | '1day' | '3days' | '1week' | 'any';

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique' | 'currency' | 'gem' | 'divination' | 'quest' | 'other';

export type ModKind =
  'enchant' | 'implicit' | 'explicit' | 'crafted' | 'fractured' | 'rune' | 'desecrated' | 'scourge' | 'veiled';

export type ItemCategory =
  | 'weapon'
  | 'armour'
  | 'accessory'
  | 'jewel'
  | 'flask'
  | 'quiver'
  | 'gem'
  | 'currency'
  | 'map'
  | 'tablet'
  | 'card'
  | 'other';

export interface ParsedMod {
  id: string;
  /** Cleaned display text, e.g. "+79 to maximum Life" */
  text: string;
  /** Original line (without metadata) */
  raw: string;
  kind: ModKind;
  tier?: string;
  /** First numeric value, always positive (used for trade filters) */
  value?: number;
  /** All numeric values found in the line */
  values: number[];
  /** Rolled range for the first value, when advanced descriptions are enabled */
  rollRange?: [number, number];
  affix?: string;
}

export interface ItemProperty {
  label: string;
  value: string;
  kind?: 'quality' | 'damage' | 'defence' | 'map' | 'gem' | 'misc';
}

export interface ParsedItem {
  game: GameId;
  rawText: string;
  itemClass?: string;
  rarity: Rarity;
  rarityLine: string;
  /** Unique / rare / magic name. Undefined for normal items. */
  name?: string;
  /** Base type (e.g. "Opal Ring", "Waystone") */
  baseType: string;
  typeLine: string;
  category: ItemCategory;
  itemLevel?: number;
  quality?: number;
  stackSize?: { current: number; max: number };
  sockets?: string;
  links?: number;
  requirements?: { level?: number; str?: number; dex?: number; int?: number };
  properties: ItemProperty[];
  enchantMods: string[];
  runeMods: string[];
  implicitMods: string[];
  explicitMods: string[];
  craftedMods: string[];
  fracturedMods: string[];
  desecratedMods: string[];
  /** Every mod line with kind/roll metadata, in display order. */
  mods: ParsedMod[];
  isCorrupted: boolean;
  isMirrored: boolean;
  isUnidentified: boolean;
  isFractured: boolean;
  isSynthesised: boolean;
  isSplit: boolean;
  isFoil: boolean;
  influences: string[];
  mapTier?: number;
  areaLevel?: number;
  gemLevel?: number;
  flavourText: string[];
  warning?: string;
}

export interface TradeStat {
  id: string;
  text: string;
  type: string;
}

export interface StatFilter {
  key: string;
  statId: string;
  text: string;
  /** Canonical text used for matching listings */
  canonical: string;
  kind: ModKind | 'pseudo';
  value?: number;
  /** True when `value` is the average of a two-number "Adds X to Y" stat. */
  averaged?: boolean;
  min?: number;
  max?: number;
  enabled: boolean;
  pseudo?: boolean;
  weight: number;
  /** For pseudo filters: display names of the contributing mods */
  contributors?: string[];
  /** For pseudo filters: canonical forms that count as a match in a listing. */
  pseudoCanonicals?: string[];
  tier?: string;
  /** Advanced-copy metadata kept for the expandable affix details. */
  affix?: string;
  rollRange?: [number, number];
  /**
   * True for derived equipment-threshold options (Physical/Elemental DPS,
   * Armour, Evasion Rating, Energy Shield): shown grayed out and off by default
   * until the user enables them.
   */
  derived?: boolean;
  /**
   * Opt-in crafting-slot filter using the official "Empty Prefix/Suffix
   * Modifiers" pseudo stat. Off by default; ticking one searches immediately.
   */
  openAffix?: 'prefix' | 'suffix';
  /** Marks a rolled affix whose heuristic weight puts it in the high-value tier. */
  highValue?: boolean;
  /**
   * True when the item says "reduced X" but the official trade stat is
   * "increased X" with negative values. Bounds are inverted: use `max` with a
   * negative number instead of `min`.
   */
  reducedAsNegative?: boolean;
  /** Trade filter group and id used instead of stats for derived equipment filters. */
  tradeGroup?: 'equipment_filters' | 'weapon_filters' | 'armour_filters';
  tradeFilterId?: 'dps' | 'pdps' | 'edps' | 'ar' | 'ev' | 'es' | 'ward' | 'spirit' | 'block';
}

export interface UnmatchedMod {
  text: string;
  kind: ModKind;
}

export type ProfileId = 'quick' | 'crafting' | 'broad' | 'exact';

export interface TradeQuery {
  query: {
    status: { option: ListingType };
    name?: string;
    type?: string;
    term?: string;
    stats: Array<{
      type: 'and' | 'count' | 'not';
      value?: { min?: number; max?: number };
      filters: Array<{
        id: string;
        value?: { min?: number; max?: number };
        disabled?: boolean;
      }>;
      disabled?: boolean;
    }>;
    filters: Record<string, unknown>;
  };
  sort: { price: 'asc' };
}

export interface RateLimitRule {
  rule?: string;
  max: number;
  windowSeconds: number;
  used?: number;
  stateWindowSeconds?: number;
  retrySeconds?: number;
}

export interface RateLimitInfo {
  rules: RateLimitRule[];
  raw?: string;
  hitAt: number;
}

export interface TradePrice {
  amount: number;
  currency: string;
}

export interface NormalizedTradeItem {
  name?: string;
  typeLine: string;
  baseType?: string;
  rarity: string;
  ilvl?: number;
  icon?: string;
  w?: number;
  h?: number;
  corrupted?: boolean;
  identified?: boolean;
  stackSize?: number;
  properties: ItemProperty[];
  requirements: Array<{ label: string; value: string }>;
  enchantMods: string[];
  runeMods: string[];
  implicitMods: string[];
  explicitMods: string[];
  craftedMods: string[];
  fracturedMods: string[];
  desecratedMods: string[];
  mutatedMods?: string[];
  veiledMods?: string[];
  pseudoMods: string[];
  note?: string;
}

export interface TradeListing {
  id: string;
  price?: TradePrice;
  account: {
    name: string;
    ign?: string;
    status: 'online' | 'afk' | 'offline';
    league?: string;
  };
  indexed?: string;
  whisper?: string;
  stash?: { name?: string; x?: number; y?: number };
  /** True for Instant Buyout listings (no whisper; buy at the seller's hideout). */
  instant?: boolean;
  /** Gold fee for Instant Buyout listings, when the trade API provides it. */
  fee?: number;
  /**
   * True when the listing was fetched with a signed-in pathofexile.com session
   * and has a hideout token, so the app can request Travel to Hideout directly.
   * The token itself never leaves the main process.
   */
  hideoutReady?: boolean;
  item: NormalizedTradeItem;
  gone?: boolean;
}

export interface TradeAuthState {
  loggedIn: boolean;
  accountName?: string;
  /** Set when a stored session could not be confirmed (expired, network, etc.). */
  error?: string;
}

export type TravelStatus = 'success' | 'in-demand' | 'failed' | 'not-signed-in' | 'no-token';

export interface TravelResult {
  status: TravelStatus;
  message?: string;
}

export interface BulkOffer {
  id: string;
  account: { name: string; ign?: string; status: 'online' | 'afk' | 'offline' };
  indexed?: string;
  /** What you give (e.g. 10 divine) */
  pay: TradePrice;
  /** What you receive (e.g. 190 chaos) */
  get: TradePrice;
  stock: number;
  whisper: string;
  /** Raw trade API whisper template and item/pay phrases, for custom amounts. */
  template?: string;
  getWhisper?: string;
  payWhisper?: string;
  rate: number;
}

export interface TradeSearchResult {
  id: string;
  total: number;
  result: string[];
  complexity?: number;
  rateLimit?: RateLimitInfo;
}

export interface ExchangeItem {
  id: string;
  name: string;
  icon?: string;
  category?: string;
  detailsId?: string;
  primaryValue: number;
  volumePrimaryValue: number;
  maxVolumeCurrency?: string;
  maxVolumeRate?: number;
  sparkline: number[];
  changePercent: number;
}

export interface ExchangeOverview {
  game: GameId;
  league: string;
  primary: string;
  secondary: string;
  rates: Record<string, number>;
  items: ExchangeItem[];
  fetchedAt: number;
  stale?: boolean;
}

export interface NormalizedUnique {
  id: string;
  name: string;
  baseType?: string;
  variant?: string;
  icon?: string;
  primaryValue: number;
  listingCount?: number;
  corrupted?: boolean;
  changePercent?: number;
  sparkline: number[];
  detailsId?: string;
  category?: string;
}

export interface LeagueInfo {
  id: string;
  text: string;
  isPopular?: boolean;
}

export interface LiveSessionInfo {
  id: string;
  game: GameId;
  league: string;
  total: number;
  queryId: string;
  createdAt: number;
  status: 'watching' | 'stopped' | 'error';
  error?: string;
}

export interface LiveEvent {
  type: 'hello' | 'listings' | 'hit' | 'error' | 'stopped';
  sessionId: string;
  listing?: TradeListing;
  listings?: TradeListing[];
  total?: number;
  message?: string;
}

/** Trade tracker */
export type OfferStatus = 'new' | 'invited' | 'trading' | 'completed' | 'declined';

export interface TradeOffer {
  id: string;
  game: GameId;
  league: string;
  direction: 'in' | 'out';
  buyer: string;
  item: string;
  priceAmount: number;
  priceCurrency: string;
  message: string;
  receivedAt: number;
  status: OfferStatus;
  /** Optional acquisition cost, in primary currency, for profit tracking. */
  costPrimary?: number;
  source: 'log' | 'manual' | 'listing';
  /** True for generated Simulate whisper samples; shown with a SAMPLE watermark/badge. */
  sample?: boolean;
  /** Last time an "Are you still interested?" whisper was sent for this request. */
  stillInterestedAt?: number;
  /** When the post-trade thank-you whisper was sent. */
  thankedAt?: number;
  /** When the trade was marked completed; completed requests from before the trade overlay are ignored. */
  completedAt?: number;
  /** Set when a completed request is dismissed from the separate trade overlay. */
  overlayDismissedAt?: number;
  /** Last time Client.txt reported the partner joining the current area. */
  joinedAreaAt?: number;
  /** Last time Client.txt reported the partner leaving the current area. */
  leftAreaAt?: number;
  /** Last non-trade whisper reply received from the partner. */
  lastReplyAt?: number;
  /** Set when this incoming request was auto-declined because the item had already sold. */
  autoRepliedAt?: number;
}

export interface AreaEvent {
  kind: 'joined' | 'left';
  player: string;
}

export interface SaleEntry {
  id: string;
  game: GameId;
  league: string;
  item: string;
  quantity: number;
  revenuePrimary: number;
  costPrimary: number;
  createdAt: number;
  note?: string;
}

/** Stash */
export interface TrackedStashItem {
  id: string;
  game: GameId;
  league: string;
  name: string;
  baseType?: string;
  icon?: string;
  rarity: string;
  quantity: number;
  unitValuePrimary: number;
  stackSize?: number;
  tab?: string;
  source: 'price-check' | 'manual' | 'poe1-api' | 'sample';
  addedAt: number;
}

export interface CampaignStep {
  id?: string;
  zone: string;
  level?: string;
  boss?: string;
  reward?: string;
  optional?: boolean;
  note?: string;
}

export interface CampaignAct {
  id: string;
  act: number;
  title: string;
  hub: string;
  levels: string;
  boss: string;
  summary: string;
  steps: CampaignStep[];
}

export interface MapRule {
  id: string;
  pattern: string;
  label: string;
  tier: 1 | 2 | 3;
  note?: string;
  flags?: string;
}

export interface MacroItem {
  id: string;
  label: string;
  text: string;
  hotkey?: string;
  send?: boolean;
}

export interface StashSearchEntry {
  id: string;
  label: string;
  text: string;
  group: string;
  hotkey?: string;
}

export type TradeMessageTemplateKey =
  | 'invite'
  | 'myHideout'
  | 'sellerHideout'
  | 'trade'
  | 'stillInterested'
  | 'stillAvailable'
  | 'thankBuyer'
  | 'thankSeller'
  | 'whisperAgain'
  | 'alreadySold';

export type TradeMessageTemplates = Record<TradeMessageTemplateKey, string>;

export interface AppSettings {
  /** Preferred display currency per game. */
  displayCurrency: Record<GameId, string>;
  defaultProfile: ProfileId;
  compactListings: boolean;
  soundAlerts: boolean;
  reduceMotion: boolean;
  overlayKey: string;
  priceCheckKey: string;
  lookupKey: string;
  hideoutKey: string;
  clientLogPath: string;
  autoDetectLog: boolean;
  closeOverlayOnBlur: boolean;
  /** HUD opacity from 0.6 to 1; applied live while the overlay is open. */
  overlayOpacity: number;
  /** HUD zoom factor from 0.85 to 1.15; applied live while the overlay is open. */
  overlayScale: number;
  /** Open the overlay as a compact header strip until expanded. */
  overlayStartCollapsed: boolean;
  /** Transparency for the separate in-person trade requests overlay (0.4-1). */
  tradeOverlayOpacity: number;
  /**
   * Display mode for the trade requests overlay. `auto` shows a compact green
   * dot when no requests are visible; `dot` / `full` keep the user's manual
   * toggle until switched again.
   */
  tradeOverlayDisplay: 'auto' | 'dot' | 'full';
  /** Lock the trade requests overlay so it cannot be dragged. */
  tradeOverlayLocked: boolean;
  /** Customizable chat lines for the trade-requests overlay message buttons. */
  tradeMessageTemplates: TradeMessageTemplates;
  showTrialBanner: boolean;
}

export interface AppInfo {
  name: string;
  version: string;
  desktop: boolean;
  platform: string;
  cache: { keys: number };
  logPath?: string | null;
  logFound?: boolean;
}
