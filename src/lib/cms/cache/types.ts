/**
 * Cache driver contract. Drivers only store data; the last-known-good
 * fallback copy lives in `CacheManager` (./manager.ts).
 */
export interface CacheSetOptions {
  /** Time-to-live in **seconds**. Omit for no expiry. */
  ttl?: number;
  /** Tags associated with the key, used by `deleteByTag`. */
  tags?: string[];
}

export interface CacheDriver {
  /** The cached value, or `null` when missing or expired. */
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, data: T, options?: CacheSetOptions): Promise<void>;
  delete(key: string): Promise<void>;
  deleteByTag(tag: string): Promise<void>;
  /** Remove every key this driver holds (a no-op where unsupported). */
  clear(): Promise<void>;
}
