import { z } from 'zod';

/** The amounts come from the address, so they are text. */
const amount = z
  .string()
  .regex(/^[1-9]\d{0,9}$/, 'Enter whole VND.')
  .transform(Number)
  .refine((vnd) => vnd <= 2_000_000_000, 'Enter at most 2,000,000,000 VND.')
  .optional();

export const calculatorSchema = z.object({
  buybackVnd: amount,
  targetMemberVnd: amount,
  sku: z.string().trim().min(1).max(255).optional(),
});
export type CalculatorDto = z.output<typeof calculatorSchema>;

export const calculatorResponseSchema = z.object({
  resaleCandidates: z.array(z.object({ sellingPriceVnd: z.int(), marginVnd: z.int() })),
  memberPrice: z.object({ listPriceVnd: z.int(), memberPriceVnd: z.int() }).nullable(),
  limits: z
    .object({
      ruleVersion: z.string(),
      listPriceVnd: z.int(),
      memberPriceVnd: z.int(),
      voucherBuybackVnd: z.int(),
      standardProfitVnd: z.int(),
      minimumProfitVnd: z.int(),
      minimumPaymentVnd: z.int(),
      maximumDiscountVnd: z.int(),
      maximumDiscountBps: z.int(),
      percents: z.array(
        z.object({
          percent: z.int(),
          discountVnd: z.int(),
          profitVnd: z.int(),
          isAllowed: z.boolean(),
          stacksWith: z.array(z.string()),
        }),
      ),
    })
    .nullable(),
});

export const simulationResponseSchema = z.object({
  coupon: z.object({
    id: z.int(),
    code: z.string(),
    discountPercent: z.number(),
    maxDiscountVnd: z.int().nullable(),
    budgetVnd: z.int().nullable(),
  }),
  ruleVersion: z.string(),
  evaluated: z.int(),
  eligible: z.int(),
  stacking: z.int(),
  refusals: z.record(z.string(), z.int()),
  averageDiscountVnd: z.int(),
  discountVnd: z.int(),
  profitVnd: z.int(),
  profitLossBps: z.int(),
  betterThanStandard: z.int(),
  isFitForCatalogue: z.boolean(),
  samples: z.array(
    z.object({
      sku: z.string(),
      name: z.string(),
      priceVnd: z.int(),
      voucherBuybackVnd: z.int().nullable(),
      discountVnd: z.int(),
      profitVnd: z.int(),
      profitLossBps: z.int(),
      isStacking: z.boolean(),
    }),
  ),
});
