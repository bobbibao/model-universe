import {
  evaluateVoucher,
  type IVoucher,
  type IVoucherLine,
  type IVoucherPolicy,
  listPriceVnd,
  MEMBER_TIERS,
  type MemberTierName,
  memberPriceVnd,
  voucherBuybackVnd,
  VOUCHER_RULE_VERSION,
  type VoucherRefusal,
} from '@mu/domain';

const MIN_PERCENT = 8;
const MAX_PERCENT = 25;
const SAMPLES = 10;

const voucherOf = (terms: Partial<IVoucher>): IVoucher => ({
  percentBps: 0,
  fixedVnd: null,
  capVnd: null,
  minimumOrderVnd: 0,
  cartType: 'any',
  eligibleSkus: null,
  excludedSkus: null,
  isGuarded: true,
  ...terms,
});
/** What every member gets without a better code. */
const STANDARD = voucherOf({ percentBps: 1000 });
const BEST_RANK = MEMBER_TIERS[MEMBER_TIERS.length - 1]?.benefit ?? null;

interface IPercentLimit {
  readonly percent: number;
  readonly discountVnd: number;
  readonly profitVnd: number;
  readonly isAllowed: boolean;
  /** The tiers whose benefit fits on top. */
  readonly stacksWith: readonly MemberTierName[];
}

/** What a voucher may take off one product. */
export interface IVoucherLimits {
  readonly ruleVersion: string;
  readonly listPriceVnd: number;
  readonly memberPriceVnd: number;
  readonly voucherBuybackVnd: number;
  readonly standardProfitVnd: number;
  readonly minimumProfitVnd: number;
  /** The least a customer has to pay. */
  readonly minimumPaymentVnd: number;
  readonly maximumDiscountVnd: number;
  readonly maximumDiscountBps: number;
  readonly percents: readonly IPercentLimit[];
}

export const voucherLimits = (listVnd: number, sku: string, policy: IVoucherPolicy): IVoucherLimits | null => {
  const buybackVnd = voucherBuybackVnd(listVnd, sku, policy);
  if (buybackVnd === null) return null;
  const lines = [
    {
      sku,
      quantity: 1,
      listPriceVnd: listVnd,
      regularPriceVnd: listVnd,
      voucherBuybackVnd: buybackVnd,
      isShopOwned: true,
    },
  ];
  const evaluate = (terms: Partial<IVoucher>, rank: typeof BEST_RANK = null) =>
    evaluateVoucher({ lines, voucher: voucherOf(terms), rank, giftVnd: 0, policy });
  const { standardProfitVnd } = evaluate({ fixedVnd: 0 });

  // Profit falls as the discount grows, so the largest discount that passes is found by halving.
  let maximumDiscountVnd = 0;
  let refusedVnd = listVnd + 1;
  while (refusedVnd - maximumDiscountVnd > 1) {
    const middleVnd = Math.floor((maximumDiscountVnd + refusedVnd) / 2);
    if (evaluate({ fixedVnd: middleVnd }).refusal) refusedVnd = middleVnd;
    else maximumDiscountVnd = middleVnd;
  }

  return {
    ruleVersion: VOUCHER_RULE_VERSION,
    listPriceVnd: listVnd,
    memberPriceVnd: memberPriceVnd(listVnd),
    voucherBuybackVnd: buybackVnd,
    standardProfitVnd,
    minimumProfitVnd: Math.max(Math.ceil((standardProfitVnd * policy.keepPlainBps) / 10_000), policy.minimumProfitVnd),
    minimumPaymentVnd: listVnd - maximumDiscountVnd,
    maximumDiscountVnd,
    maximumDiscountBps: Math.floor((maximumDiscountVnd * 10_000) / listVnd),
    percents: Array.from({ length: MAX_PERCENT - MIN_PERCENT + 1 }, (_, index) => {
      const percent = MIN_PERCENT + index;
      const terms = { percentBps: percent * 100 };
      const { refusal, voucherDiscountVnd, plainProfitVnd } = evaluate(terms);
      return {
        percent,
        discountVnd: voucherDiscountVnd || Math.round((listVnd * percent) / 100),
        profitVnd: plainProfitVnd,
        isAllowed: refusal === null,
        stacksWith: MEMBER_TIERS.filter(({ benefit }) => benefit && evaluate(terms, benefit).isRankApplied).map(
          ({ name }) => name,
        ),
      };
    }),
  };
};

