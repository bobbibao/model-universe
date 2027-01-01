// The live shop keeps its own copy of these rules until cutover: a rule changed on one side only fails here.
// Delete this file together with apps/web-ecommerce.
import * as fc from 'fast-check';
import { expect, it, vi } from 'vitest';
import * as legacyAllocation from '../../../apps/web-ecommerce/src/shared/money-allocation.js';
import * as legacyPayment from '../../../apps/web-ecommerce/src/shared/payment.js';
import * as legacyLoyalty from '../../../apps/web-ecommerce/src/shared/loyalty-rules.js';
import * as legacyPricing from '../../../apps/web-ecommerce/src/shared/pricing.js';
import * as legacyPromotions from '../../../apps/web-ecommerce/src/shared/promotions.js';
import * as legacyVoucher from '../../../apps/web-ecommerce/src/shared/voucher-stack.js';
import { toSlug } from '../../../apps/web-ecommerce/src/shared/client/utils/toSlug.js';
import * as domain from '../src/index.js';
import { allocationLines, campaignLines, checkoutInputs, vnd } from './arbitraries.js';

const outcome = (run: () => unknown) => {
  try {
    return { value: run() };
  } catch (error) {
    return { error: (error as Error).message };
  }
};

/** Mostly real amounts, sometimes negative, fractional, unsafe or not a number. */
const anyAmount = fc.oneof({ weight: 4, arbitrary: vnd }, fc.integer(), fc.double());
const anyLines = fc.oneof(
  allocationLines,
  fc.array(fc.record({ id: fc.oneof(fc.integer({ min: -1, max: 4 }), fc.double()), valueVnd: anyAmount }), {
    maxLength: 5,
  }),
);

it('allocates like the shop does today, and refuses the same input with the same error', async () => {
  await fc.assert(
    fc.property(fc.oneof(anyAmount, fc.integer({ min: 0, max: 12 })), anyLines, (totalVnd, lines) => {
      expect(outcome(() => domain.allocateVnd(totalVnd, lines))).toEqual(
        outcome(() => legacyAllocation.allocateVnd(totalVnd, [...lines])),
      );
    }),
    { numRuns: 1000 },
  );
});

it('asks for the same deposit and upfront amounts as the shop does today', async () => {
  expect(domain.PAYMENT_PLANS).toEqual(legacyPayment.PAYMENT_PLANS);
  expect(domain.MIN_DEPOSIT_PERCENT).toBe(legacyPayment.MIN_DEPOSIT_PERCENT);
  const plan = fc.constantFrom(...domain.PAYMENT_PLANS);
  const offered = fc.oneof(fc.constant(undefined), vnd, fc.anything());
  await fc.assert(
    fc.property(plan, anyAmount, offered, anyAmount, anyAmount, (chosen, totalVnd, depositVnd, basisVnd, floorVnd) => {
      expect(domain.minimumDepositVnd(totalVnd)).toBe(legacyPayment.minimumDepositVnd(totalVnd));
      expect(domain.depositDueVnd(totalVnd, basisVnd, floorVnd)).toBe(
        legacyPayment.depositDueVnd(totalVnd, basisVnd, floorVnd),
      );
      expect(domain.depositDueVnd(totalVnd)).toBe(legacyPayment.depositDueVnd(totalVnd));
      expect(domain.upfrontDueVnd(chosen, totalVnd, depositVnd, basisVnd, floorVnd)).toBe(
        legacyPayment.upfrontDueVnd(chosen, totalVnd, depositVnd, basisVnd, floorVnd),
      );
    }),
    { numRuns: 1000 },
  );
});

it('recognizes the same plans and writes the same transfer memo', async () => {
  await fc.assert(
    fc.property(fc.oneof(fc.constantFrom('deposit', 'full', 'cod'), fc.anything()), fc.nat(), (value, orderId) => {
      expect(domain.isPaymentPlan(value)).toBe(legacyPayment.isPaymentPlan(value));
      expect(domain.transferMemo(orderId)).toBe(legacyPayment.transferMemo(orderId));
    }),
  );
});

/** `safeSalePercent` of the shop, whose own file needs a library this package does not have. */
const isSafeInShop = (listVnd: number, unitCostVnd: number, percent: number) =>
  percent >= 1 &&
  percent <= legacyPricing.VOUCHER_MAX_PERCENT &&
  legacyPricing.evaluateVoucher({ discountPercent: percent, profitGuard: true }, [
    { productId: 1, sku: 'SALE', unitPriceVnd: listVnd, unitCostVnd, quantity: 1 },
  ]).eligible;

