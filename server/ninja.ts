import { NINJA_CATEGORIES, ninjaBase } from '../src/core/constants';
import type { ExchangeItem, ExchangeOverview, GameId, LeagueInfo, NormalizedUnique } from '../src/core/types';
import { cache } from './cache';
import { httpJson, UpstreamError } from './http';
import { localImageProxyUrl } from './images';

export interface ItemOverview {
  kind: 'items';
  game: GameId;
  league: string;
  category: string;
  items: NormalizedUnique[];
  fetchedAt: number;
  stale?: boolean;
}

export interface ExchangeEconomy extends ExchangeOverview {
  kind: 'exchange';
  category: string;
}

export type EconomyOverview = ExchangeEconomy | ItemOverview;

function requireGame(value: unknown): GameId {
  if (value === 'poe1' || value === 'poe2') return value;
  throw new UpstreamError('Unknown game.', 400);
}

function requireLeague(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 80) {
    throw new UpstreamError('A league is required.', 400);
  }
  return value.trim();
}

function asNumber(value: unknown, fallback = 0): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * poe.ninja returns absolute image URLs for PoE 2 but relative `/gen/image/...`
 * paths for PoE 1. Resolve relative paths against the PoE CDN so item and
 * currency icons load instead of pointing at the local app origin.
 */
export function normalizeNinjaImageUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith('//')) return `https:${raw}`;
  return `https://web.poecdn.com${raw.startsWith('/') ? '' : '/'}${raw}`;
}

/** Normalize a poe.ninja icon and serve it through the local image proxy. */
function ninjaIconUrl(value: unknown): string | undefined {
  const remote = normalizeNinjaImageUrl(value);
  if (!remote) return undefined;
  return localImageProxyUrl(remote) ?? remote;
}

function normalizeSparkline(raw: unknown): { data: number[]; totalChange?: number } {
  if (!raw || typeof raw !== 'object') return { data: [] };
  const rec = raw as { data?: unknown; totalChange?: unknown };
  const data = Array.isArray(rec.data)
    ? rec.data.map((v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0))
    : [];
  const total = typeof rec.totalChange === 'number' && Number.isFinite(rec.totalChange) ? rec.totalChange : undefined;
  return { data, totalChange: total };
}

export async function fetchNinjaLeagues(gameInput: unknown): Promise<LeagueInfo[]> {
  const game = requireGame(gameInput);
  const { value } = await cache.getOrSet(`ninja:leagues:${game}`, 30 * 60 * 1000, async () => {
    const { data } = await httpJson<Array<{ id: string; name?: string }>>(`${ninjaBase(game)}/leagues`, {}, 'ninja');
    return (Array.isArray(data) ? data : []).map((l) => ({ id: l.id, text: l.name ?? l.id, isPopular: true }));
  });
  return value;
}

function normalizeExchange(game: GameId, league: string, category: string, raw: any, stale: boolean): ExchangeEconomy {
  const core = raw?.core ?? {};
  const metaById = new Map<string, any>();
  // `raw.items` carries names/icons for every traded line; `core.items` only
  // covers the handful of core currencies, so merge both (core wins).
  for (const item of Array.isArray(raw?.items) ? raw.items : []) {
    if (item?.id) metaById.set(String(item.id), item);
  }
  for (const item of core.items ?? []) {
    if (item?.id) metaById.set(String(item.id), { ...(metaById.get(String(item.id)) ?? {}), ...item });
  }
  const items: ExchangeItem[] = [];
  for (const line of raw?.lines ?? []) {
    const id = String(line?.id ?? '');
    if (!id) continue;
    const meta = metaById.get(id) ?? {};
    const spark = normalizeSparkline(line?.sparkline);
    const changePercent = spark.totalChange ?? (spark.data.length ? spark.data[spark.data.length - 1] : 0);
    items.push({
      id,
      name: String(meta.name ?? id.replace(/-/g, ' ')),
      icon: ninjaIconUrl(meta.image),
      category: typeof meta.category === 'string' ? meta.category : undefined,
      detailsId: typeof meta.detailsId === 'string' ? meta.detailsId : undefined,
      primaryValue: asNumber(line?.primaryValue),
      volumePrimaryValue: asNumber(line?.volumePrimaryValue),
      maxVolumeCurrency: line?.maxVolumeCurrency ? String(line.maxVolumeCurrency) : undefined,
      maxVolumeRate: line?.maxVolumeRate != null ? asNumber(line.maxVolumeRate) : undefined,
      sparkline: spark.data,
      changePercent,
    });
  }
  items.sort((a, b) => b.volumePrimaryValue - a.volumePrimaryValue || b.primaryValue - a.primaryValue);
  return {
    kind: 'exchange',
    game,
    league,
    category,
    primary: String(core.primary ?? (game === 'poe1' ? 'chaos' : 'divine')),
    secondary: String(core.secondary ?? (game === 'poe1' ? 'divine' : 'chaos')),
    rates: Object.fromEntries(Object.entries(core.rates ?? {}).map(([k, v]) => [k, asNumber(v)])),
    items,
    fetchedAt: Date.now(),
    stale,
  };
}

