import { describe, expect, it, vi } from 'vitest';

import { dropCachedContent } from './warm';
import type { CmsWebhookEvent } from './webhook';

const publish: CmsWebhookEvent = {
  event: 'document.updated',
  collection: 'twins-posts',
  id: 1,
  slug: 'on-device-ai',
};

function io(overrides: Partial<Parameters<typeof dropCachedContent>[1]> = {}) {
  return {
    deleteKey: vi.fn(async () => undefined),
    deleteFallback: vi.fn(async () => undefined),
    listKeys: ['twins-posts-list', 'twins-topics-list'],
    postKey: (slug: string) => `twins-post-${slug}`,
    ...overrides,
  };
}

describe('dropCachedContent', () => {
  it('deletes list keys and the slug key without writing them back', async () => {
    const deps = io();
    await dropCachedContent(publish, deps);
    expect(deps.deleteKey).toHaveBeenCalledWith('twins-posts-list');
    expect(deps.deleteKey).toHaveBeenCalledWith('twins-topics-list');
    expect(deps.deleteKey).toHaveBeenCalledWith('twins-post-on-device-ai');
    expect(deps.deleteFallback).not.toHaveBeenCalled();
  });

  it('drops the slug fallback on unpublish and delete so a failed refetch cannot restore it', async () => {
    for (const event of ['document.unpublished', 'document.deleted'] as const) {
      const deps = io();
      await dropCachedContent({ ...publish, event }, deps);
      expect(deps.deleteKey).toHaveBeenCalledWith('twins-post-on-device-ai');
      expect(deps.deleteFallback).toHaveBeenCalledWith(
        'twins-post-on-device-ai',
      );
    }
  });

  it('still deletes list keys when the event has no slug', async () => {
    const deps = io();
    await dropCachedContent({ ...publish, slug: null }, deps);
    expect(deps.deleteKey).toHaveBeenCalledTimes(2);
    expect(deps.deleteFallback).not.toHaveBeenCalled();
  });

  it('treats a topic slug as a list change only', async () => {
    const deps = io();
    await dropCachedContent(
      {
        ...publish,
        collection: 'topics',
        event: 'document.deleted',
        slug: 'ai',
      },
      deps,
    );
    expect(deps.deleteKey).toHaveBeenCalledTimes(2);
    expect(deps.deleteKey).not.toHaveBeenCalledWith('twins-post-ai');
    expect(deps.deleteFallback).not.toHaveBeenCalled();
  });
});
