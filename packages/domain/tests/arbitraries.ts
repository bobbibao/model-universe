import * as fc from 'fast-check';
import { DEFAULT_VOUCHER_POLICY, type ICampaignLine, type ICheckoutInput, MEMBER_TIERS } from '../src/index.js';

/** Whole VND up to the largest amount a shop column holds. */
export const vnd = fc.integer({ min: 0, max: 2_147_483_647 });

const linesOf = (valueVnd: fc.Arbitrary<number>) =>
  fc.uniqueArray(fc.record({ id: fc.integer({ min: 1, max: 1_000_000 }), valueVnd }), {
    selector: (line) => line.id,
    minLength: 1,
    maxLength: 12,
  });

/** Lines with unique ids; half of them have tiny values, so that equal remainders (ties) are common. */
export const allocationLines = fc.oneof(linesOf(vnd), linesOf(fc.integer({ min: 0, max: 3 })));

const SKUS = ['A', 'B', 'C'];
/** A price with a cost that leaves a thin, normal or no margin; `cost` is a percentage of the price. */
const priced = fc.record({
  priceVnd: fc.oneof(fc.integer({ min: 50_000, max: 6_000_000 }), fc.integer({ min: 0, max: 300_000 })),
  cost: fc.oneof({ weight: 8, arbitrary: fc.integer({ min: 40, max: 95 }) }, fc.constant(0)),
  salePercent: fc.oneof({ weight: 3, arbitrary: fc.constant(0) }, fc.integer({ min: 1, max: 55 })),
  quantity: fc.integer({ min: 1, max: 3 }),
});
const costOf = ({ priceVnd, cost }: { readonly priceVnd: number; readonly cost: number }) =>
  Math.floor((priceVnd * cost) / 100);
const saleOf = ({ priceVnd, salePercent }: { readonly priceVnd: number; readonly salePercent: number }) =>
  priceVnd - Math.round((priceVnd * salePercent) / 100);
const often = <T>(usual: T, other: fc.Arbitrary<T>, weight = 8) =>
  fc.oneof({ weight, arbitrary: fc.constant(usual) }, other);
const skuList = often<string[] | null>(null, fc.subarray(SKUS));

const voucherLines = fc.array(
  fc
    .record({
      sku: fc.constantFrom(...SKUS),
      price: priced,
      isShopOwned: often(true, fc.boolean(), 10),
      hasPrice: often(true, fc.boolean(), 12),
    })
    .map(({ sku, price, isShopOwned, hasPrice }) => ({
      sku,
      quantity: price.quantity,
      listPriceVnd: hasPrice ? saleOf(price) : null,
      regularPriceVnd: price.priceVnd,
      voucherBuybackVnd: costOf(price) || null,
      isShopOwned,
    })),
  { minLength: 1, maxLength: 4 },
);

/** Carts and codes near the limits of the voucher rules. */
export const checkoutInputs: fc.Arbitrary<ICheckoutInput> = fc.record({
  lines: voucherLines,
  voucher: fc.option(
    fc.record({
      percentBps: fc.integer({ min: 1, max: 30 }).map((percent) => percent * 100),
      fixedVnd: often<number | null>(null, fc.integer({ min: 1, max: 1_000_000 }), 3),
      capVnd: fc.option(fc.integer({ min: 0, max: 1_000_000 })),
      minimumOrderVnd: fc.oneof(fc.constant(0), fc.integer({ min: 0, max: 3_000_000 })),
      cartType: often<'any' | 'single' | 'basket'>('any', fc.constantFrom('single', 'basket'), 4),
      eligibleSkus: skuList,
      excludedSkus: skuList,
      isGuarded: often(true, fc.constant(false), 4),
    }),
    { freq: 5 },
  ),
  campaignDiscountVnd: fc.option(fc.integer({ min: 0, max: 2_000_000 })),
  rank: fc.constantFrom(...MEMBER_TIERS.map(({ benefit }) => benefit)),
  freeShipping: fc.option(
    fc.record({
      minimumOrderVnd: fc.constantFrom(0, 500_000, 2_000_000),
      maximumVnd: fc.constantFrom(20_000, 30_000, 50_000),
      isGuarded: fc.boolean(),
    }),
  ),
  shippingFeeVnd: fc.constantFrom(0, 18_000, 35_000, 90_000),
  policy: often(
    DEFAULT_VOUCHER_POLICY,
    fc.record({
      keepPlainBps: fc.integer({ min: 8000, max: 9500 }),
      keepStackBps: fc.integer({ min: 7500, max: 8000 }),
      minimumProfitVnd: fc.integer({ min: 0, max: 200_000 }),
      minimumMarginBps: fc.integer({ min: 500, max: 2500 }),
      feeBps: fc.integer({ min: 0, max: 500 }),
      pointReserveVnd: fc.integer({ min: 1120, max: 3000 }),
      pricingApproval: fc.constantFrom('recorded', 'required'),
    }),
    2,
  ),
});

export const campaignLines: fc.Arbitrary<ICampaignLine[]> = fc.array(
  fc
    .record({ productId: fc.integer({ min: 1, max: 3 }), price: priced, isInSaleEvent: often(false, fc.boolean(), 2) })
    .map(({ productId, price, isInSaleEvent }) => ({
      productId,
      quantity: price.quantity,
      listPriceVnd: price.priceVnd,
      salePriceVnd: saleOf(price),
      isInSaleEvent,
      unitCostVnd: costOf(price),
    })),
  { minLength: 1, maxLength: 4 },
);
