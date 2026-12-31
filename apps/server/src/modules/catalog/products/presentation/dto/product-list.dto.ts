import { z } from 'zod';
import { idSchema, pageQueryFields, POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { SHOP_SORTS } from '../../application/search/product.catalog.interface.js';
import { SHELF_SORTS, SHELF_STATES } from '../../application/search/product.shelf.interface.js';
import { ASSEMBLY_STATES, INVENTORY_STATUSES } from '../../domain/products/product-sheet.js';

const MAX_CHOICES = 50;
/** The whole catalog on one screen, to choose products for a change to many. */
const MAX_SHELF_PAGE = 500;

const text = z.string().trim().max(200);
const itemType = z.enum(['new', 'preowned']);
const assemblyState = z.enum(ASSEMBLY_STATES);
/** `?brandName=a&brandName=b`, or one alone. */
const choicesOf = <T extends z.ZodType>(choice: T) =>
  z
    .union([z.array(choice).max(MAX_CHOICES), choice])
    .default([])
    .transform((chosen): z.output<T>[] => [...new Set((Array.isArray(chosen) ? chosen : [chosen]) as z.output<T>[])]);
const amount = z.coerce.number().int().min(0).max(POSTGRES_INTEGER_MAX);

/** The id, the public UUID or the slug. */
export const productKeySchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/i)
  .max(120)
  .transform((key) => (/^\d+$/.test(key) ? Number(key) : key))
  .refine((key) => typeof key === 'string' || (key > 0 && key <= POSTGRES_INTEGER_MAX));

export const listProductsSchema = z.object({
  ...pageQueryFields,
  q: text.optional(),
  category: text.optional(),
  brandName: choicesOf(text),
  scale: choicesOf(text),
  itemType: choicesOf(itemType),
  conditionType: choicesOf(text),
  conditionNodeId: choicesOf(idSchema),
  assemblyState: choicesOf(assemblyState),
  salesChannel: text.optional(),
  partnerId: idSchema.optional(),
  minListPriceVnd: amount.optional(),
  maxListPriceVnd: amount.optional(),
  isInStock: z.stringbool().optional(),
  isFeatured: z.stringbool().optional(),
  sort: z.enum(SHOP_SORTS).optional(),
});
export type ListProductsDto = z.output<typeof listProductsSchema>;

export const listShelfByModelSchema = z.object({
  ...pageQueryFields,
  q: text.optional(),
  categoryId: idSchema.optional(),
  state: choicesOf(z.enum(SHELF_STATES)),
  stock: choicesOf(amount),
});
export type ListShelfByModelDto = z.output<typeof listShelfByModelSchema>;

export const listShelfSchema = listShelfByModelSchema.extend({
  perPage: z.coerce.number().int().min(1).max(MAX_SHELF_PAGE).default(10),
  sort: z.enum(SHELF_SORTS).default('id'),
  direction: z.enum(['asc', 'desc']).default('asc'),
});
export type ListShelfDto = z.output<typeof listShelfSchema>;

const nullableText = z.string().nullable();
const texts = z.array(z.string());
const time = z.iso.datetime();
export const productCardResponseSchema = z.object({
  id: z.int(),
  uuid: z.uuid(),
  slug: z.string(),
  name: z.string(),
  brandName: z.string(),
  modelCode: nullableText,
  scale: nullableText,
  category: z.object({ id: z.int(), name: z.string(), slug: z.string() }).nullable(),
  partnerId: z.int().nullable(),
  modelFamilyId: z.int().nullable(),
  itemType,
  conditionNodeIds: z.array(z.int()),
  conditionLabels: texts,
  conditionPercent: z.int().nullable(),
  assemblyState,
  imageUrl: z.string(),
  stock: z.int(),
  sold: z.int(),
  rating: z.number(),
  reviewCount: z.int(),
  isFeatured: z.boolean(),
  salesChannel: z.string(),
  listPriceVnd: z.int(),
  isListPriceVerified: z.boolean(),
  salePriceVnd: z.int(),
  discountPercent: z.number(),
  discountEndsAt: time.nullable(),
  saleEventId: z.int().nullable(),
  /** For the sitemap: what search engines read again. */
  updatedAt: time,
});
const pageFields = { page: z.int(), perPage: z.int(), total: z.int() };
export const productCardsResponseSchema = z.object({ ...pageFields, items: z.array(productCardResponseSchema) });

const unitSchema = productCardResponseSchema.extend({
  sku: z.string(),
  conditionNote: nullableText,
  boxCondition: nullableText,
  includedAccessories: texts,
  missingAccessories: texts,
  defects: texts,
  images: texts,
  isHoldable: z.boolean(),
});
export const productPageResponseSchema = unitSchema.extend({
  description: nullableText,
  descriptionEn: nullableText,
  descriptionVi: nullableText,
  weight: nullableText,
  dimensions: nullableText,
  products: z.array(unitSchema),
});
export const productFiltersResponseSchema = z.object({
  brandNames: texts,
  scales: texts,
  minListPriceVnd: z.int(),
  maxListPriceVnd: z.int(),
});
export const relatedProductsResponseSchema = z.array(
  z.object({ product: productCardResponseSchema, reason: z.enum(['category', 'brand', 'scale', 'price', 'discover']) }),
);
export const combinationsResponseSchema = z.array(
  z.object({
    productId: z.int(),
    itemType,
    conditionNodeIds: z.array(z.int()),
    sellingPriceVnd: z.int(),
  }),
);

const adminCardSchema = productCardResponseSchema.extend({
  sku: z.string(),
  importPriceVnd: z.int(),
  sellingPriceVnd: z.int().nullable(),
  isArchived: z.boolean(),
  listingStatus: z.string(),
  inventoryStatus: z.enum(INVENTORY_STATUSES),
  needsReview: z.boolean(),
  receivedAt: time,
  createdAt: time,
});
const summary = z.object({ models: z.int(), products: z.int(), stock: z.int(), stockLevels: z.array(z.int()) });
export const shelfResponseSchema = z.object({ ...pageFields, items: z.array(adminCardSchema), summary });
export const shelfByModelResponseSchema = z.object({
  ...pageFields,
  items: z.array(z.object({ products: z.array(adminCardSchema) })),
  summary,
});

const stockCount = { inStock: z.int(), stock: z.int() };
const amounts = { ...stockCount, models: z.int(), costVnd: z.int(), sellingValueVnd: z.int() };
export const shelfStatsResponseSchema = z.object({
  totals: z.object({
    ...amounts,
    products: z.int(),
    names: z.int(),
    brands: z.int(),
    outOfStock: z.int(),
    listValueVnd: z.int(),
    withoutCost: z.int(),
    averageDaysInStock: z.int(),
  }),
  brands: z.array(z.object({ ...amounts, brandName: z.string() })),
  conditions: z.array(z.object({ ...stockCount, condition: z.string(), products: z.int() })),
});
