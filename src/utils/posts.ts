import { getCollection, type CollectionEntry } from 'astro:content';

export type BlogPost = CollectionEntry<'posts'>;

/** Convert category or tag label to a clean URL slug */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Return all published posts sorted newest-first */
export async function getPublishedPosts(): Promise<BlogPost[]> {
  const posts = await getCollection('posts', ({ data }) => !data.draft);
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}

/** Format a Date in clean English ISO/readable style */
export function formatDate(date: Date): string {
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

/** Estimate reading time in minutes from raw markdown body */
export function estimateReadingTime(body: string | undefined): number {
  if (!body) return 3;
  const words = body.trim().split(/\s+/).length;
  return Math.max(1, Math.ceil(words / 220));
}
