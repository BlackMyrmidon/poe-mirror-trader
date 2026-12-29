import { NINJA_CATEGORIES } from '../core/constants';
import { findExchangeMatch } from '../core/format';
import type { ExchangeItem, ExchangeOverview, GameId } from '../core/types';
import { api } from './api';

export interface CurrencyLookupInput {
  game: GameId;
  baseType: string;
  name?: string;
}

export interface ExchangeLookupResult {
  overview: ExchangeOverview;
  item: ExchangeItem;
  category: string;
}

/**
 * Exchange category ids to try for a stackable currency item, most likely
 * first. poe.ninja splits currency-like items across several exchange
 * categories (Essences, Runes, Fragments, Omens, ...); the core Currency
 * overview only contains orbs/scrolls, so an Essence needs the Essences feed.
 */
export function exchangeCategoryCandidates(game: GameId, itemName: string): string[] {
  const raw = itemName.toLowerCase();
  const guesses: string[] = [];
  const add = (pattern: RegExp, ...ids: string[]) => {
    if (pattern.test(raw)) {
      for (const id of ids) if (!guesses.includes(id)) guesses.push(id);
    }
  };
  if (game === 'poe2') {
    add(/\bessences?\b/, 'Essences');
    add(/\blineage\b/, 'LineageSupportGems');
    add(/\buncut\b.*\bgems?\b/, 'UncutGems');
    add(/\bsoul cores?\b/, 'SoulCores');
    add(/\brunes?\b/, 'Runes');
    add(/\bomens?\b/, 'Ritual');
    add(/\bcatalysts?\b/, 'Breach');
    add(/\b(distilled|liquid emotion)\b/, 'Delirium');
    add(/\b(abyssal|bone)\b/, 'Abyss');
    add(/\bidols?\b/, 'Idols');
    add(/\bverisium\b/, 'Verisium');
    add(/\b(forgemark|bloodmark)\b/, 'Forgemarks');
    add(/\b(fragment|splinter|shard)\b/, 'Fragments');
    add(/\b(expedition|logbook)\b/, 'Expedition');
  } else {
    add(/\bessences?\b/, 'Essence');
    add(/\bfragments?\b/, 'Fragment');
    add(/\bscarab/, 'Scarab');
    add(/\boils?\b/, 'Oil');
    add(/\bfossils?\b/, 'Fossil');
    add(/\bresonators?\b/, 'Resonator');
    add(/\bdelirium orbs?\b/, 'DeliriumOrb');
    add(/\bomens?\b/, 'Omen');
    add(/\btattoos?\b/, 'Tattoo');
    add(/\bartifacts?\b/, 'Artifact');
  }
  guesses.push('Currency');
  for (const category of NINJA_CATEGORIES[game]) {
    if (category.group === 'Exchange' && !guesses.includes(category.id)) guesses.push(category.id);
  }
  return guesses;
}

function toOverview(data: Extract<Awaited<ReturnType<typeof api.economy>>, { kind: 'exchange' }>): ExchangeOverview {
  return {
    game: data.game,
    league: data.league,
    primary: data.primary,
    secondary: data.secondary,
    rates: data.rates,
    items: data.items,
    fetchedAt: data.fetchedAt,
    stale: data.stale,
  };
}

function matchIn(overview: ExchangeOverview, input: CurrencyLookupInput): ExchangeItem | undefined {
  return (
    findExchangeMatch(overview, input.baseType) ??
    (input.name && input.name !== input.baseType ? findExchangeMatch(overview, input.name) : undefined)
  );
}

/**
 * Find the poe.ninja exchange entry for a currency-like item, checking the
 * already-loaded Currency overview first and then the relevant exchange
 * category feed (for example Perfect Essence of Battle -> Essences).
 */
export async function findExchangeForItem(
  input: CurrencyLookupInput,
  league: string,
  knownOverview?: ExchangeOverview | null,
): Promise<ExchangeLookupResult | null> {
  if (knownOverview && knownOverview.game === input.game) {
    const hit = matchIn(knownOverview, input);
    if (hit) return { overview: knownOverview, item: hit, category: 'Currency' };
  }
  for (const category of exchangeCategoryCandidates(input.game, `${input.name ?? ''} ${input.baseType}`)) {
    if (
      category === 'Currency' &&
      knownOverview &&
      knownOverview.game === input.game &&
      knownOverview.league === league
    ) {
      continue;
    }
    try {
      const data = await api.economy(input.game, league, category);
      if (data.kind !== 'exchange') continue;
      const overview = toOverview(data);
      const hit = matchIn(overview, input);
      if (hit) return { overview, item: hit, category };
    } catch {
      // Category fetch failed or not available; try the next feed.
    }
  }
  return null;
}
