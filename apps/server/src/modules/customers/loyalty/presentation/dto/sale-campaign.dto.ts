import { MAX_SALE_PERCENT } from '@mu/domain';
import { z } from 'zod';
import { idSchema } from '#platform/http/request.schema.js';
import { dateTextSchema } from './reward.dto.js';

const isoTime = z.iso.datetime();
const kind = z.enum(['manual', 'weekly']);

export const startSaleCampaignSchema = z.object({
  /** The same key again gives the same campaign, never a second one. */
  requestKey: z.uuid(),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).default(''),
  percent: z.int().min(1).max(MAX_SALE_PERCENT),
  startsAt: dateTextSchema,
  endsAt: dateTextSchema,
  productIds: z.array(idSchema).min(1).max(1000),
});
export type StartSaleCampaignDto = z.output<typeof startSaleCampaignSchema>;

export const weeklySaleRuleSchema = z.object({
  enabled: z.boolean(),
  minAgeDays: z.int().min(30).max(730),
  productLimit: z.int().min(1).max(100),
  maxPercent: z.int().min(11).max(MAX_SALE_PERCENT),
});
export type WeeklySaleRuleDto = z.output<typeof weeklySaleRuleSchema>;

export const saleCampaignResponseSchema = z.object({
  id: z.int(),
  key: z.string(),
  kind,
  title: z.string(),
  description: z.string(),
  startsAt: isoTime,
  endsAt: isoTime,
  revokedAt: isoTime.nullable(),
  createdByUserId: z.int().nullable(),
  createdAt: isoTime,
  products: z.array(
    z.object({
      id: z.int(),
      sku: z.string(),
      percent: z.int(),
      price: z.int(),
      costVnd: z.int(),
      ageDays: z.int().optional(),
    }),
  ),
});
export const saleCampaignsResponseSchema = z.object({
  campaigns: z.array(saleCampaignResponseSchema),
  weeklyRule: weeklySaleRuleSchema,
  /** The address of the shop, for links to a sale. */
  shopUrl: z.string(),
});

export const saleCandidatesResponseSchema = z.array(
  z.object({
    productId: z.int(),
    sku: z.string(),
    name: z.string(),
    imageUrl: z.string(),
    scale: z.string().nullable(),
    listPriceVnd: z.int(),
    unitCostVnd: z.int(),
    stock: z.int(),
    ageDays: z.int(),
    discountPercent: z.number(),
    maximumPercent: z.int(),
  }),
);

export const saleEventResponseSchema = z.object({
  id: z.int(),
  kind,
  title: z.string(),
  description: z.string(),
  startsAt: isoTime,
  endsAt: isoTime,
  status: z.enum(['upcoming', 'running', 'ended']),
  maximumPercent: z.int(),
  products: z.array(
    z.object({
      id: z.int(),
      slug: z.string(),
      name: z.string(),
      sku: z.string(),
      brandName: z.string(),
      imageUrl: z.string(),
      scale: z.string().nullable(),
      stock: z.int(),
      salesChannel: z.string(),
      rating: z.number(),
      reviewCount: z.int(),
      sold: z.int(),
      condition: z.string(),
      conditionLabels: z.array(z.string()),
      listPriceVnd: z.int(),
      salePriceVnd: z.int(),
      discountPercent: z.int(),
    }),
  ),
});
