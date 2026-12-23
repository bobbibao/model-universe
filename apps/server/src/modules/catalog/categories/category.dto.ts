import { slugify } from '@mu/domain';
import { z } from 'zod';

const MAX_LENGTH = 255;

export const saveCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(MAX_LENGTH),
    /** Left out or empty: made from the name. */
    slug: z.string().trim().max(MAX_LENGTH).default(''),
  })
  .transform(({ name, slug }) => ({ name, slug: slugify(slug === '' ? name : slug) }))
  .refine(({ slug }) => slug !== '', { path: ['slug'], error: 'The slug needs a letter or a digit.' });
export type SaveCategoryDto = z.output<typeof saveCategorySchema>;

const categoryResponseSchema = z.object({ id: z.int(), name: z.string(), slug: z.string() });

export const publicCategoriesResponseSchema = z.array(categoryResponseSchema.extend({ productCount: z.int() }));
export type PublicCategoryDto = z.output<typeof publicCategoriesResponseSchema>[number];

export const adminCategoryResponseSchema = categoryResponseSchema.extend({ createdAt: z.iso.datetime() });
export type AdminCategoryDto = z.output<typeof adminCategoryResponseSchema>;

export const adminCategoriesResponseSchema = z.array(adminCategoryResponseSchema.extend({ productCount: z.int() }));
export type ListedAdminCategoryDto = z.output<typeof adminCategoriesResponseSchema>[number];
