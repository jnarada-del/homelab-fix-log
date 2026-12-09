import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { CATEGORIES } from './config';

const posts = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/posts' }),
  schema: z.object({
    title: z.string().min(5).max(120),
    description: z
      .string()
      .min(140, 'Meta description should be at least 140 characters')
      .max(160, 'Meta description should be at most 160 characters'),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.enum(CATEGORIES),
    tags: z.array(z.string().min(1)).min(1),
    heroImage: z.string().optional(),
    heroImageAlt: z.string().optional(),
    testedVersion: z.string().optional(),
    faq: z
      .array(
        z.object({
          q: z.string().min(1),
          a: z.string().min(1),
        })
      )
      .optional(),
    sources: z
      .array(
        z.object({
          title: z.string().min(1),
          url: z.string().url(),
        })
      )
      .optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { posts };
