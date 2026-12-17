import { timingSafeEqual } from 'node:crypto';

import type { APIRoute } from 'astro';

import { POSTS_TAG, purgeCmsCache } from '../../lib/cms/cache';
import { cmsWebhookSecret } from '../../lib/cms/env';

export const prerender = false;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function providedSecret(request: Request): string | null {
  const match = /^Bearer\s+(.+)$/i.exec(
    request.headers.get('authorization') ?? '',
  );
  return match?.[1]?.trim() || null;
}

function secretsMatch(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf-8');
  const b = Buffer.from(expected, 'utf-8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Manual purge (`npm run cache:clear`): expires the tag and drops every
 * fallback copy. Authorised with `Authorization: Bearer <webhook secret>`;
 * open on the dev server.
 */
export const POST: APIRoute = async ({ request }) => {
  if (!import.meta.env.DEV) {
    const secret = cmsWebhookSecret();
    if (!secret) {
      console.error('[cms-cache] PAYLOAD_WEBHOOK_SECRET is not set; rejecting');
      return json(503, { ok: false, error: 'Webhook secret not configured' });
    }
    const provided = providedSecret(request);
    if (!provided || !secretsMatch(provided, secret)) {
      return json(401, { ok: false, error: 'Unauthorized' });
    }
  }

  try {
    await purgeCmsCache();
  } catch (error) {
    console.error('[cms-cache] purge failed:', error);
    return json(500, { ok: false, error: 'Internal server error' });
  }

  return json(200, { ok: true, purged: [POSTS_TAG] });
};
