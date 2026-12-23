// Voucher rules v6.2: one main voucher and at most one rank benefit, both computed on the same list price R, behind two
// profit checks. The standard profit L10 is the profit when the customer pays 90% of R.
//   1. voucher alone:   profit ≥ 80% of L10, ≥ 50,000 VND and ≥ 5% of the goods money paid
//   2. voucher + rank:  profit ≥ 75% of L10 and the same floors, only after the voucher passed alone
import type { IRankBenefit } from './member-tier.js';
import { roundedRatio } from './rounding.js';
import { earnedPoints, type IVoucherPolicy, profitVnd } from './voucher-policy.js';

export const VOUCHER_RULE_VERSION = 'v6.2';
const STANDARD_PAID_BPS = 9000;

export type VoucherRefusal =
  | 'SKU_INELIGIBLE'
  | 'MISSING_DATA'
  | 'MINIMUM_ORDER'
  | 'CART_TYPE'
  | 'NO_STANDARD_PROFIT'
  | 'INSUFFICIENT_PROFIT_80'
  | 'INSUFFICIENT_PROFIT_75'
  | 'MIN_ABSOLUTE_PROFIT'
  | 'MIN_MARGIN';

export interface IVoucherLine {
  readonly sku: string;
  readonly quantity: number;
  /** What one unit costs the customer before vouchers; `null` when the shop has no approved price for it. */
  readonly listPriceVnd: number | null;
  /** The regular price during a sale event: a sale and a voucher together must keep the profit of the regular price. */
  readonly regularPriceVnd: number;
  /** 0 when the shop does not know it. */
  readonly unitCostVnd: number;
  /** Goods of a partner take no benefit of the shop. */
  readonly isShopOwned: boolean;
}

export interface IVoucher {
  readonly percentBps: number;
  /** Takes the place of the percentage. */
  readonly fixedVnd: number | null;
  readonly capVnd: number | null;
  readonly minimumOrderVnd: number;
  /** `single`: exactly one product; `basket`: two or more. */
  readonly cartType: 'any' | 'single' | 'basket';
  readonly eligibleSkus: readonly string[] | null;
  readonly excludedSkus: readonly string[] | null;
  /** `false` for the codes the owner exempted: they apply without the profit checks. */
  readonly isGuarded: boolean;
}

export interface IVoucherEvaluation {
  readonly refusal: VoucherRefusal | null;
  /** Why a rank benefit the customer has was not added. */
  readonly rankRefusal: VoucherRefusal | null;
  readonly isRankApplied: boolean;
  /** R of the lines the voucher counts. */
  readonly listTotalVnd: number;
  readonly voucherDiscountVnd: number;
  readonly rankDiscountVnd: number;
  readonly earnedPoints: number;
  /** For staff only, never shown to customers. */
  readonly standardProfitVnd: number;
  readonly plainProfitVnd: number;
  readonly stackProfitVnd: number | null;
}

interface IVoucherInput {
  readonly lines: readonly IVoucherLine[];
  readonly voucher: IVoucher;
  readonly rank: IRankBenefit | null;
  /** Shipping the shop pays: a cost of the promotion, so it lowers every profit but the standard one. */
  readonly giftVnd: number;
  readonly policy: IVoucherPolicy;
}

const sum = (lines: readonly IVoucherLine[], value: (line: IVoucherLine) => number): number =>
  lines.reduce((total, line) => total + value(line) * line.quantity, 0);

const countsFor = ({ eligibleSkus, excludedSkus }: IVoucher, { sku, quantity, isShopOwned }: IVoucherLine): boolean =>
  isShopOwned && quantity > 0 && (!eligibleSkus?.length || eligibleSkus.includes(sku)) && !excludedSkus?.includes(sku);

/** The refusals that need no profit. Anything the shop does not know refuses the voucher. */
const termsRefusal = (voucher: IVoucher, lines: readonly IVoucherLine[], listTotalVnd: number) => {
  if (listTotalVnd <= 0) return 'SKU_INELIGIBLE';
  if (lines.some(({ listPriceVnd }) => !listPriceVnd || listPriceVnd < 0)) return 'MISSING_DATA';
  if (voucher.isGuarded && !hasEveryCost(lines)) return 'MISSING_DATA';
  if (voucher.minimumOrderVnd > listTotalVnd) return 'MINIMUM_ORDER';
  const products = new Set(lines.map(({ sku }) => sku)).size;
  if (voucher.cartType === 'single' && products !== 1) return 'CART_TYPE';
  if (voucher.cartType === 'basket' && products < 2) return 'CART_TYPE';
  return null;
};

