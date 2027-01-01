import { z } from 'zod';
import { POSTGRES_INTEGER_MAX } from '#platform/http/request.schema.js';
import { productKeySchema, SHOP_SORTS } from '../../../catalog/products/index.js';

const text = z.string().trim().max(200);
const amount = z.int().min(0).max(POSTGRES_INTEGER_MAX);

export const searchProductsSchema = z.object({
  text: text
    .optional()
    .describe('A name, a code or another known name, in Vietnamese or English. Leave it out to browse.'),
  category: text.optional().describe('The slug of a category, from list_product_filters.'),
  brandName: text.optional().describe('A brand, exactly as in list_product_filters.'),
  scale: text.optional().describe('Such as "1/100", exactly as in list_product_filters.'),
  condition: z.enum(['new', 'preowned']).optional(),
  minListPriceVnd: amount.optional().describe('Compares the price before a discount.'),
  maxListPriceVnd: amount.optional().describe('Compares the price before a discount.'),
  isInStock: z.boolean().optional().describe('true: only what can be bought now.'),
  sort: z.enum(SHOP_SORTS).optional().describe('Left out: the best matches of the text, or else the newest, first.'),
  page: z.int().min(1).max(100).default(1),
});
export type SearchProductsDto = z.output<typeof searchProductsSchema>;

export const getProductSchema = z.object({
  product: productKeySchema.describe(
    'The id or the slug of a product, from search_products or from the address of its page.',
  ),
});
export type GetProductDto = z.output<typeof getProductSchema>;

const nullableText = z.string().nullable();
const texts = z.array(z.string());
const productFields = {
  id: z.int(),
  slug: z.string(),
  name: z.string(),
  url: z.url().describe('The page where a customer buys it.'),
  imageUrl: z.string(),
  brandName: z.string(),
  modelCode: nullableText,
  scale: nullableText,
  category: nullableText,
  condition: z.enum(['new', 'preowned']),
  conditionLabels: texts,
  conditionPercent: z.int().nullable(),
  assemblyState: z.string(),
  priceVnd: z.int().describe('What a customer pays for one now, before vouchers and shipping.'),
  listPriceVnd: z.int().describe('The price without the discount.'),
  discountPercent: z.number(),
  discountEndsAt: z.iso.datetime().nullable(),
  stock: z.int().describe('How many can be bought now; 0 is sold out.'),
  rating: z.number(),
  reviewCount: z.int(),
};
const productSchema = z.object(productFields);
export type ProductAnswer = Omit<z.output<typeof productSchema>, 'discountEndsAt'> & {
  readonly discountEndsAt: Date | null;
};

export const productsAnswerSchema = z.object({
  page: z.int(),
  perPage: z.int(),
  total: z.int().describe('Products on all pages.'),
  products: z.array(productSchema),
});

const unitFields = {
  ...productFields,
  conditionNote: nullableText,
  boxCondition: nullableText,
  includedAccessories: texts,
  missingAccessories: texts,
  defects: texts,
  images: texts,
};
export const productAnswerSchema = z.object({
  ...unitFields,
  description: nullableText,
  descriptionEn: nullableText,
  weight: nullableText,
  dimensions: nullableText,
  otherConditions: z.array(z.object(unitFields)).describe('The same model in its other conditions.'),
});

export const productFiltersAnswerSchema = z.object({
  categories: z.array(z.object({ name: z.string(), slug: z.string(), productCount: z.int() })),
  brandNames: texts,
  scales: texts,
  minListPriceVnd: z.int(),
  maxListPriceVnd: z.int(),
});

export const storePoliciesAnswerSchema = z.object({
  payment: z.string(),
  shipping: z.string(),
  cancellation: z.string(),
  returns: z.string(),
  reviews: z.string(),
  unknown: z.string(),
  contactUrl: z.url(),
});