it('prices and limits sales like the shop does today', async () => {
  const price = fc.integer({ min: 0, max: 5_000_000 });
  await fc.assert(
    fc.property(vnd, price, price, fc.integer({ min: -1, max: 27 }), (amountVnd, listVnd, costVnd, percent) => {
      expect(domain.listPriceVnd(amountVnd)).toBe(legacyPricing.webListPrice(amountVnd));
      expect(domain.memberPriceVnd(amountVnd)).toBe(legacyPricing.memberPrice(amountVnd));
      expect(domain.isSafeSalePercent(listVnd, costVnd, percent)).toBe(isSafeInShop(listVnd, costVnd, percent));
    }),
    { numRuns: 5000 },
  );
});

it('writes web addresses like the shop does today', async () => {
  const letters = fc.constantFrom(...'Đđaáàảãạăắâấeêếiíoôơớuưứyý 1/-—·★AB'.split(''));
  await fc.assert(
    fc.property(fc.oneof(fc.string({ unit: letters }), fc.string({ unit: 'grapheme' })), (text) => {
      expect(domain.slugify(text)).toBe(toSlug(text));
    }),
    { numRuns: 2000 },
  );
});

it('gives a member the same tier and rank benefit as the shop does today', async () => {
  await fc.assert(
    fc.property(fc.integer({ min: -100, max: 12_000 }), (points) => {
      const tier = domain.memberTier(points);
      const legacy = legacyLoyalty.loyaltyBalances([{ balanceDelta: 0, lifetimeDelta: points, usedDelta: 0 }]);
      expect({ name: tier.name, points: tier.points }).toEqual(legacy.tier);
      const rank = legacyVoucher.rankBenefitFor(legacy.lifetime);
      expect(tier.benefit).toEqual(rank && { code: rank.code, bps: rank.bps, capVnd: rank.capVnd });
      for (const { name } of domain.MEMBER_TIERS)
        expect(domain.isTierAtLeast(tier.name, name)).toBe(legacyPromotions.tierAtLeast(tier.name, name));
    }),
  );
});

it('accepts the same voucher policies as the shop does today', async () => {
  const defaults = legacyVoucher.DEFAULT_VOUCHER_POLICY;
  expect(domain.DEFAULT_VOUCHER_POLICY).toEqual(defaults);
  const around = (value: number) =>
    fc.oneof({ weight: 8, arbitrary: fc.integer({ min: value, max: value + 100 }) }, fc.nat(11_000), fc.anything());
  const settings = fc.record({
    keepPlainBps: around(defaults.keepPlainBps),
    keepStackBps: around(defaults.keepStackBps),
    minimumProfitVnd: around(defaults.minimumProfitVnd),
    minimumMarginBps: around(defaults.minimumMarginBps),
    feeBps: around(defaults.feeBps),
    pointReserveVnd: around(defaults.pointReserveVnd),
    pricingApproval: fc.constantFrom('recorded', 'required', 'none', undefined),
  });
  await fc.assert(
    fc.property(settings, (raw) => {
      expect(outcome(() => domain.parseVoucherPolicy(raw))).toEqual(
        outcome(() => legacyVoucher.parseVoucherPolicy(raw)),
      );
    }),
    { numRuns: 2000 },
  );
});

const toLegacyCheckout = (input: domain.ICheckoutInput): legacyPromotions.CheckoutBenefitsInput => {
  const { voucher, rank, freeShipping } = input;
  return {
    lines: input.lines.map(({ regularPriceVnd, isShopOwned, voucherBuybackVnd, ...line }) => ({
      ...line,
      unitCostVnd: voucherBuybackVnd ?? 0,
      standardListPriceVnd: regularPriceVnd,
      shopOwned: isShopOwned,
    })),
    voucher: voucher && {
      code: 'CODE',
      ...(voucher.fixedVnd === null
        ? { kind: 'PERCENT', bps: voucher.percentBps }
        : { kind: 'FIXED', amountVnd: voucher.fixedVnd }),
      capVnd: voucher.capVnd,
      minimumOrderVnd: voucher.minimumOrderVnd,
      cartType: voucher.cartType,
      eligibleSkus: voucher.eligibleSkus,
      excludedSkus: voucher.excludedSkus,
      guarded: voucher.isGuarded,
    },
    approvedVoucher:
      input.campaignDiscountVnd === null ? null : { code: 'AGENT', discountVnd: input.campaignDiscountVnd },
    rank: legacyVoucher.RANK_BENEFITS.find(({ code }) => code === rank?.code) ?? null,
    freeship: freeShipping && {
      minOrderVnd: freeShipping.minimumOrderVnd,
      maxShippingVnd: freeShipping.maximumVnd,
      guarded: freeShipping.isGuarded,
    },
    shippingFeeVnd: input.shippingFeeVnd,
    policy: input.policy,
  };
};

