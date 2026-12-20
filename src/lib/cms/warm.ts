import type { CmsWebhookEvent } from './webhook';

/** Events meaning "this entry no longer exists": drop its fallback copy too. */
const GONE_EVENTS = new Set(['document.deleted', 'document.unpublished']);

export interface DropCachedContentIo {
  deleteKey: (key: string) => Promise<void>;
  deleteFallback: (key: string) => Promise<void>;
  listKeys: readonly string[];
  postKey: (slug: string) => string;
}

/**
 * Drop cached CMS entries after tag invalidation. Do not write them back in
 * this request: Vercel `expireTag` is eventually consistent and can expire or
 * hide a `set` from the same webhook invocation, so the next read keeps the
 * previous body until the 24h TTL. The following page request misses and
 * fills the cache from the CMS.
 *
 * A topic event only drops the lists: its slug is a topic, not a post.
 */
export async function dropCachedContent(
  event: CmsWebhookEvent,
  io: DropCachedContentIo,
): Promise<void> {
  const slugKey =
    event.collection === 'twins-posts' && event.slug
      ? io.postKey(event.slug)
      : undefined;
  const keys = slugKey ? [...io.listKeys, slugKey] : [...io.listKeys];
  await Promise.all(keys.map((key) => io.deleteKey(key)));

  if (!slugKey || !GONE_EVENTS.has(event.event)) return;
  await io.deleteFallback(slugKey);
}
