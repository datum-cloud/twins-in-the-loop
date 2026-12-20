import type { APIRoute } from 'astro';

import {
  POSTS_LIST_KEY,
  POSTS_TAG,
  TOPICS_LIST_KEY,
  cache,
  deleteFallback,
  postKey,
} from '../../lib/cms/cache';
import { cmsWebhookSecret } from '../../lib/cms/env';
import { dropCachedContent } from '../../lib/cms/warm';
import {
  SITE_COLLECTIONS,
  parseCmsWebhookEvent,
  verifyCmsWebhook,
} from '../../lib/cms/webhook';

export const prerender = false;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Browsers and uptime checks probe the URL with GET/HEAD; only POST purges. */
export const HEAD: APIRoute = () => new Response(null, { status: 204 });

export const GET: APIRoute = () => json(200, { ok: true, methods: ['POST'] });

/**
 * Payload CMS -> cache invalidation. The CMS calls this after a twins post or
 * topic is published, changed, unpublished or deleted.
 */
export const POST: APIRoute = async ({ request }) => {
  // Fail closed: without a secret anyone could purge the cache.
  const secret = cmsWebhookSecret();
  if (!secret) {
    console.error('[webhook] PAYLOAD_WEBHOOK_SECRET is not set; rejecting');
    return json(503, { ok: false, error: 'Webhook secret not configured' });
  }

  // Read once: the request stream is single-use, and the signature covers
  // the exact bytes.
  const rawBody = await request.text();
  if (!verifyCmsWebhook(rawBody, request.headers, secret)) {
    return json(401, { ok: false, error: 'Invalid signature' });
  }

  const event = parseCmsWebhookEvent(rawBody);
  if (!event) return json(400, { ok: false, error: 'Invalid payload' });

  if (!SITE_COLLECTIONS.has(event.collection)) {
    return json(200, { ok: true, ignored: event.collection });
  }

  try {
    await cache.invalidate(POSTS_TAG);
    await dropCachedContent(event, {
      deleteKey: (key) => cache.delete(key),
      deleteFallback,
      listKeys: [POSTS_LIST_KEY, TOPICS_LIST_KEY],
      postKey,
    });
  } catch (error) {
    console.error('[webhook] cache invalidation failed:', error);
    // 5xx makes the CMS retry once.
    return json(500, { ok: false, error: 'Internal server error' });
  }

  console.info(
    `[webhook] ${event.event} ${event.collection}/${event.slug ?? event.id}`,
  );
  return json(200, { ok: true, tags: [POSTS_TAG] });
};
