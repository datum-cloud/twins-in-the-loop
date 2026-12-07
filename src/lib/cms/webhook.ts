import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The Payload CMS webhook. The sender is `src/hooks/notifyDatumNet.ts` in
 * datum.net-payload; it signs every request:
 *
 *   X-Datum-Timestamp: <unix seconds>
 *   X-Datum-Signature: sha256=<hex HMAC-SHA256(secret, "<timestamp>.<raw body>")>
 *
 * Requests older (or newer) than five minutes are rejected, so a captured
 * request cannot be replayed later.
 */
export const WEBHOOK_MAX_SKEW_SECONDS = 300;

export const WEBHOOK_EVENTS = [
  'document.created',
  'document.updated',
  'document.deleted',
  'document.unpublished',
] as const;
export type CmsWebhookEventName = (typeof WEBHOOK_EVENTS)[number];

export interface CmsWebhookEvent {
  event: CmsWebhookEventName;
  /** Payload collection slug, e.g. `twins-posts` or `topics`. */
  collection: string;
  id: number | string;
  slug: string | null;
}

/** Collections this site caches. Other collections are acknowledged and ignored. */
export const SITE_COLLECTIONS = new Set(['twins-posts', 'topics']);

export function verifyCmsWebhook(
  rawBody: string,
  headers: Pick<Headers, 'get'>,
  secret: string,
  nowMs: number = Date.now(),
): boolean {
  const timestamp = headers.get('x-datum-timestamp');
  const signature = headers.get('x-datum-signature');
  if (!timestamp || !signature || !/^\d+$/.test(timestamp)) return false;

  if (Math.abs(nowMs / 1000 - Number(timestamp)) > WEBHOOK_MAX_SKEW_SECONDS) {
    return false;
  }

  const expected = `sha256=${createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')}`;
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The JSON body as an event, or `null` when it is not a valid one. */
export function parseCmsWebhookEvent(rawBody: string): CmsWebhookEvent | null {
  let value: unknown;
  try {
    value = JSON.parse(rawBody);
  } catch {
    return null;
  }
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;

  const { event, collection, id, slug } = body;
  if (!(WEBHOOK_EVENTS as readonly unknown[]).includes(event)) return null;
  if (typeof collection !== 'string' || !collection) return null;
  if (typeof id !== 'number' && typeof id !== 'string') return null;
  if (slug != null && typeof slug !== 'string') return null;

  return {
    event: event as CmsWebhookEventName,
    collection,
    id,
    slug: slug || null,
  };
}
