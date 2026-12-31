import { z } from 'zod';
import { bodyIdSchema, lineSchema, MAX_NAME, MAX_TEXT, optionalPictureSchema, optionalText } from './fields.js';

const MAX_SIBLINGS = 200;

export const savePartCategorySchema = z.strictObject({
  /** `null` for a top category. */
  parentId: bodyIdSchema.nullable(),
  /** Of a top category it is in the SKU of its parts; SKUs that were given stay as they are. */
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]+(-[A-Z0-9]+)*$/, 'Use letters without marks, digits and "-".')
    .min(2)
    .max(24),
  name: lineSchema(MAX_NAME),
  nameEn: optionalText(MAX_NAME),
  imageUrl: optionalPictureSchema,
  description: optionalText(MAX_TEXT),
  /** A hidden category keeps its parts, and customers no longer see it or what is below it. */
  isActive: z.boolean().default(true),
});
export type SavePartCategoryDto = z.output<typeof savePartCategorySchema>;

export const orderPartCategoriesSchema = z.strictObject({
  parentId: bodyIdSchema.nullable(),
  /** All categories of this parent, in the order customers see them. */
  categoryIds: z.array(bodyIdSchema).min(1).max(MAX_SIBLINGS),
});
export type OrderPartCategoriesDto = z.output<typeof orderPartCategoriesSchema>;

export const partCategoryResponseSchema = z.object({
  id: z.int(),
  parentId: z.int().nullable(),
  code: z.string(),
  name: z.string(),
  nameEn: z.string().nullable(),
  slug: z.string(),
  imageUrl: z.string().nullable(),
  description: z.string().nullable(),
  sortOrder: z.int(),
  isActive: z.boolean(),
});
export type PartCategoryDto = z.output<typeof partCategoryResponseSchema>;

/** The parents before what is below them, each group in its order. */
export const listedPartCategoriesResponseSchema = z.array(
  partCategoryResponseSchema.extend({
    /** Parts in it or below it, whatever their status. */
    partCount: z.int(),
  }),
);
export type ListedPartCategoryDto = z.output<typeof listedPartCategoriesResponseSchema>[number];
