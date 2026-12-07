import type { CacheDriver, CacheSetOptions } from './types';

export interface CacheManagerOptions {
  primary: CacheDriver;
  fallback: CacheDriver;
  /** Default TTL in seconds (default 3600). */
  defaultTtl?: number;
}

/**
 * Cache facade for the CMS fetchers and the webhook:
 *  - every `set()` also writes a last-known-good fallback copy (no TTL), so a
 *    CMS outage serves stale content instead of an empty page;
 *  - `getWithFallback()`: primary hit, else the fetcher, else the fallback;
 *  - `invalidate(tag)` drops tagged primary entries and keeps the fallback.
 */
export class CacheManager {
  private readonly primary: CacheDriver;
  private readonly fallback: CacheDriver;
  private readonly defaultTtl: number;

  constructor(options: CacheManagerOptions) {
    this.primary = options.primary;
    this.fallback = options.fallback;
    this.defaultTtl = options.defaultTtl ?? 3600;
  }

  get<T>(key: string): Promise<T | null> {
    return this.primary.get<T>(key);
  }

  getFallback<T>(key: string): Promise<T | null> {
    return this.fallback.get<T>(key);
  }

  /** The fetcher returns `null` to signal failure; it must not throw. */
  async getWithFallback<T>(
    key: string,
    fetcher: () => Promise<T | null>,
    options: CacheSetOptions = {},
  ): Promise<T | null> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;
    const fresh = await fetcher();
    if (fresh !== null) {
      await this.set(key, fresh, options);
      return fresh;
    }
    return this.getFallback<T>(key);
  }

  /** Write the primary (TTL + tags) and the fallback (no TTL, no tags). */
  async set<T>(
    key: string,
    data: T,
    options: CacheSetOptions = {},
  ): Promise<void> {
    await this.primary.set(key, data, {
      ttl: options.ttl ?? this.defaultTtl,
      tags: options.tags,
    });
    await this.fallback.set(key, data);
  }

  /** Remove a key from the primary cache; the fallback is kept. */
  delete(key: string): Promise<void> {
    return this.primary.delete(key);
  }

  /** Drop every primary entry tagged `tag`; the fallback is kept. */
  invalidate(tag: string): Promise<void> {
    return this.primary.deleteByTag(tag);
  }
}