function normalizeItems(game: GameId, league: string, category: string, raw: any, stale: boolean): ItemOverview {
  const items: NormalizedUnique[] = [];
  for (const line of raw?.lines ?? []) {
    const name = String(line?.name ?? '');
    if (!name) continue;
    const spark = normalizeSparkline(line?.sparkLine ?? line?.sparkline);
    const primaryValue = asNumber(game === 'poe1' ? line?.chaosValue : (line?.primaryValue ?? line?.chaosValue));
    if (primaryValue <= 0) continue;
    items.push({
      id: String(line?.id ?? line?.detailsId ?? name),
      name,
      baseType: line?.baseType ? String(line.baseType) : undefined,
      variant: line?.variant ? String(line.variant) : undefined,
      icon: ninjaIconUrl(line?.icon),
      primaryValue,
      listingCount: line?.listingCount != null ? asNumber(line.listingCount) : undefined,
      corrupted: Boolean(line?.corrupted),
      changePercent: spark.totalChange ?? (spark.data.length ? spark.data[spark.data.length - 1] : 0),
      sparkline: spark.data,
      detailsId: line?.detailsId ? String(line.detailsId) : undefined,
      category: line?.category ? String(line.category) : undefined,
    });
  }
  items.sort((a, b) => b.primaryValue - a.primaryValue);
  return {
    kind: 'items',
    game,
    league,
    category,
    items,
    fetchedAt: Date.now(),
    stale,
  };
}

export async function fetchEconomyOverview(
  gameInput: unknown,
  leagueInput: unknown,
  categoryInput: unknown,
  force = false,
): Promise<EconomyOverview> {
  const game = requireGame(gameInput);
  const league = requireLeague(leagueInput);
  const category = String(categoryInput ?? 'Currency');
  const meta = NINJA_CATEGORIES[game].find((c) => c.id === category);
  if (!meta) throw new UpstreamError(`Unknown economy category "${category}" for ${game}.`, 400);
  const kind = meta.group === 'Exchange' ? 'exchange' : 'item';
  const key = `ninja:${kind}:${game}:${league}:${category}`;
  const { value, stale } = await cache.getOrSet(
    key,
    5 * 60 * 1000,
    async () => {
      const path =
        kind === 'exchange'
          ? `exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(category)}`
          : `stash/current/item/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(category)}`;
      const { data } = await httpJson<any>(`${ninjaBase(game)}/${path}`, {}, 'ninja');
      return kind === 'exchange'
        ? normalizeExchange(game, league, category, data, false)
        : normalizeItems(game, league, category, data, false);
    },
    { staleMs: 30 * 60 * 1000, force, allowStaleOnError: true },
  );
  return { ...value, stale: Boolean(stale) };
}

/** Currency overview used for conversions. Cached separately by category "Currency". */
export async function fetchCurrencyOverview(game: GameId, league: string): Promise<ExchangeEconomy> {
  const overview = await fetchEconomyOverview(game, league, 'Currency');
  if (overview.kind !== 'exchange') throw new UpstreamError('Currency overview unavailable.', 502);
  return overview;
}