/** Free shipping would take the rank benefit away: one cart in 3,000 does, so a run could miss it. */
const CART_OF_RARE_REFUSAL: domain.ICheckoutInput = {
  lines: [
    {
      sku: 'A',
      quantity: 2,
      listPriceVnd: 37_422,
      regularPriceVnd: 37_422,
      voucherBuybackVnd: 20_582,
      isShopOwned: true,
    },
  ],
  voucher: {
    ...{ percentBps: 400, fixedVnd: null, capVnd: 537_227, minimumOrderVnd: 0 },
    ...{ cartType: 'any', eligibleSkus: null, excludedSkus: null, isGuarded: false },
  },
  campaignDiscountVnd: 1,
  rank: { code: 'MU-RANK06', bps: 200, capVnd: 100_000 },
  freeShipping: { minimumOrderVnd: 0, maximumVnd: 30_000, isGuarded: true },
  shippingFeeVnd: 18_000,
  policy: {
    ...{ keepPlainBps: 9478, keepStackBps: 7618, minimumProfitVnd: 14, minimumMarginBps: 2497 },
    ...{ feeBps: 172, pointReserveVnd: 1125, pricingApproval: 'recorded' },
  },
};

// 20,000 carts take longer than the usual five seconds next to the other checks of `pnpm check`.
it(
  'gives a cart the same voucher, rank benefit and free shipping as the shop does today',
  { timeout: 60_000 },
  async () => {
    const seen = new Set<string>();
    await fc.assert(
      fc.property(checkoutInputs, (input) => {
        // The previous engine only blocked missing costs on guarded codes. Require that check on missing buybacks.
        const missing = input.lines.filter(
          (line) => line.isShopOwned && line.quantity > 0 && line.voucherBuybackVnd === null,
        );
        const { voucher, freeShipping } = input;
        const hasMissingInScope =
          voucher &&
          missing.some(
            ({ sku }) =>
              (!voucher.eligibleSkus?.length || voucher.eligibleSkus.includes(sku)) &&
              !voucher.excludedSkus?.includes(sku),
          );
        const checked = hasMissingInScope ? { ...input, voucher: { ...voucher, isGuarded: true } } : input;
        const initial = legacyPromotions.evaluateCheckout(toLegacyCheckout(checked));
        // A shipping code now requires a buyback for every shop item, even outside a scoped main code.
        const isShippingBlocked =
          freeShipping &&
          missing.length > 0 &&
          !['SKU_INELIGIBLE', 'MINIMUM_ORDER', 'NO_SHIPPING_FEE'].includes(initial.freeshipRefusal ?? '');
        const legacy = isShippingBlocked
          ? {
              ...legacyPromotions.evaluateCheckout(toLegacyCheckout({ ...checked, freeShipping: null })),
              freeshipRefusal: 'MISSING_DATA',
            }
          : initial;
        const benefits = domain.evaluateCheckout(input);
        expect(benefits).toEqual({
          evaluation: legacy.evaluation && {
            refusal: null,
            rankRefusal: legacy.evaluation.rankReason,
            isRankApplied: legacy.evaluation.status === 'STACK_VALID',
            listTotalVnd: legacy.evaluation.listTotalVnd,
            voucherDiscountVnd: legacy.evaluation.primaryDiscountVnd,
            rankDiscountVnd: legacy.evaluation.rankDiscountVnd,
            earnedPoints: legacy.evaluation.earnedPoints,
            standardProfitVnd: legacy.evaluation.standardProfitVnd,
            plainProfitVnd: legacy.evaluation.plainProfitVnd,
            stackProfitVnd: legacy.evaluation.stackProfitVnd,
          },
          voucherDiscountVnd: legacy.voucherDiscountVnd,
          voucherRefusal: legacy.voucherRefusal,
          rankDiscountVnd: legacy.rankDiscountVnd,
          rankRefusal: legacy.rankRefusal,
          shippingDiscountVnd: legacy.shippingDiscountVnd,
          freeShippingRefusal: legacy.freeshipRefusal,
        });
        for (const [key, value] of Object.entries(benefits)) if (value) seen.add(key);
        for (const refusal of [benefits.voucherRefusal, benefits.freeShippingRefusal]) if (refusal) seen.add(refusal);
      }),
      { numRuns: 20_000, examples: [[CART_OF_RARE_REFUSAL]] },
    );
    // The generated carts reach every rule, not only the first refusal.
    expect([...seen].sort()).toEqual([
      'CART_TYPE',
      'INSUFFICIENT_PROFIT_75',
      'INSUFFICIENT_PROFIT_80',
      'MINIMUM_ORDER',
      'MIN_ABSOLUTE_PROFIT',
      'MIN_MARGIN',
      'MISSING_DATA',
      'NO_SHIPPING_FEE',
      'NO_STANDARD_PROFIT',
      'SKU_INELIGIBLE',
      'evaluation',
      'freeShippingRefusal',
      'rankDiscountVnd',
      'rankRefusal',
      'shippingDiscountVnd',
      'voucherDiscountVnd',
      'voucherRefusal',
    ]);
  },
);

