import { CacheManager } from './cache/manager';
import { MemoryCacheDriver } from './cache/memory';
import { VercelRuntimeCacheDriver } from './cache/vercel';
import { purgeCmsCaches } from './purge';

/**
 * Every entry is tagged `twins-posts`. Topics share the tag because renaming a
 * topic changes the chips rendered on every post that references it.
 */
export const POSTS_TAG = 'twins-posts';
export const POSTS_LIST_KEY = 'twins-posts-list';
export const TOPICS_LIST_KEY = 'twins-topics-list';
export const POST_KEY_PREFIX = 'twins-post-';

export const postKey = (slug: string) => `${POST_KEY_PREFIX}${slug}`;
export const postTag = (slug: string) => `twins-post:${slug}`;

const fallbackDriver = new MemoryCacheDriver();

export const cache = new CacheManager({
  // A new namespace (it was `twins-strapi`), so entries cached from Strapi,
  // with another shape and media host, are never served after the switch.
  primary: new VercelRuntimeCacheDriver('twins-cms'),
  fallback: fallbackDriver,
  // Safe to keep long because the webhook invalidates on publish; this only
  // matters if a webhook delivery is ever missed.
  defaultTtl: 60 * 60 * 24,
});

/**
 * Fallback entries deliberately outlive their TTL so a CMS outage can't take
 * the site down. A delete or unpublish webhook is the one authoritative signal
 * that content is really gone rather than unreachable, so it's the only thing
 * allowed to drop a fallback entry.
 */
export async function deleteFallback(key: string): Promise<void> {
  await fallbackDriver.delete(key);
}

/** Expire the collection tag and drop every fallback entry. */
export async function purgeCmsCache(): Promise<void> {
  await purgeCmsCaches(
    {
      invalidate: (tag) => cache.invalidate(tag),
      clearFallback: () => fallbackDriver.clear(),
    },
    POSTS_TAG,
  );
}
