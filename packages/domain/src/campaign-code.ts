// Codes of the growth agent. They follow the limits approved for the agent and the legal limit, not the voucher rules.
import { roundedRatio } from './rounding.js';
import { memberPriceVnd } from './sale-price.js';

/** Decree 81/2018, amended by 128/2024: a sale and a code together take at most half of the list price. */
const LEGAL_MAX_PERCENT = 50;
export const KEPT_PROFIT_BPS = { single: 8000, basket: 7800 } as const;

export interface ICampaignLine {
  readonly productId: number;
  readonly quantity: number;
  readonly listPriceVnd: number;
  readonly salePriceVnd: number;
  readonly isInSaleEvent: boolean;
  /** 0 when the shop does not know it. */
  readonly unitCostVnd: number;
}

const sum = (lines: readonly ICampaignLine[], value: (line: ICampaignLine) => number): number =>
  lines.reduce((total, line) => total + value(line) * line.quantity, 0);

/** During a sale event of the shop the code must keep the profit floor of the regular price. */
const discountInSaleEventVnd = (percent: number, lines: readonly ICampaignLine[], subtotalVnd: number) => {
  const costVnd = sum(lines, ({ unitCostVnd }) => unitCostVnd);
  const regularPrice = (line: ICampaignLine) => (line.isInSaleEvent ? line.listPriceVnd : line.salePriceVnd);
  const standardProfitVnd = sum(lines, (line) => memberPriceVnd(regularPrice(line))) - costVnd;
  if (subtotalVnd < 1 || standardProfitVnd <= 0 || lines.some(({ unitCostVnd }) => unitCostVnd <= 0)) return null;
  const isBasket = new Set(lines.map(({ productId }) => productId)).size > 1;
  const keptBps = isBasket ? KEPT_PROFIT_BPS.basket : KEPT_PROFIT_BPS.single;
  const discountVnd = Math.min(roundedRatio(subtotalVnd * percent, 100), subtotalVnd);
  return subtotalVnd - discountVnd - costVnd < Math.ceil((standardProfitVnd * keptBps) / 10_000) ? null : discountVnd;
};

/** What the code takes off these goods of the shop, or `null` when it does not apply to them. */
export const campaignDiscountVnd = (percent: number, lines: readonly ICampaignLine[]): number | null => {
  const subtotalVnd = sum(lines, ({ salePriceVnd }) => salePriceVnd);
  if (lines.some(({ isInSaleEvent }) => isInSaleEvent)) return discountInSaleEventVnd(percent, lines, subtotalVnd);
  const allowedVnd = lines.reduce((total, { listPriceVnd, salePriceVnd, quantity }) => {
    const roomVnd = Math.max(0, (listPriceVnd * LEGAL_MAX_PERCENT) / 100 - (listPriceVnd - salePriceVnd));
    return total + Math.min((salePriceVnd * quantity * percent) / 100, roomVnd * quantity);
  }, 0);
  return Math.min(Math.round((subtotalVnd * percent) / 100), Math.floor(allowedVnd));
};