const hasEveryCost = (lines: readonly IVoucherLine[]): boolean => lines.every(({ unitCostVnd }) => unitCostVnd > 0);

export const evaluateVoucher = ({ voucher, rank, giftVnd, policy, ...input }: IVoucherInput): IVoucherEvaluation => {
  const lines = input.lines.filter((line) => countsFor(voucher, line));
  const listTotalVnd = sum(lines, ({ listPriceVnd }) => listPriceVnd ?? 0);
  const costVnd = sum(lines, ({ unitCostVnd }) => unitCostVnd);
  const regularVnd = sum(lines, ({ regularPriceVnd }) => regularPriceVnd);
  const standardProfitVnd = profitVnd(roundedRatio(regularVnd * STANDARD_PAID_BPS, 10_000), costVnd, 0, policy);

  const wantedVnd = voucher.fixedVnd ?? roundedRatio(listTotalVnd * voucher.percentBps, 10_000);
  const voucherDiscountVnd = Math.max(0, Math.min(wantedVnd, voucher.capVnd ?? wantedVnd, listTotalVnd));
  const plainPaidVnd = listTotalVnd - voucherDiscountVnd;
  const plainProfitVnd = profitVnd(plainPaidVnd, costVnd, giftVnd, policy);

  const floorRefusal = (
    keptVnd: number,
    paidVnd: number,
    keepBps: number,
    shareRefusal: VoucherRefusal,
  ): VoucherRefusal | null => {
    if (keptVnd * 10_000 < keepBps * standardProfitVnd) return shareRefusal;
    if (keptVnd < policy.minimumProfitVnd) return 'MIN_ABSOLUTE_PROFIT';
    return keptVnd * 10_000 < policy.minimumMarginBps * paidVnd ? 'MIN_MARGIN' : null;
  };
  const guardRefusal = (): VoucherRefusal | null => {
    if (!voucher.isGuarded) return null;
    if (standardProfitVnd <= 0) return 'NO_STANDARD_PROFIT';
    return floorRefusal(plainProfitVnd, plainPaidVnd, policy.keepPlainBps, 'INSUFFICIENT_PROFIT_80');
  };

  const refused: IVoucherEvaluation = {
    refusal: termsRefusal(voucher, lines, listTotalVnd) ?? guardRefusal(),
    rankRefusal: null,
    isRankApplied: false,
    listTotalVnd,
    voucherDiscountVnd: 0,
    rankDiscountVnd: 0,
    earnedPoints: earnedPoints(listTotalVnd),
    standardProfitVnd,
    plainProfitVnd,
    stackProfitVnd: null,
  };
  if (refused.refusal) return refused;

  const alone = { ...refused, voucherDiscountVnd, earnedPoints: earnedPoints(plainPaidVnd) };
  if (!rank) return alone;
  // An exempted code got here without a cost or a standard profit, but the rank benefit is always measured.
  if (!hasEveryCost(lines)) return { ...alone, rankRefusal: 'MISSING_DATA' };
  if (standardProfitVnd <= 0) return { ...alone, rankRefusal: 'NO_STANDARD_PROFIT' };
  const rankDiscountVnd = Math.min(roundedRatio(listTotalVnd * rank.bps, 10_000), rank.capVnd, plainPaidVnd);
  const stackPaidVnd = plainPaidVnd - rankDiscountVnd;
  const stackProfitVnd = profitVnd(stackPaidVnd, costVnd, giftVnd, policy);
  const rankRefusal = floorRefusal(stackProfitVnd, stackPaidVnd, policy.keepStackBps, 'INSUFFICIENT_PROFIT_75');
  if (rankRefusal) return { ...alone, rankRefusal, stackProfitVnd };
  return { ...alone, isRankApplied: true, rankDiscountVnd, earnedPoints: earnedPoints(stackPaidVnd), stackProfitVnd };
};
