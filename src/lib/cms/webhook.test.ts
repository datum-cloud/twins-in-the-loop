import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { parseCmsWebhookEvent, verifyCmsWebhook } from './webhook';

const SECRET = 'test-secret';
const NOW_MS = 1_800_000_000_000;
const NOW = String(NOW_MS / 1000);

function signed(body: string, timestamp = NOW, secret = SECRET) {
  const signature = `sha256=${createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex')}`;
  return new Headers({
    'x-datum-timestamp': timestamp,
    'x-datum-signature': signature,
  });
}

const body = JSON.stringify({
  event: 'document.updated',
  collection: 'twins-posts',
  id: 3,
  slug: 'birthday-blog',
  timestamp: '2027-01-15T08:00:00.000Z',
});

describe('verifyCmsWebhook', () => {
  it('accepts a correctly signed, fresh request', () => {
    expect(verifyCmsWebhook(body, signed(body), SECRET, NOW_MS)).toBe(true);
  });

  it('rejects a wrong secret, a changed body and missing headers', () => {
    expect(
      verifyCmsWebhook(body, signed(body, NOW, 'other'), SECRET, NOW_MS),
    ).toBe(false);
    expect(verifyCmsWebhook(`${body} `, signed(body), SECRET, NOW_MS)).toBe(
      false,
    );
    expect(verifyCmsWebhook(body, new Headers(), SECRET, NOW_MS)).toBe(false);
  });

  it('rejects a timestamp outside the five-minute window', () => {
    const old = String(NOW_MS / 1000 - 301);
    expect(verifyCmsWebhook(body, signed(body, old), SECRET, NOW_MS)).toBe(
      false,
    );
    expect(verifyCmsWebhook(body, signed(body, 'abc'), SECRET, NOW_MS)).toBe(
      false,
    );
  });
});

describe('parseCmsWebhookEvent', () => {
  it('reads a valid event', () => {
    expect(parseCmsWebhookEvent(body)).toEqual({
      event: 'document.updated',
      collection: 'twins-posts',
      id: 3,
      slug: 'birthday-blog',
    });
  });

  it('rejects malformed bodies', () => {
    expect(parseCmsWebhookEvent('not json')).toBeNull();
    expect(parseCmsWebhookEvent('[]')).toBeNull();
    expect(
      parseCmsWebhookEvent(JSON.stringify({ event: 'entry.publish' })),
    ).toBeNull();
    expect(
      parseCmsWebhookEvent(
        JSON.stringify({ event: 'document.updated', collection: 'x', id: {} }),
      ),
    ).toBeNull();
  });
});
