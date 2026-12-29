import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';
import { SHELF_SORTS, SHELF_STATES } from '../../../catalog/products/index.js';

export const listShopProductsSchema = z.object({
  text: z.string().trim().max(200).optional().describe('A name, a brand, a scale, a code or a SKU. Left out: all.'),
  categoryId: idSchema.optional().describe('From list_catalog_choices.'),
  states: z
    .array(z.enum(SHELF_STATES))
    .max(SHELF_STATES.length)
    .default([])
    .describe(
      'Products in any of these. active: not archived; review: drafts that wait for an admin; held: set aside; ' +
        'unplaced: without a checked place in the catalog. Left out: every product.',
    ),
  stock: z.array(z.int().min(0)).max(50).default([]).describe('Only exactly so many in stock, such as [0] or [1, 2].'),
  sort: z.enum(SHELF_SORTS).default('id'),
  direction: z.enum(['asc', 'desc']).default('desc'),
  page: z.int().min(1).max(1000).default(1),
});
export type ListShopProductsDto = z.output<typeof listShopProductsSchema>;

export const productIdSchema = z.object({ productId: idSchema.describe('The id, from list_shop_products.') });
export type ProductIdDto = z.output<typeof productIdSchema>;

const nullableText = z.string().nullable();
const texts = z.array(z.string());
const time = z.iso.datetime();

/** What the lists and the page of a product have in common. No cost and no supplier: an admin reads those on the site. */
const productFields = {
  id: z.int(),
  sku: z.string(),
  name: z.string(),
  adminUrl: z.url().describe('Its page on the admin site.'),
  shopUrl: z.url().describe('Its page in the shop; there is none while customers cannot see it.'),
  imageUrl: z.string(),
  brandName: z.string(),
  modelCode: nullableText,
  scale: nullableText,
  condition: z.enum(['new', 'preowned']),
  conditionLabels: texts,
  conditionPercent: z.int().nullable(),
  isArchived: z.boolean().describe('true: customers do not see it.'),
  listingStatus: z.string().describe('review: a draft that an admin has not published.'),
  inventoryStatus: z.string().describe('Anything but "available" is set aside and cannot be bought.'),
  isFeatured: z.boolean(),
  isOfPartner: z.boolean().describe('true: a partner sells it and looks after its price and stock.'),
  sellingPriceVnd: z.int().nullable().describe('The price an admin sets; the other prices follow from it.'),
  listPriceVnd: z.int().describe('What customers see without a discount.'),
  salePriceVnd: z.int().describe('What a customer pays for one now, before vouchers and shipping.'),
  discountPercent: z.number(),
  stock: z.int(),
  sold: z.int(),
  updatedAt: time,
};
const shopProductSchema = z.object({ ...productFields, category: nullableText });
export type ShopProductAnswer = z.input<typeof shopProductSchema>;

export const shopProductsAnswerSchema = z.object({
  page: z.int(),
  perPage: z.int(),
  total: z.int().describe('Products on all pages.'),
  products: z.array(shopProductSchema),
});

export const shopProductAnswerSchema = z.object({
  ...productFields,
  categoryId: z.int().nullable(),
  contentVersion: z.string().describe('For edit_product: it changes with every text, picture and condition.'),
  assemblyState: z.string(),
  conditionNodeIds: z.array(z.int()),
  isConditionLocked: z.boolean().describe('true: it has stock or history, so new or used and its conditions stay.'),
  conditionNote: nullableText,
  boxCondition: nullableText,
  includedAccessories: texts,
  missingAccessories: texts,
  defects: texts,
  images: texts.describe('More pictures, in the order customers see them.'),
  description: nullableText,
  descriptionVi: nullableText,
  descriptionEn: nullableText,
  weight: nullableText,
  dimensions: nullableText,
  buybackPriceVnd: z.int().nullable(),
  receivedAt: time,
  otherConditions: z
    .array(
      z.object({
        id: z.int(),
        sku: z.string(),
        name: z.string(),
        condition: z.enum(['new', 'preowned']),
        conditionLabels: texts,
        sellingPriceVnd: z.int().nullable(),
        listPriceVnd: z.int(),
        stock: z.int(),
        isArchived: z.boolean(),
      }),
    )
    .describe('The same model in its other conditions.'),
});
export type ShopProductPageAnswer = z.input<typeof shopProductAnswerSchema>;

export const stockHistoryAnswerSchema = z.object({
  productId: z.int(),
  name: z.string(),
  stock: z.int().describe('How many there are now.'),
  sold: z.int(),
  corrections: z
    .array(z.object({ correctedAt: time, stockBefore: z.int(), stockAfter: z.int(), reason: z.string() }))
    .describe('What admins corrected by hand, the newest first. Receipts and orders are not here.'),
});

export const catalogChoicesAnswerSchema = z.object({
  categories: z.array(z.object({ id: z.int(), name: z.string(), slug: z.string(), productCount: z.int() })),
  brandNames: texts,
  scales: texts,
  conditions: z
    .array(
      z.object({
        id: z.int(),
        label: z.string().describe('With the groups it is in, in Vietnamese.'),
        appliesTo: z.array(z.enum(['new', 'preowned'])),
      }),
    )
    .describe('What a product can be marked with.'),
});
