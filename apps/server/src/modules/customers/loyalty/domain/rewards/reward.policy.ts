export interface IVoucherReward {
  readonly key: string;
  readonly kind: 'fixed' | 'percent' | 'freeship';
  readonly points: number;
  /** Percent for `percent`, VND for the others; for `freeship` of the delivery. */
  readonly amount: number;
  readonly minOrderVnd: number;
  readonly maxDiscountVnd: number;
}

const fixed = (points: number, amount: number): IVoucherReward => ({
  key: `fixed-${points}`,
  kind: 'fixed',
  points,
  amount,
  minOrderVnd: amount * 10,
  maxDiscountVnd: amount,
});
const percent = (points: number, amount: number, maxDiscountVnd: number): IVoucherReward => ({
  key: `percent-${points}`,
  kind: 'percent',
  points,
  amount,
  minOrderVnd: 0,
  maxDiscountVnd,
});

/** The vouchers a member can get for points. */
export const VOUCHER_REWARDS: readonly IVoucherReward[] = [
  fixed(60, 50_000),
  fixed(110, 100_000),
  fixed(160, 150_000),
  fixed(210, 200_000),
  fixed(500, 500_000),
  fixed(900, 1_000_000),
  percent(50, 2, 100_000),
  percent(100, 3, 150_000),
  percent(200, 5, 250_000),
  percent(350, 7, 300_000),
  percent(500, 10, 500_000),
  percent(800, 12, 700_000),
];

/** What an admin decides about free shipping for points. There is one reward for each amount. */
export interface IFreeShippingReward {
  readonly maxShippingVnd: number;
  readonly points: number;
  readonly minOrderVnd: number;
  readonly isActive: boolean;
}

export const freeShippingVoucher = (reward: IFreeShippingReward): IVoucherReward => ({
  key: `freeship-${reward.maxShippingVnd}`,
  kind: 'freeship',
  points: reward.points,
  amount: reward.maxShippingVnd,
  minOrderVnd: reward.minOrderVnd,
  maxDiscountVnd: reward.maxShippingVnd,
});

/** The gift a reward key names; `null` for a voucher or nonsense. */
export const giftIdOf = (rewardKey: string): number | null => {
  const [, id] = /^gift-(\d{1,9})$/.exec(rewardKey) ?? [];
  return id === undefined ? null : Number(id);
};

/** What stock gift can go out now: one of the shop's own products that is on sale and in stock. */
export const isGiftAvailable = (
  product: { readonly partnerId: number | null; readonly isSellable: boolean; readonly stock: number } | undefined,
): boolean => product?.partnerId === null && product.isSellable && product.stock > 0;
