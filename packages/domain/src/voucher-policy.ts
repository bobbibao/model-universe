// The profit guard of every voucher (rules v6.2):
//   Profit(P) = P × (1 − fee) − cost − gift − points(P) × reserve
// Whole VND, rounded half up; shares are basis points.
import { memberPriceVnd } from './sale-price.js';
import { roundedRatio } from './rounding.js';

export const POINT_UNIT_VND = 40_000;

/** `recorded`: the published price counts unless an approved price differs. `required`: only an approved price does. */
const PRICING_APPROVALS = ['recorded', 'required'] as const;

export interface IVoucherPolicy {
  /** Approved prices for vouchers on goods above the automatic range, by exact SKU. */
  readonly buybackBySkuVnd?: Readonly<Record<string, number>>;
  /** Share of the standard profit a voucher alone must keep. */
  readonly keepPlainBps: number;
  /** The same with the rank benefit on top. */
  readonly keepStackBps: number;
  readonly minimumProfitVnd: number;
  /** Of the goods money paid. */
  readonly minimumMarginBps: number;
  readonly feeBps: number;
  /** Set aside for each point the order will earn. */
  readonly pointReserveVnd: number;
  readonly pricingApproval: (typeof PRICING_APPROVALS)[number];
}

export const DEFAULT_VOUCHER_POLICY: IVoucherPolicy = {
  keepPlainBps: 8000,
  keepStackBps: 7500,
  minimumProfitVnd: 50_000,
  minimumMarginBps: 500,
  feeBps: 0,
  pointReserveVnd: 1120,
  pricingApproval: 'recorded',
};

export const parseVoucherBuybacks = (prices: unknown): Readonly<Record<string, number>> | null => {
  if (!prices || typeof prices !== 'object' || Array.isArray(prices)) return null;
  const entries: [string, unknown][] = Object.entries(prices);
  const isValid = entries.every(
    ([sku, amount]) =>
      sku.length > 0 &&
      sku.length <= 255 &&
      sku.trim() === sku &&
      typeof amount === 'number' &&
      Number.isSafeInteger(amount) &&
      amount > 0 &&
      amount <= 2_000_000_000,
  );
  return isValid ? Object.fromEntries(entries.map(([sku, amount]) => [sku, Number(amount)])) : null;
};

export const MAX_AUTO_VOUCHER_PRICE_VND = 5_000_000;
const VOUCHER_DEDUCTIONS = [
  [500_000, 100_000],
  [1_000_000, 200_000],
  [1_500_000, 250_000],
  [2_000_000, 350_000],
  [3_000_000, 450_000],
  [MAX_AUTO_VOUCHER_PRICE_VND, 500_000],
] as const;

/** Use the web list price before temporary discounts. The shop's actual buyback offer is a separate rule. */
export const voucherBuybackVnd = (listVnd: number, sku: string, policy: IVoucherPolicy): number | null => {
  const memberVnd = memberPriceVnd(listVnd);
  const tier = VOUCHER_DEDUCTIONS.find(([upperVnd]) => memberVnd <= upperVnd);
  if (tier) return memberVnd >= tier[1] ? memberVnd - tier[1] : null;
  const amount = policy.buybackBySkuVnd?.[sku];
  return typeof amount === 'number' ? amount : null;
};

/** Settings may only be as strict as v6.2 or stricter; lowering a guard needs a new rule version. Throws otherwise. */
export const parseVoucherPolicy = (settings: Readonly<Record<string, unknown>>): IVoucherPolicy => {
  const whole = (key: Exclude<keyof IVoucherPolicy, 'pricingApproval' | 'buybackBySkuVnd'>, max: number): number => {
    const value = settings[key];
    const min = DEFAULT_VOUCHER_POLICY[key];
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max)
      throw new Error(`${key} must be a whole number from ${min} to ${max}.`);
    return value;
  };
  const keepPlainBps = whole('keepPlainBps', 10_000);
  const limits = {
    keepPlainBps,
    keepStackBps: whole('keepStackBps', keepPlainBps),
    minimumProfitVnd: whole('minimumProfitVnd', 10_000_000),
    minimumMarginBps: whole('minimumMarginBps', 5000),
    feeBps: whole('feeBps', 2000),
    pointReserveVnd: whole('pointReserveVnd', 10_000),
  };
  const pricingApproval = PRICING_APPROVALS.find((value) => value === settings.pricingApproval);
  if (!pricingApproval) throw new Error(`pricingApproval must be one of ${PRICING_APPROVALS.join(', ')}.`);
  if (settings.buybackBySkuVnd === undefined) return { ...limits, pricingApproval };
  const buybackBySkuVnd = parseVoucherBuybacks(settings.buybackBySkuVnd);
  if (!buybackBySkuVnd) throw new Error('Enter a positive whole VND amount for each SKU.');
  return { ...limits, pricingApproval, buybackBySkuVnd };
};

/** One point per whole 40,000 VND of goods money paid after every benefit. */
export const earnedPoints = (paidVnd: number): number => Math.floor(Math.max(0, paidVnd) / POINT_UNIT_VND);

export const profitVnd = (paidVnd: number, costVnd: number, giftVnd: number, policy: IVoucherPolicy): number =>
  paidVnd -
  roundedRatio(paidVnd * policy.feeBps, 10_000) -
  costVnd -
  giftVnd -
  earnedPoints(paidVnd) * policy.pointReserveVnd;
