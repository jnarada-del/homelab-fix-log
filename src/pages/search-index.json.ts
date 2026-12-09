import type { APIRoute } from 'astro';
import { getPublishedPosts, formatDate } from '../utils/posts';

/**
 * Lightweight static search index generated at build time.
 * Includes title, description, category, tags, testedVersion, and stripped text/error codes
 * so visitors can search error codes, log snippets, and software names client-side.
 */
export const GET: APIRoute = async () => {
  const posts = await getPublishedPosts();

  const index = posts.map((post) => {
    const plainBody = (post.body ?? '')
      .replace(/```[\s\S]*?```/g, (block) => {
        // Keep code/error lines searchable but strip markdown fences
        return ' ' + block.replace(/```[a-zA-Z0-9_-]*/g, '').slice(0, 800) + ' ';
      })
      .replace(/[#*_`>\[\]()!|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 2000);

    return {
      slug: post.id,
      url: `/blog/${post.id}/`,
      title: post.data.title,
      description: post.data.description,
      category: post.data.category,
      tags: post.data.tags,
      testedVersion: post.data.testedVersion ?? '',
      pubDate: formatDate(post.data.pubDate),
      content: plainBody,
    };
  });

  return new Response(JSON.stringify(index), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
