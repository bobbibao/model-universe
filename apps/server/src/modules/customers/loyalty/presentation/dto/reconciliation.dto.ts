import { z } from 'zod';

const ids = z.array(z.int());

export const reconciliationsResponseSchema = z.array(
  z.object({
    id: z.int(),
    day: z.string(),
    problemCount: z.int(),
    createdAt: z.iso.datetime(),
    report: z.object({
      from: z.string(),
      to: z.string(),
      policyVersion: z.int().nullable(),
      orders: z.object({
        orders: z.int(),
        cancelled: z.int(),
        withBenefits: z.int(),
        stackValid: z.int(),
        voucherOnly: z.int(),
        voucherDiscountVnd: z.int(),
        rankDiscountVnd: z.int(),
        shippingDiscountVnd: z.int(),
      }),
      points: z.object({
        earned: z.int(),
        reversed: z.int(),
        redeemed: z.int(),
        reserveVnd: z.int(),
        availablePoints: z.int(),
        membersInDebt: z.int(),
      }),
      problems: z.object({
        negativeProfitOrderIds: ids,
        doubleEarnedOrderIds: ids,
        changedPriceProductIds: ids,
      }),
    }),
  }),
);
