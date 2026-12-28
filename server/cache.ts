interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
  createdAt: number;
}

export class MemoryCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inflight = new Map<string, Promise<unknown>>();

  get<T>(key: string): { value: T; stale: boolean } | undefined {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;
    if (!entry) return undefined;
    const now = Date.now();
    if (now < entry.expiresAt) return { value: entry.value, stale: false };
    if (now < entry.staleUntil) return { value: entry.value, stale: true };
    this.store.delete(key);
    return undefined;
  }

  set<T>(key: string, value: T, ttlMs: number, staleMs = ttlMs * 4): void {
    const now = Date.now();
    this.store.set(key, {
      value,
      createdAt: now,
      expiresAt: now + ttlMs,
      staleUntil: now + ttlMs + staleMs,
    });
    // Keep the cache bounded.
    if (this.store.size > 400) {
      const oldest = [...this.store.entries()].sort((a, b) => a[1].createdAt - b[1].createdAt).slice(0, 100);
      for (const [k] of oldest) this.store.delete(k);
    }
  }

  delete(key: string): void {
    this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }

  get size(): number {
    return this.store.size;
  }

  async getOrSet<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
    opts?: { staleMs?: number; force?: boolean; allowStaleOnError?: boolean },
  ): Promise<{ value: T; stale: boolean; cached: boolean }> {
    if (!opts?.force) {
      const hit = this.get<T>(key);
      if (hit && !hit.stale) return { value: hit.value, stale: false, cached: true };
    }
    const existing = this.inflight.get(key) as Promise<T> | undefined;
    if (existing) {
      try {
        return { value: await existing, stale: false, cached: true };
      } catch {
        // Fall through to a fresh attempt below.
      }
    }
    const promise = loader();
    this.inflight.set(key, promise);
    try {
      const value = await promise;
      this.set(key, value, ttlMs, opts?.staleMs);
      return { value, stale: false, cached: false };
    } catch (error) {
      if (opts?.allowStaleOnError !== false) {
        const stale = this.get<T>(key);
        if (stale) return { value: stale.value, stale: true, cached: true };
      }
      throw error;
    } finally {
      this.inflight.delete(key);
    }
  }
}

export const cache = new MemoryCache();
