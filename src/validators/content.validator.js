import { z } from 'zod';

const statusEnum = z.enum(['draft', 'published', 'archived']).default('published');

const baseContentFields = {
  websiteId: z.string().min(1),
  title: z.string().min(1).max(200).trim(),
  status: statusEnum,
  tags: z.array(z.string().max(40)).optional().default([]),
};

export const uploadSchemasByCategory = {
  BLOG: z.object({
    ...baseContentFields,
    slug: z.string().min(1).max(160).trim().optional(),
    summary: z.string().max(500).optional(),
    body: z.string().min(1),
  }),
  PRODS: z.object({
    ...baseContentFields,
    sku: z.string().min(1).max(64).trim(),
    price: z.coerce.number().nonnegative(),
    currency: z.string().length(3).default('USD'),
    stock: z.coerce.number().int().nonnegative().default(0),
    description: z.string().min(1),
  }),
  RPAPR: z.object({
    ...baseContentFields,
    abstract: z.string().min(10).max(5000),
    authors: z.union([z.array(z.string().min(1)), z.string().min(1)]),
    publishedYear: z.coerce.number().int().min(1900).max(2100),
    doi: z.string().max(128).optional(),
    keywords: z.array(z.string().max(40)).optional().default([]),
  }),
  LVID: z.object({
    ...baseContentFields,
    description: z.string().max(4000).optional().default(''),
    durationSec: z.coerce.number().positive(),
    chapters: z.array(z.object({ title: z.string(), startSec: z.number().nonnegative() })).optional().default([]),
  }),
  SVID: z.object({
    ...baseContentFields,
    caption: z.string().max(500).optional().default(''),
    durationSec: z.coerce.number().positive().max(180),
    aspectRatio: z.enum(['9:16', '4:5', '1:1']).default('9:16'),
  }),
};

export const updateContentSchema = z
  .object({
    title: z.string().min(1).max(200).trim().optional(),
    status: z.enum(['draft', 'published', 'archived']).optional(),
    tags: z.array(z.string().max(40)).optional(),
    summary: z.string().max(500).optional(),
    body: z.string().min(1).optional(),
    price: z.coerce.number().nonnegative().optional(),
    stock: z.coerce.number().int().nonnegative().optional(),
    description: z.string().optional(),
    abstract: z.string().min(10).max(5000).optional(),
    caption: z.string().max(500).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one updatable field must be provided',
  });

export const fetchQuerySchema = z.object({
  websiteId: z.string().min(1).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  tag: z.string().optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
});
