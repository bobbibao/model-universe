import { z } from 'zod';
import { pageQueryFields, vndSchema } from '#platform/http/request.schema.js';
import { PRICE_FILTERS } from '../../application/queries/list-product-prices/list-product-prices.query.js';

const MAX_VND = 2_000_000_000;
const MAX_REASON_LENGTH = 1000;

/** Left out: none. */
const extraCost = z.int().min(0).max(MAX_VND).default(0);

export const proposeCostsSchema = z.object({
  /** What was paid for one unit; a higher price of the latest receipt counts instead. */
  buyInVnd: vndSchema.max(MAX_VND),
  repairVnd: extraCost,
  packagingVnd: extraCost,
  handlingVnd: extraCost,
  shippingSubsidyVnd: extraCost,
  fixedFeeVnd: extraCost,
  expectedReturnVnd: extraCost,
  reason: z.string().trim().min(1).max(MAX_REASON_LENGTH),
});
export type ProposeCostsDto = z.output<typeof proposeCostsSchema>;

export const listProductPricesSchema = z.object({
  ...pageQueryFields,
  q: z
    .string()
    .trim()
    .max(255)
    .optional()
    .transform((text) => (text === '' ? undefined : text)),
  filter: z.enum(PRICE_FILTERS).optional(),
});
export type ListProductPricesDto = z.output<typeof listProductPricesSchema>;

export const costsResponseSchema = z.object({
  id: z.int(),
  productId: z.int(),
  version: z.int(),
  status: z.enum(['DRAFT', 'APPROVED', 'RETIRED']),
  buyInVnd: z.int(),
  repairVnd: z.int(),
  packagingVnd: z.int(),
  handlingVnd: z.int(),
  shippingSubsidyVnd: z.int(),
  fixedFeeVnd: z.int(),
  expectedReturnVnd: z.int(),
  reason: z.string(),
  proposedByUserId: z.int(),
  approvedByUserId: z.int().nullable(),
  approvedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});

export const productPricesPageResponseSchema = z.object({
  items: z.array(
    z.object({
      id: z.int(),
      sku: z.string(),
      name: z.string(),
      imageUrl: z.string(),
      listPriceVnd: z.int(),
      sellingPriceVnd: z.int().nullable(),
      buybackPriceVnd: z.int().nullable(),
      importPriceVnd: z.int(),
      sellingPriceApprovedAt: z.iso.datetime().nullable(),
      isListPriceVerified: z.boolean(),
      unitCostVnd: z.int(),
      isMismatched: z.boolean(),
      costs: z.array(costsResponseSchema),
    }),
  ),
  page: z.int(),
  perPage: z.int(),
  total: z.int(),
  summary: z.object({
    products: z.int(),
    pending: z.int(),
    mismatched: z.int(),
    sellingPriceUnapproved: z.int(),
    soldAtSellingPrice: z.int(),
  }),
});