/** The list price at which a member pays exactly this. */
export const pricesForMember = (targetMemberVnd: number) => {
  const listVnd = listPriceVnd(targetMemberVnd);
  return { listPriceVnd: listVnd, memberPriceVnd: memberPriceVnd(listVnd) };
};

interface ISimulatedGoods {
  readonly name: string;
  readonly line: IVoucherLine;
}

export interface IVoucherSimulation {
  readonly ruleVersion: string;
  readonly evaluated: number;
  readonly eligible: number;
  /** With the benefit of the highest tier on top. */
  readonly stacking: number;
  /** How many products each reason refuses. */
  readonly refusals: Readonly<Partial<Record<VoucherRefusal, number>>>;
  readonly averageDiscountVnd: number;
  /** When one of each product is sold with the code. */
  readonly discountVnd: number;
  readonly profitVnd: number;
  /** Of the standard profit. */
  readonly profitLossBps: number;
  readonly betterThanStandard: number;
  /** `false` when most products cannot take the code: it should not be offered for the whole catalogue. */
  readonly isFitForCatalogue: boolean;
  readonly samples: readonly {
    readonly sku: string;
    readonly name: string;
    readonly priceVnd: number;
    readonly voucherBuybackVnd: number | null;
    readonly discountVnd: number;
    readonly profitVnd: number;
    readonly profitLossBps: number;
    readonly isStacking: boolean;
  }[];
}

const lossBps = (standardVnd: number, keptVnd: number): number =>
  Math.round(((standardVnd - keptVnd) * 10_000) / standardVnd);

/** The code on each product alone, whatever its minimum order is. */
export const simulateVoucher = (
  voucher: IVoucher,
  goods: readonly ISimulatedGoods[],
  policy: IVoucherPolicy,
): IVoucherSimulation => {
  const terms = { ...voucher, minimumOrderVnd: 0 };
  const refusals: Partial<Record<VoucherRefusal, number>> = {};
  const passed = goods.flatMap(({ name, line }) => {
    const input = { lines: [line], giftVnd: 0, policy };
    const evaluation = evaluateVoucher({ ...input, voucher: terms, rank: BEST_RANK });
    if (evaluation.refusal) {
      refusals[evaluation.refusal] = (refusals[evaluation.refusal] ?? 0) + 1;
      return [];
    }
    const standard = evaluateVoucher({ ...input, voucher: STANDARD, rank: null });
    return { name, line, evaluation, isBetter: evaluation.voucherDiscountVnd > standard.voucherDiscountVnd };
  });
  const sum = (value: (sale: (typeof passed)[number]) => number) =>
    passed.reduce((total, sale) => total + value(sale), 0);
  const discountVnd = sum(({ evaluation }) => evaluation.voucherDiscountVnd);
  const profitVnd = sum(({ evaluation }) => evaluation.plainProfitVnd);
  const standardVnd = sum(({ evaluation }) => evaluation.standardProfitVnd);
  return {
    ruleVersion: VOUCHER_RULE_VERSION,
    evaluated: goods.length,
    eligible: passed.length,
    stacking: passed.filter(({ evaluation }) => evaluation.isRankApplied).length,
    refusals,
    averageDiscountVnd: passed.length ? Math.round(discountVnd / passed.length) : 0,
    discountVnd,
    profitVnd,
    profitLossBps: standardVnd > 0 ? lossBps(standardVnd, profitVnd) : 0,
    betterThanStandard: passed.filter(({ isBetter }) => isBetter).length,
    isFitForCatalogue: goods.length > 0 && passed.length * 2 >= goods.length,
    samples: passed.slice(0, SAMPLES).map(({ name, line, evaluation }) => ({
      sku: line.sku,
      name,
      priceVnd: line.listPriceVnd ?? 0,
      voucherBuybackVnd: line.voucherBuybackVnd,
      discountVnd: evaluation.voucherDiscountVnd,
      profitVnd: evaluation.plainProfitVnd,
      profitLossBps:
        evaluation.standardProfitVnd > 0
          ? Math.max(0, lossBps(evaluation.standardProfitVnd, evaluation.plainProfitVnd))
          : 10_000,
      isStacking: evaluation.isRankApplied,
    })),
  };
};
