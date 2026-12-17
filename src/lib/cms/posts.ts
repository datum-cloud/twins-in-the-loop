import type { OgType } from '../seo';
import {
  type AuthorId,
  type ContentType,
  type TopicId,
  isAuthorId,
  isContentType,
} from '../types';
import { POSTS_LIST_KEY, POSTS_TAG, postKey, postTag } from './cache';
import {
  type CollectionRead,
  type Query,
  fetchCollection,
  fieldsQuery,
} from './client';
import { cmsMediaUrl, cmsServerMediaUrl } from './media';
import { resolvePublishedPost } from './resolvePost';

/** A populated upload. Unpopulated relations arrive as bare ids. */
interface PayloadMedia {
  url?: string | null;
  alt?: string | null;
  width?: number | null;
  height?: number | null;
}

type Relation<T> = T | number | string | null | undefined;

/** A `twins-posts` document as the REST API returns it at depth 1. */
export interface PayloadPostRecord {
  id: number | string;
  title: string;
  slug: string;
  description?: string | null;
  tldr?: string | null;
  author: string;
  type?: string | null;
  published: string;
  updatedAt?: string | null;
  featured?: boolean | null;
  embedUrl?: string | null;
  canonical?: string | null;
  noindex?: boolean | null;
  cover?: Relation<PayloadMedia>;
  topics?: Relation<{ slug?: string | null }>[] | null;
  seo?: {
    metaTitle?: string | null;
    metaDescription?: string | null;
    ogTitle?: string | null;
    ogDescription?: string | null;
    ogType?: string | null;
    keywords?: unknown;
    ogImage?: Relation<PayloadMedia>;
  } | null;
  /** Markdown computed by the CMS from the Lexical body. */
  contentMarkdown?: string | null;
}

export interface PostCover {
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface PostData {
  title: string;
  /** Document `<title>` when set. The on-page headline stays `title`. */
  metaTitle?: string;
  description?: string;
  /** Search snippet when set. Cards, RSS, and the sidebar stay on `description`. */
  metaDescription?: string;
  tldr?: string;
  published: Date;
  updated?: Date;
  author: AuthorId;
  type: ContentType;
  topics: TopicId[];
  cover?: PostCover;
  featured: boolean;
  embedUrl?: string;
  canonical?: string;
  noindex: boolean;
  keywords?: string[];
  og?: { title?: string; description?: string; image?: string; type: OgType };
}

export interface Post {
  /** The URL segment. Named `id` to match what the MDX collection exposed. */
  id: string;
  body: string;
  data: PostData;
}

const POST_FIELDS = [
  'title',
  'slug',
  'description',
  'tldr',
  'author',
  'type',
  'published',
  'updatedAt',
  'featured',
  'embedUrl',
  'canonical',
  'noindex',
  'cover',
  'topics',
  'seo',
  'contentMarkdown',
] as const;

// `url` is computed from `filename`, so both are needed.
const MEDIA_FIELDS = ['url', 'filename', 'alt', 'width', 'height'] as const;

const POST_QUERY: Query = {
  depth: 1,
  sort: '-published',
  // API clients only ever see published documents; this keeps it explicit.
  'where[_status][equals]': 'published',
  ...fieldsQuery('select', POST_FIELDS),
  ...fieldsQuery('populate[media]', MEDIA_FIELDS),
  ...fieldsQuery('populate[topics]', ['slug']),
};

function populated<T extends object>(value: Relation<T>): T | undefined {
  return value && typeof value === 'object' ? value : undefined;
}

function toCover(relation: Relation<PayloadMedia>): PostCover | undefined {
  const media = populated(relation);
  // Only `<Image>` and the OG card read `src`, and both fetch it on the server.
  const src = cmsServerMediaUrl(media?.url);
  // Astro's <Image> needs intrinsic dimensions for a remote source.
  if (!src || !media?.width || !media?.height) return undefined;

  return {
    src,
    width: media.width,
    height: media.height,
    alt: media.alt ?? '',
  };
}

function optionalText(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function toKeywords(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const keywords = value.filter(
    (item): item is string => typeof item === 'string',
  );
  return keywords.length > 0 ? keywords : undefined;
}

export function normalizePost(record: PayloadPostRecord): Post | null {
  const type = record.type ?? 'post';
  // `author` drives `shadow-*` classes and `type` drives icon names, so an
  // unrecognised value has no rendering. Topics are free-form by design.
  if (!isAuthorId(record.author) || !isContentType(type)) {
    console.warn(
      `[cms] skipping post "${record.slug}": unknown author "${record.author}" or type "${type}"`,
    );
    return null;
  }

  const ogType: OgType =
    record.seo?.ogType === 'website' ? 'website' : 'article';

  return {
    id: record.slug,
    body: record.contentMarkdown ?? '',
    data: {
      title: record.title,
      description: record.description ?? undefined,
      tldr: record.tldr ?? undefined,
      published: new Date(record.published),
      updated: record.updatedAt ? new Date(record.updatedAt) : undefined,
      author: record.author,
      type,
      topics: (record.topics ?? []).flatMap((topic) => {
        const slug = populated(topic)?.slug;
        return slug ? [slug] : [];
      }),
      cover: toCover(record.cover),
      featured: record.featured ?? false,
      embedUrl: optionalText(record.embedUrl),
      canonical: optionalText(record.canonical),
      noindex: record.noindex ?? false,
      metaTitle: optionalText(record.seo?.metaTitle),
      metaDescription: optionalText(record.seo?.metaDescription),
      keywords: toKeywords(record.seo?.keywords),
      og: {
        title: optionalText(record.seo?.ogTitle),
        description: optionalText(record.seo?.ogDescription),
        image: cmsMediaUrl(populated(record.seo?.ogImage)?.url),
        type: ogType,
      },
    },
  };
}

function normalizeAll(records: PayloadPostRecord[]): Post[] {
  return records
    .map(normalizePost)
    .filter((post): post is Post => post !== null)
    .sort((a, b) => b.data.published.getTime() - a.data.published.getTime());
}

export async function getPublishedPosts(): Promise<Post[]> {
  return fetchPosts();
}

/** Cached list first. A slug the list does not know is loaded from the CMS. */
export async function getPublishedPost(
  slug: string,
): Promise<{ post: Post | null; posts: Post[] }> {
  return resolvePublishedPost(slug, {
    loadCachedPosts: fetchPosts,
    loadPostBySlug: (value) => fetchPostBySlug(value, 'origin'),
    refreshPosts: async () => {
      const records = await loadPublishedPostRecords('origin');
      if (records === null) return null;
      console.info(
        `[cms] refreshed post list after slug "${slug}" missed the cache`,
      );
      return normalizeAll(records);
    },
  });
}

export async function loadPublishedPostRecords(
  read: CollectionRead = 'cache',
): Promise<PayloadPostRecord[] | null> {
  return fetchCollection<PayloadPostRecord>(
    'twins-posts',
    POST_QUERY,
    { key: POSTS_LIST_KEY, tags: [POSTS_TAG] },
    read,
  );
}

export async function fetchPosts(): Promise<Post[]> {
  return normalizeAll((await loadPublishedPostRecords()) ?? []);
}

export async function fetchPostBySlug(
  slug: string,
  read: CollectionRead = 'cache',
): Promise<Post | null> {
  const records = await fetchCollection<PayloadPostRecord>(
    'twins-posts',
    { ...POST_QUERY, 'where[slug][equals]': slug },
    { key: postKey(slug), tags: [POSTS_TAG, postTag(slug)] },
    read,
  );

  const record = records?.[0];
  return record ? normalizePost(record) : null;
}
