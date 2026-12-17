import { describe, expect, it } from 'vitest';

import { CacheManager } from './cache/manager';
import { MemoryCacheDriver } from './cache/memory';
import { purgeCmsCaches } from './purge';

const TAG = 'twins-posts';
const LIST_KEY = 'twins-posts-list';
const POST_KEY = 'twins-post-old';

describe('purgeCmsCaches', () => {
  it('expires tagged primary keys and wipes the fallback store', async () => {
    const primary = new MemoryCacheDriver();
    const fallback = new MemoryCacheDriver();
    const manager = new CacheManager({ primary, fallback });

    await manager.set(LIST_KEY, [{ slug: 'old' }], { tags: [TAG] });
    await manager.set(POST_KEY, { title: 'Old' }, { tags: [TAG] });

    expect(await manager.get(LIST_KEY)).not.toBeNull();
    expect(await manager.getFallback(LIST_KEY)).not.toBeNull();

    await purgeCmsCaches(
      {
        invalidate: (tag) => manager.invalidate(tag),
        clearFallback: () => fallback.clear(),
      },
      TAG,
    );

    expect(await manager.get(LIST_KEY)).toBeNull();
    expect(await manager.get(POST_KEY)).toBeNull();
    expect(await manager.getFallback(LIST_KEY)).toBeNull();
    expect(await manager.getFallback(POST_KEY)).toBeNull();
  });
});

describe('CacheManager', () => {
  it('serves the fallback copy when the fetcher fails', async () => {
    const manager = new CacheManager({
      primary: new MemoryCacheDriver(),
      fallback: new MemoryCacheDriver(),
    });

    await manager.set(LIST_KEY, ['a'], { tags: [TAG] });
    await manager.invalidate(TAG);

    expect(await manager.getWithFallback(LIST_KEY, async () => null)).toEqual([
      'a',
    ]);
    expect(
      await manager.getWithFallback(LIST_KEY, async () => ['b'], {
        tags: [TAG],
      }),
    ).toEqual(['b']);
    expect(await manager.get(LIST_KEY)).toEqual(['b']);
  });

  it('expires primary entries after their ttl', async () => {
    const primary = new MemoryCacheDriver();
    await primary.set('k', 1, { ttl: -1 });
    expect(await primary.get('k')).toBeNull();
  });
});
