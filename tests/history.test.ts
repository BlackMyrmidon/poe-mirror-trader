import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearPriceHistory,
  loadPriceHistory,
  recordPriceHistory,
  removePriceHistoryEntry,
  togglePriceHistoryStar,
  type NewPriceCheckHistoryEntry,
} from '../src/lib/history';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string) {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  clear() {
    this.map.clear();
  }
  key(index: number) {
    return [...this.map.keys()][index] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

let storage: MemoryStorage;

const baseEntry: NewPriceCheckHistoryEntry = {
  game: 'poe2',
  league: 'Test League',
  rawText: 'Item Class: Rings\nRarity: Rare\nDoom Loop\nSapphire Ring',
  name: 'Doom Loop',
  baseType: 'Sapphire Ring',
  rarity: 'rare',
  profile: 'quick',
  listingType: 'available',
  listingAge: '12hours',
  displayCurrency: 'divine',
  primaryCurrency: 'divine',
  estimatePrimary: 2,
  estimateDisplay: 2,
  totalListings: 5,
};

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal(
    'CustomEvent',
    class CustomEvent {
      type: string;
      constructor(type: string) {
        this.type = type;
      }
    },
  );
  vi.stubGlobal('window', {
    localStorage: storage,
    dispatchEvent: vi.fn(),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('price check history', () => {
  it('consolidates rapid searches for the same item and creates snapshots after the window or on force', () => {
    const first = recordPriceHistory({ ...baseEntry, at: 1_000 });
    const updated = recordPriceHistory({ ...baseEntry, estimatePrimary: 2.5, estimateDisplay: 2.5, at: 61_000 });
    expect(loadPriceHistory()).toHaveLength(1);
    expect(updated.id).toBe(first.id);
    expect(updated.estimatePrimary).toBe(2.5);

    const later = recordPriceHistory({ ...baseEntry, estimatePrimary: 3, at: 61_000 + 2 * 60 * 1000 + 1 });
    expect(loadPriceHistory()).toHaveLength(2);
    expect(later.id).not.toBe(first.id);

    const forced = recordPriceHistory({ ...baseEntry, estimatePrimary: 4, at: 70_000 }, { consolidate: false });
    expect(loadPriceHistory()).toHaveLength(3);
    expect(loadPriceHistory()[0].id).toBe(forced.id);
  });

  it('stars every snapshot of an item and carries the star into new checks', () => {
    const first = recordPriceHistory({ ...baseEntry, at: 1_000 });
    recordPriceHistory({ ...baseEntry, at: 30 * 60 * 1000 });
    let entries = togglePriceHistoryStar(first.id);
    expect(entries).toHaveLength(2);
    expect(entries.every((entry) => entry.starred)).toBe(true);

    const next = recordPriceHistory({ ...baseEntry, at: 60 * 60 * 1000 });
    expect(next.starred).toBe(true);

    const unstarred = togglePriceHistoryStar(next.id);
    expect(unstarred.some((entry) => entry.starred)).toBe(false);
  });

  it('persists optional buyout price range fields with a history snapshot', () => {
    recordPriceHistory({
      ...baseEntry,
      priceMin: 1,
      priceMax: 10,
      priceCurrency: 'divine',
      at: 5_000,
    });
    const entries = loadPriceHistory();
    expect(entries[0].priceMin).toBe(1);
    expect(entries[0].priceMax).toBe(10);
    expect(entries[0].priceCurrency).toBe('divine');
  });

  it('removes entries, clears all history and ignores malformed stored data', () => {
    const first = recordPriceHistory({ ...baseEntry, rawText: 'first item', at: 1_000 });
    recordPriceHistory({ ...baseEntry, rawText: 'second item', at: 2_000 });
    expect(removePriceHistoryEntry(first.id)).toHaveLength(1);
    clearPriceHistory();
    expect(loadPriceHistory()).toEqual([]);

    storage.setItem('exileTrader.v1.priceCheck.history', JSON.stringify([{ id: 'broken' }, null, 'nope']));
    expect(loadPriceHistory()).toEqual([]);
  });

  it('caps stored history at 300 entries', () => {
    const seeded = Array.from({ length: 305 }, (_, index) => ({
      ...baseEntry,
      id: `seed-${index}`,
      signature: `seed-signature-${index}`,
      rawText: `item-${index}`,
      at: 1_000 + index,
    }));
    storage.setItem('exileTrader.v1.priceCheck.history', JSON.stringify(seeded));
    const newest = recordPriceHistory({ ...baseEntry, rawText: 'fresh item', at: 99_999 });
    const entries = loadPriceHistory();
    expect(entries).toHaveLength(300);
    expect(entries[0].id).toBe(newest.id);
  });
});
