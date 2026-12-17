import { type RuntimeCache, getCache } from '@vercel/functions';

import type { CacheDriver, CacheSetOptions } from './types';

/**
 * Vercel Runtime Cache as a `CacheDriver`.
 *
 * Runtime Cache is a per-region KV shared across concurrent function instances
 * and persistent across deploys, unlike a `/tmp` file cache which is private to
 * one instance and reset on every cold start. Outside Vercel (local dev, the
 * Datum Compute container) `getCache` falls back to an in-memory store.
 *
 * It has no bulk flush, so `clear()` is a no-op: invalidation is always by tag,
 * via the Payload webhook.
 */
export class VercelRuntimeCacheDriver implements CacheDriver {
  private readonly cache: RuntimeCache;

  constructor(namespace: string) {
    this.cache = getCache({ namespace });
  }

  async get<T>(key: string): Promise<T | null> {
    return ((await this.cache.get(key)) ?? null) as T | null;
  }

  async set<T>(
    key: string,
    data: T,
    options: CacheSetOptions = {},
  ): Promise<void> {
    await this.cache.set(key, data, { ttl: options.ttl, tags: options.tags });
  }

  async delete(key: string): Promise<void> {
    await this.cache.delete(key);
  }

  async deleteByTag(tag: string): Promise<void> {
    await this.cache.expireTag(tag);
  }

  async clear(): Promise<void> {}
}
