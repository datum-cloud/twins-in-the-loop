import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./cache', () => ({
  POSTS_LIST_KEY: 'twins-posts-list',
  POSTS_TAG: 'twins-posts',
  postKey: (slug: string) => `twins-post-${slug}`,
  postTag: (slug: string) => `twins-post:${slug}`,
  cache: {},
}));

const { normalizePost } = await import('./posts');

const base = {
  id: 1,
  title: 'A post',
  slug: 'a-post',
  description: 'desc',
  author: 'zac',
  type: 'post',
  published: '2026-08-25T00:00:00.000Z',
};

describe('normalizePost', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('maps the slug to id and uses the CMS markdown as the body', () => {
    const post = normalizePost({ ...base, contentMarkdown: '# Hi\n\nThere' });

    expect(post?.id).toBe('a-post');
    expect(post?.body).toBe('# Hi\n\nThere');
    expect(normalizePost(base)?.body).toBe('');
  });

  // Topics are defined in the CMS and nothing renders per-topic styling, so a
  // new topic must reach the site without a code change.
  it('keeps any populated topic slug and ignores bare ids', () => {
    const post = normalizePost({
      ...base,
      topics: [{ slug: 'ai' }, { slug: 'quantum-brunch' }, 7, null],
    });

    expect(post?.data.topics).toEqual(['ai', 'quantum-brunch']);
  });

  it('skips a post whose author or type is outside the site enums', () => {
    expect(normalizePost({ ...base, author: 'someone-else' })).toBeNull();
    expect(normalizePost({ ...base, type: 'newsletter' })).toBeNull();
  });

  it('defaults a missing type to post', () => {
    expect(normalizePost({ ...base, type: null })?.data.type).toBe('post');
  });

  it('builds a cover on the server CMS origin when dimensions are known', () => {
    vi.stubEnv('PAYLOAD_URL', 'http://cms.internal:3000');
    vi.stubEnv('PAYLOAD_PUBLIC_URL', 'https://cms.example.com');

    expect(
      normalizePost({
        ...base,
        cover: {
          url: '/api/media/file/a.png',
          alt: 'A',
          width: 100,
          height: 50,
        },
      })?.data.cover,
    ).toEqual({
      src: 'http://cms.internal:3000/api/media/file/a.png',
      width: 100,
      height: 50,
      alt: 'A',
    });

    // Astro's <Image> cannot size a remote source without them.
    expect(
      normalizePost({ ...base, cover: { url: '/api/media/file/a.png' } })?.data
        .cover,
    ).toBeUndefined();
    // An unpopulated relation is just an id.
    expect(normalizePost({ ...base, cover: 12 })?.data.cover).toBeUndefined();
  });

  it('leaves absolute media URLs untouched', () => {
    const post = normalizePost({
      ...base,
      cover: { url: 'https://cdn.example.com/a.png', width: 10, height: 10 },
    });

    expect(post?.data.cover?.src).toBe('https://cdn.example.com/a.png');
  });

  it('maps the seo group onto og fields and defaults ogType to article', () => {
    vi.stubEnv('PAYLOAD_PUBLIC_URL', 'https://cms.example.com');
    const post = normalizePost({
      ...base,
      seo: {
        ogTitle: 'og title',
        ogDescription: 'og desc',
        keywords: ['a', 'b', 3],
        ogImage: { url: '/api/media/file/og.png' },
      },
    });

    expect(post?.data.og).toEqual({
      title: 'og title',
      description: 'og desc',
      image: 'https://cms.example.com/api/media/file/og.png',
      type: 'article',
    });
    expect(post?.data.keywords).toEqual(['a', 'b']);
  });

  it('maps meta title and description, and drops blank strings', () => {
    const post = normalizePost({
      ...base,
      seo: {
        metaTitle: '  Search title  ',
        metaDescription: 'Search snippet',
      },
    });

    expect(post?.data.metaTitle).toBe('Search title');
    expect(post?.data.metaDescription).toBe('Search snippet');
    expect(post?.data.title).toBe('A post');

    const blank = normalizePost({
      ...base,
      embedUrl: ' ',
      seo: { metaTitle: '   ', metaDescription: '' },
    });
    expect(blank?.data.metaTitle).toBeUndefined();
    expect(blank?.data.metaDescription).toBeUndefined();
    expect(blank?.data.embedUrl).toBeUndefined();
  });

  it('treats absent booleans as false rather than undefined', () => {
    const post = normalizePost(base);

    expect(post?.data.featured).toBe(false);
    expect(post?.data.noindex).toBe(false);
    expect(post?.data.topics).toEqual([]);
  });
});