/** `couponDiscount` of today's CouponService for a code of the agent; the service itself needs the database. */
const legacyCampaignDiscount = (percent: number, lines: readonly domain.ICampaignLine[]): number | null => {
  if (lines.some(({ isInSaleEvent }) => isInSaleEvent)) {
    const evaluation = legacyPricing.evaluateVoucher(
      { discountPercent: percent, profitGuard: true },
      lines.map((line) => ({
        productId: line.productId,
        sku: '',
        unitPriceVnd: line.salePriceVnd,
        ...(line.isInSaleEvent ? { referenceListPriceVnd: line.listPriceVnd } : {}),
        quantity: line.quantity,
        unitCostVnd: line.unitCostVnd,
      })),
    );
    return evaluation.eligible ? evaluation.discountVnd : null;
  }
  const subtotal = lines.reduce((total, line) => total + line.salePriceVnd * line.quantity, 0);
  const allowed = lines.reduce((total, line) => {
    const room = Math.max(0, (line.listPriceVnd * 50) / 100 - (line.listPriceVnd - line.salePriceVnd));
    return total + Math.min((line.salePriceVnd * line.quantity * percent) / 100, room * line.quantity);
  }, 0);
  return Math.min(Math.round((subtotal * percent) / 100), Math.floor(allowed));
};

it('takes the same amount off for a code of the agent as the shop does today', async () => {
  const seen = { refused: 0, inSale: 0, plain: 0 };
  await fc.assert(
    fc.property(fc.integer({ min: 1, max: 60 }), campaignLines, (percent, lines) => {
      const discountVnd = domain.campaignDiscountVnd(percent, lines);
      expect(discountVnd).toBe(legacyCampaignDiscount(percent, lines));
      if (discountVnd === null) seen.refused += 1;
      else seen[lines.some(({ isInSaleEvent }) => isInSaleEvent) ? 'inSale' : 'plain'] += 1;
    }),
    { numRuns: 5000 },
  );
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(100);
});

it('recognises a saved address like the shop does today', async () => {
  // Not a plain import: what this file imports does not compile with the rules of this package.
  const legacyFulfillment = await vi.importActual<
    Pick<typeof domain, 'savedAddressKey' | 'formatDeliveryAddress' | 'isTwoLevelAddress'>
  >('../../../apps/web-ecommerce/src/shared/fulfillment.js');
  const text = fc.constantFrom('', 'Bến Nghé', 'BẾN  NGHÉ.', 'bến nghé', 'Quận 1', '12, Lê Lợi', '12 lê lợi');
  const phone = fc.constantFrom('0901234567', '+84 901 234 567', '84901234567', '0901.234.567', '8490123456');
  const code = fc.constantFrom('760', '26734', 'P29', 'P29C0120', 'p29c1');
  const delivery = fc.record({
    provinceCode: code,
    provinceName: text,
    districtCode: code,
    districtName: text,
    communeCode: code,
    communeName: text,
    street: text,
    latitude: fc.constant(null),
    longitude: fc.constant(null),
  });
  const recipient = fc.record({
    recipientName: text,
    phone,
    address: text,
    ward: fc.option(text),
    district: fc.option(text),
    city: text,
  });
  await fc.assert(
    fc.property(recipient, delivery, fc.boolean(), (person, address, isText) => {
      const place = isText ? null : address;
      expect(domain.savedAddressKey(person, place)).toBe(legacyFulfillment.savedAddressKey(person, place));
      expect(domain.formatDeliveryAddress(address)).toBe(legacyFulfillment.formatDeliveryAddress(address));
      expect(domain.isTwoLevelAddress(address)).toBe(legacyFulfillment.isTwoLevelAddress(address));
    }),
    { numRuns: 2000 },
  );
});
