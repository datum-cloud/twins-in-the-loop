import type { CacheDriver, CacheSetOptions } from './types';

interface Entry {
  data: unknown;
  expiresAt?: number;
  tags: string[];
}

/** In-process cache: the fallback store, and the primary in tests. */
export class MemoryCacheDriver implements CacheDriver {
  private readonly entries = new Map<string, Entry>();

  async get<T>(key: string): Promise<T | null> {
    const entry = this.entries.get(key);
    if (!entry) return null;
    if (entry.expiresAt !== undefined && entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return null;
    }
    return entry.data as T;
  }

  async set<T>(
    key: string,
    data: T,
    options: CacheSetOptions = {},
  ): Promise<void> {
    this.entries.set(key, {
      data,
      expiresAt:
        options.ttl === undefined ? undefined : Date.now() + options.ttl * 1000,
      tags: options.tags ?? [],
    });
  }

  async delete(key: string): Promise<void> {
    this.entries.delete(key);
  }

  async deleteByTag(tag: string): Promise<void> {
    for (const [key, entry] of this.entries) {
      if (entry.tags.includes(tag)) this.entries.delete(key);
    }
  }

  async clear(): Promise<void> {
    this.entries.clear();
  }
}
