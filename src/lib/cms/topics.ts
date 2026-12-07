import { fetchCollection, fieldsQuery } from './client';
import { POSTS_TAG, TOPICS_LIST_KEY } from './cache';

interface PayloadTopicRecord {
  slug?: string | null;
  name?: string | null;
}

export interface Topic {
  slug: string;
  name: string;
}

/** Sorted alphabetically by label; the CMS has no ordering field. */
export async function fetchTopics(): Promise<Topic[]> {
  const records = await fetchCollection<PayloadTopicRecord>(
    'topics',
    { sort: 'name', depth: 0, ...fieldsQuery('select', ['slug', 'name']) },
    { key: TOPICS_LIST_KEY, tags: [POSTS_TAG] },
  );

  return (records ?? []).flatMap(({ slug, name }) =>
    slug && name ? [{ slug, name }] : [],
  );
}

export async function getTopics(): Promise<Topic[]> {
  return fetchTopics();
}
