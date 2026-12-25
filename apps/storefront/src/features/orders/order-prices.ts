import { discountedPriceVnd, MEMBER_TIERS } from '@mu/domain';
import { z } from 'zod';
import type { Order } from './order';

const amount = z.number().nullish().catch(null);
const words = z.string().nullish().catch(null);
const part = <TShape extends z.ZodRawShape>(shape: TShape) => z.object(shape).nullish().catch(null);

/** The benefits as the order was placed with them. Orders from before the vouchers have none. */
const snapshotSchema = z.object({
  voucher: part({ source: words, couponCode: words, discountVnd: amount, discountPercent: amount }),
  rank: part({
    tier: z
      .enum(MEMBER_TIERS.map(({ name }) => name))
      .nullish()
      .catch(null),
    discountVnd: amount,
  }),
  freeship: part({ couponCode: words, shippingDiscountVnd: amount }),
  earnedPoints: amount,
  eligibleProductIds: z.array(z.number()).nullish().catch(null),
});
type Snapshot = z.output<typeof snapshotSchema>;

const modelSchema = z.object({ financeListUnitVnd: amount });

interface ISaving {
  readonly name: string;
  readonly amountVnd: number;
}

export interface IShownLine {
  readonly unitVnd: number;
  readonly lineVnd: number;
  /** Struck beside the price; `null` for goods at their list price. */
  readonly listLineVnd: number | null;
}

const memberPercentOf = ({ voucher }: Snapshot): number =>
  voucher?.source === 'member' ? (voucher.discountPercent ?? 0) : 0;

const saving = (name: string | null | undefined, amountVnd: number | null | undefined): ISaving | null =>
  amountVnd ? { name: name ?? '', amountVnd } : null;

const voucherOf = ({ discountVnd, couponCode }: Order, { voucher, rank }: Snapshot): ISaving | null =>
  voucher
    ? saving(voucher.couponCode ?? couponCode, voucher.discountVnd)
    : saving(couponCode, Math.max(0, discountVnd - (rank?.discountVnd ?? 0)));

/**
 * The prices as the shop shows them: what the customer paid for each item. The member price is in the prices of the
 * items, so its code is no discount of its own; the total stays that of the order.
 */
export const shownPricesOf = (order: Order) => {
  const snapshot = snapshotSchema.catch(snapshotSchema.parse({})).parse(order.benefitSnapshot ?? {});
  const memberPercent = memberPercentOf(snapshot);
  const eligible = new Set(snapshot.eligibleProductIds);
  const isMemberPrice = (productId: number): boolean => memberPercent > 0 && eligible.has(productId);
  const lines = order.items.map(({ productId, quantity, unitPriceVnd, modelSnapshot }): IShownLine => {
    const unitVnd = isMemberPrice(productId) ? discountedPriceVnd(unitPriceVnd, memberPercent) : unitPriceVnd;
    const listVnd = Math.max(unitPriceVnd, modelSchema.safeParse(modelSnapshot).data?.financeListUnitVnd ?? 0);
    return { unitVnd, lineVnd: unitVnd * quantity, listLineVnd: listVnd > unitVnd ? listVnd * quantity : null };
  });
  const { rank, freeship, earnedPoints } = snapshot;
  return {
    lines,
    subtotalVnd: lines.reduce((sum, { lineVnd }) => sum + lineVnd, 0),
    voucher: order.items.some(({ productId }) => isMemberPrice(productId)) ? null : voucherOf(order, snapshot),
    rank: rank?.tier && rank.discountVnd ? { tier: rank.tier, amountVnd: rank.discountVnd } : null,
    freeship: saving(freeship?.couponCode ?? order.freeshipCode, order.shippingDiscountVnd),
    earnedPoints: earnedPoints ?? 0,
  };
};

export type ShownPrices = ReturnType<typeof shownPricesOf>;
