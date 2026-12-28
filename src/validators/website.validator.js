import { z } from 'zod';

export const createWebsiteSchema = z.object({
  name: z.string().min(2).max(100).trim(),
  domains: z.array(z.string().min(3).max(253)).min(1),
  allowedOrigins: z.array(z.string().url()).default([]),
});
