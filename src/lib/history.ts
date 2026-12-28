import { useEffect, useState } from 'react';
import type { GameId, ListingAge, ListingType, ProfileId, Rarity } from '../core/types';
import { readStored, writeStored } from './storage';

const STORAGE_KEY = 'priceCheck.history';
const HISTORY_EVENT = 'poe-mirror-trader:price-history-changed';
const HISTORY_LIMIT = 300;
const CONSOLIDATE_WINDOW_MS = 2 * 60 * 1000;

export interface PriceCheckHistoryEntry {
  id: string;
  /** Stable key for the same item in the same game + league. */
  signature: string;
  at: number;
  game: GameId;
  league: string;
  rawText: string;
  name: string;
  baseType: string;
  rarity: Rarity;
  icon?: string;
  itemLevel?: number;
  stackSize?: number;
  profile: ProfileId;
  listingType: ListingType;
  listingAge: ListingAge;
  priceMin?: number;
  priceMax?: number;
  priceCurrency?: string;
  displayCurrency: string;
  primaryCurrency?: string;
  estimatePrimary?: number | null;
  estimateLowPrimary?: number | null;
  estimateHighPrimary?: number | null;
  estimateDisplay?: number | null;
  estimateLowDisplay?: number | null;
  estimateHighDisplay?: number | null;
  reliability?: string;
  sampleSize?: number;
  totalListings?: number | null;
  starred?: boolean;
}

export type NewPriceCheckHistoryEntry = Omit<PriceCheckHistoryEntry, 'id' | 'signature' | 'at' | 'starred'> & {
  at?: number;
};

function hashText(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function historySignature(game: GameId, league: string, rawText: string): string {
  return `${game}:${league.trim().toLowerCase()}:${hashText(rawText)}`;
}

function normalizeEntries(raw: unknown): PriceCheckHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (entry): entry is PriceCheckHistoryEntry =>
      Boolean(entry) &&
      typeof entry === 'object' &&
      typeof (entry as PriceCheckHistoryEntry).id === 'string' &&
      typeof (entry as PriceCheckHistoryEntry).rawText === 'string' &&
      typeof (entry as PriceCheckHistoryEntry).signature === 'string',
  );
}

function trimHistory(entries: PriceCheckHistoryEntry[]): PriceCheckHistoryEntry[] {
  if (entries.length <= HISTORY_LIMIT) return entries;
  const kept = [...entries];
  // Entries are newest-first; drop the oldest unstarred entries before any starred ones.
  for (let i = kept.length - 1; i >= 0 && kept.length > HISTORY_LIMIT; i--) {
    if (!kept[i].starred) kept.splice(i, 1);
  }
  while (kept.length > HISTORY_LIMIT) kept.pop();
  return kept;
}

function notifyHistoryChanged(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(HISTORY_EVENT));
}

export function loadPriceHistory(): PriceCheckHistoryEntry[] {
  return normalizeEntries(readStored<unknown>(STORAGE_KEY, []));
}

export function savePriceHistory(entries: PriceCheckHistoryEntry[]): void {
  writeStored(STORAGE_KEY, trimHistory(entries));
  notifyHistoryChanged();
}

/**
 * Save one price check. Rapid searches for the same item (for example changing
 * the seller mode, age filter or derived threshold right after a check) update
 * the existing entry instead of filling the history with duplicates. A check
 * after the consolidation window - or an explicit Re-check - adds a new snapshot.
 */
export function recordPriceHistory(
  entry: NewPriceCheckHistoryEntry,
  opts?: { consolidate?: boolean },
): PriceCheckHistoryEntry {
  const entries = loadPriceHistory();
  const at = entry.at ?? Date.now();
  const signature = historySignature(entry.game, entry.league, entry.rawText);
  const previousSame = entries.find((existing) => existing.signature === signature);
  const starred = entries.some((existing) => existing.signature === signature && existing.starred);
  const base: PriceCheckHistoryEntry = {
    ...entry,
    at,
    signature,
    starred,
    id: `h-${at}-${Math.random().toString(36).slice(2, 7)}`,
  };

  let recorded: PriceCheckHistoryEntry;
  let next: PriceCheckHistoryEntry[];
  if (opts?.consolidate !== false && previousSame && at - previousSame.at <= CONSOLIDATE_WINDOW_MS) {
    recorded = { ...previousSame, ...base, id: previousSame.id, starred: previousSame.starred || starred };
    next = [recorded, ...entries.filter((existing) => existing.id !== previousSame.id)];
  } else {
    recorded = base;
    next = [recorded, ...entries];
  }
  savePriceHistory(next);
  return recorded;
}

/** Starring an item applies to all its saved snapshots and carries over to new checks. */
export function togglePriceHistoryStar(id: string): PriceCheckHistoryEntry[] {
  const entries = loadPriceHistory();
  const target = entries.find((entry) => entry.id === id);
  if (!target) return entries;
  const starred = !target.starred;
  const next = entries.map((entry) => (entry.signature === target.signature ? { ...entry, starred } : entry));
  savePriceHistory(next);
  return next;
}

export function removePriceHistoryEntry(id: string): PriceCheckHistoryEntry[] {
  const next = loadPriceHistory().filter((entry) => entry.id !== id);
  savePriceHistory(next);
  return next;
}

export function clearPriceHistory(): void {
  savePriceHistory([]);
}

export function usePriceHistory(): PriceCheckHistoryEntry[] {
  const [entries, setEntries] = useState<PriceCheckHistoryEntry[]>(() => loadPriceHistory());
  useEffect(() => {
    const refresh = () => setEntries(loadPriceHistory());
    window.addEventListener(HISTORY_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(HISTORY_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  return entries;
}
