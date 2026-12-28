import type { GameId, TrackedStashItem } from '../core/types';
import { readStored, writeStored } from './storage';

const STASH_KEY = 'stash.items';

function uid(): string {
  try {
    return `stash_${crypto.randomUUID().slice(0, 10)}`;
  } catch {
    return `stash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}

function notify(): void {
  try {
    window.dispatchEvent(new CustomEvent('exile-trader:stash-changed'));
  } catch {
    // ignore
  }
}

export function loadTrackedItems(): TrackedStashItem[] {
  const items = readStored<TrackedStashItem[]>(STASH_KEY, []);
  return Array.isArray(items) ? items : [];
}

export function saveTrackedItems(items: TrackedStashItem[]): void {
  writeStored(STASH_KEY, items.slice(0, 1200));
  notify();
}

/** Merge identical price-checked items into one stack-like row. */
export function addTrackedStashItem(item: Omit<TrackedStashItem, 'id' | 'addedAt'>): TrackedStashItem {
  const items = loadTrackedItems();
  const existing = items.find(
    (it) =>
      it.game === item.game &&
      it.league === item.league &&
      it.name === item.name &&
      it.rarity === item.rarity &&
      it.source === item.source &&
      Math.abs(it.unitValuePrimary - item.unitValuePrimary) <=
        Math.max(0.0001, it.unitValuePrimary * 0.002),
  );
  if (existing) {
    const updated: TrackedStashItem = {
      ...existing,
      quantity: existing.quantity + item.quantity,
      unitValuePrimary: item.unitValuePrimary,
      icon: existing.icon ?? item.icon,
    };
    saveTrackedItems(items.map((it) => (it.id === existing.id ? updated : it)));
    return updated;
  }
  const next: TrackedStashItem = { ...item, id: uid(), addedAt: Date.now() };
  saveTrackedItems([next, ...items]);
  return next;
}

export function removeTrackedItem(id: string): void {
  saveTrackedItems(loadTrackedItems().filter((it) => it.id !== id));
}

export function replaceStashForTab(
  game: GameId,
  league: string,
  tab: string,
  items: Array<Omit<TrackedStashItem, 'id' | 'addedAt' | 'game' | 'league' | 'tab'>>,
): void {
  const existing = loadTrackedItems().filter(
    (it) => !(it.game === game && it.league === league && it.tab === tab && it.source === 'poe1-api'),
  );
  const now = Date.now();
  const added: TrackedStashItem[] = items.map((it, idx) => ({
    ...it,
    id: `poe1_${tab}_${now}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    game,
    league,
    tab,
    addedAt: now,
  }));
  saveTrackedItems([...added, ...existing]);
}

export function clearTrackedItems(): void {
  saveTrackedItems([]);
}

export { STASH_KEY };
