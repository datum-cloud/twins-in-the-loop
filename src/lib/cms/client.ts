import { cache } from './cache';
import { cmsApiKey, cmsOrigin, cmsTimeoutMs } from './env';

export type QueryValue = string | number | boolean;
export type Query = Record<string, QueryValue | readonly QueryValue[]>;

/** Payload list response (`find`). */
interface PayloadList<T> {
  docs: T[];
  hasNextPage: boolean;
}

export interface CacheOptions {
  key: string;
  tags: string[];
}

/** `origin` always hits the CMS and never returns last-known-good fallback. */
export type CollectionRead = 'cache' | 'origin';

/** Query string in Payload's bracket syntax; arrays repeat the key. */
export function buildQuery(query: Query): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      params.append(key, String(item));
    }
  }
  return params.toString();
}

/** `select[a]=true&select[b]=true` style fields for `select` and `populate`. */
export function fieldsQuery(prefix: string, fields: readonly string[]): Query {
  return Object.fromEntries(
    fields.map((field) => [`${prefix}[${field}]`, true]),
  );
}

/**
 * GET one page from the Payload REST API with the read-only API key.
 * Resolves to `null` on any transport or HTTP failure, never throws; the key
 * is never logged.
 */
async function payloadGet<T>(path: string, query: Query): Promise<T | null> {
  const apiKey = cmsApiKey();
  if (!apiKey) {
    console.error('[cms] PAYLOAD_API_KEY is not configured');
    return null;
  }

  const url = `${cmsOrigin()}${path}?${buildQuery(query)}`;
  try {
    const response = await fetch(url, {
      headers: {
        Authorization: `api-clients API-Key ${apiKey}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(cmsTimeoutMs()),
    });
    if (!response.ok) {
      console.error(`[cms] GET ${path} failed with HTTP ${response.status}`);
      return null;
    }
    return (await response.json()) as T;
  } catch (error) {
    // `fetch failed` hides the real reason in `cause` (ENOTFOUND, ETIMEDOUT...).
    const cause =
      error instanceof Error
        ? (error.cause as { code?: string; message?: string } | undefined)
        : undefined;
    console.error(
      `[cms] GET ${path} failed:`,
      error instanceof Error ? error.message : error,
      cause?.code ?? cause?.message ?? '',
    );
    return null;
  }
}

/**
 * Every page of a collection query. `null` when any page fails: a partial
 * list must never overwrite a good cache entry.
 */
async function payloadGetAll<T>(
  path: string,
  query: Query,
): Promise<T[] | null> {
  const docs: T[] = [];
  for (let page = 1; page <= 50; page += 1) {
    const result = await payloadGet<PayloadList<T>>(path, {
      ...query,
      limit: 100,
      page,
    });
    if (!result || !Array.isArray(result.docs)) return null;
    docs.push(...result.docs);
    if (!result.hasNextPage) return docs;
  }
  return null;
}

/**
 * Fetch a collection through the runtime cache.
 *
 * The fetcher resolves to `null` rather than throwing: `getWithFallback` only
 * reads the last-known-good copy when it sees `null`, so a thrown error would
 * skip the fallback and surface as an empty list.
 */
export async function fetchCollection<T>(
  collection: string,
  query: Query,
  cacheOptions: CacheOptions,
  read: CollectionRead = 'cache',
): Promise<T[] | null> {
  const fetcher = () => payloadGetAll<T>(`/api/${collection}`, query);

  switch (read) {
    case 'origin': {
      const fresh = await fetcher();
      if (fresh !== null) {
        // Tag expiry is eventually consistent and can fail without throwing.
        // A still-fresh list then keeps a renamed slug until the 24h TTL.
        // Delete the key first so this write replaces it.
        await cache.delete(cacheOptions.key);
        await cache.set(cacheOptions.key, fresh, { tags: cacheOptions.tags });
      }
      return fresh;
    }
    case 'cache':
      return cache.getWithFallback<T[]>(cacheOptions.key, fetcher, {
        tags: cacheOptions.tags,
      });
    default: {
      const exhaustive: never = read;
      return exhaustive;
    }
  }
}
