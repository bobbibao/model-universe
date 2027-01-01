import { z } from 'zod';
import { pageQueryFields } from '#platform/http/request.schema.js';
import { DEFECT_SEVERITIES, SHOWN_COMPATIBILITY } from '../policies/part-sheet.js';
import { amountQuerySchema, choicesOf, pageFields, searchSchema } from './fields.js';

const PART_SHOP_SORTS = ['newest', 'price_asc', 'price_desc', 'name'] as const;

/** The slug, or the id that lines of a bag and of orders know. */
export const partKeySchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(300);

/** Values of one filter are alternatives; every filter has to match. */
export const listShopPartsSchema = z.object({
  ...pageQueryFields,
  q: searchSchema.optional(),
  /** Slugs; a category includes what is below it. */
  category: choicesOf(searchSchema),
  /** Codes of compatible models. */
  model: choicesOf(searchSchema),
  brandName: choicesOf(searchSchema),
  series: choicesOf(searchSchema),
  scale: choicesOf(searchSchema),
  /** Keys. */
  condition: choicesOf(searchSchema),
  minPriceVnd: amountQuerySchema.optional(),
  maxPriceVnd: amountQuerySchema.optional(),
  isInStock: z.stringbool().optional(),
  isOnSale: z.stringbool().optional(),
  sort: z.enum(PART_SHOP_SORTS).default('newest'),
});
export type ListShopPartsDto = z.output<typeof listShopPartsSchema>;

const nullableText = z.string().nullable();
const labelSchema = z.object({ name: z.string(), nameEn: nullableText });
const categorySchema = labelSchema.extend({ slug: z.string() });
const conditionSchema = labelSchema.extend({ key: z.string(), isNew: z.boolean() });

const cardSchema = z.object({
  id: z.int(),
  slug: z.string(),
  sku: z.string(),
  name: z.string(),
  imageUrl: z.string(),
  /** The main one, or another one while that is hidden. */
  category: categorySchema.nullable(),
  condition: conditionSchema,
  modelNames: z.array(z.string()),
  listPriceVnd: z.int(),
  salePriceVnd: z.int(),
  /** Rounded; 0 without a sale. */
  discountPercent: z.int(),
  saleEndsAt: z.iso.datetime().nullable(),
  /** What can be bought now. */
  stock: z.int(),
  sold: z.int(),
  updatedAt: z.iso.datetime(),
});
export type ShopPartCardDto = z.output<typeof cardSchema>;
export const shopPartPageResponseSchema = z.object({ ...pageFields, items: z.array(cardSchema) });
export type ShopPartPageDto = z.output<typeof shopPartPageResponseSchema>;

export const shopPartResponseSchema = cardSchema.extend({
  images: z.array(z.string()),
  categories: z.array(categorySchema),
  /** Checked models only; one that fits on a condition says which. */
  models: z.array(
    z.object({
      code: z.string(),
      name: z.string(),
      brandName: z.string(),
      series: nullableText,
      modelVersion: nullableText,
      scale: nullableText,
      imageUrl: nullableText,
      status: z.enum(SHOWN_COMPATIBILITY),
      note: nullableText,
    }),
  ),
  compatibilityNote: nullableText,
  defect: z.object({ place: z.string(), severity: z.enum(DEFECT_SEVERITIES), effect: z.string() }).nullable(),
  dimensions: nullableText,
  joint: nullableText,
  description: nullableText,
});
export type ShopPartDto = z.output<typeof shopPartResponseSchema>;

const counted = { partCount: z.int() };
export const shopPartFiltersResponseSchema = z.object({
  /** The parents before what is below them. */
  categories: z.array(
    categorySchema.extend({
      ...counted,
      parentSlug: nullableText,
      imageUrl: nullableText,
      description: nullableText,
    }),
  ),
  models: z.array(z.object({ code: z.string(), name: z.string(), imageUrl: nullableText, ...counted })),
  brandNames: z.array(z.string()),
  series: z.array(z.string()),
  scales: z.array(z.string()),
  conditions: z.array(conditionSchema),
  minPriceVnd: z.int(),
  maxPriceVnd: z.int(),
});
export type ShopPartFiltersDto = z.output<typeof shopPartFiltersResponseSchema>;

export const suggestPartsSchema = z.object({ q: searchSchema.min(1) });
export const partSuggestionsResponseSchema = z.object({
  parts: z.array(cardSchema.pick({ id: true, slug: true, name: true, imageUrl: true, salePriceVnd: true })),
  models: z.array(z.object({ code: z.string(), name: z.string() })),
  categories: z.array(categorySchema),
});
export type PartSuggestionsDto = z.output<typeof partSuggestionsResponseSchema>;
