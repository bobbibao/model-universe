import type { operations } from '@mu/api-client';
import { bodyOf } from '../../../lib/api/api-answer';
import { shopApi } from '../../../lib/api/shop-api';
import type { CouponRow } from '../../coupons/utils/coupon';
import type { WheelPrize } from '../../wheel/utils/wheel';

export type FreeShippingReward =
  operations['AdminLoyaltyController_listFreeShipping_v1']['responses'][200]['content']['application/json'][number];

/** As many as the server takes at once. */
export const MAX_REWARDS = 10;
const LIMITS = { minVnd: 1000, maxVnd: 1_000_000 } as const;
const MAX_CODES = 50;

const loadFreeShippingCodes = async (): Promise<readonly CouponRow[]> => {
  const query = { benefitType: 'freeship', isForEverybody: 'true', page: 1, perPage: MAX_CODES } as const;
  const { items } = bodyOf(await shopApi.GET('/api/v1/admin/coupons', { params: { query } }));
  return items;
};

export const loadFreeShipping = async () => {
  const [codes, rewards, prizes] = await Promise.all([
    loadFreeShippingCodes(),
    shopApi.GET('/api/v1/admin/loyalty/free-shipping').then(bodyOf),
    shopApi.GET('/api/v1/admin/wheel/prizes').then(bodyOf),
  ]);
  return { codes, rewards, prizes: prizes as readonly WheelPrize[] };
};

export const saveRewards = async (rewards: FreeShippingReward[]): Promise<void> => {
  bodyOf(await shopApi.PUT('/api/v1/admin/loyalty/free-shipping', { body: { rewards } }));
};

/** What the form shows; a number is missing while somebody types it. */
export interface IRewardDraft {
  readonly key: string;
  readonly maxShippingVnd: number | null;
  readonly points: string;
  readonly minOrderVnd: number | null;
  readonly isActive: boolean;
}

export const draftOf = (reward: FreeShippingReward): IRewardDraft => ({
  key: String(reward.maxShippingVnd),
  maxShippingVnd: reward.maxShippingVnd,
  points: String(reward.points),
  minOrderVnd: reward.minOrderVnd,
  isActive: reward.isActive,
});

export const newRewardDraft = (): IRewardDraft => ({
  ...{ key: crypto.randomUUID(), maxShippingVnd: null, points: '', minOrderVnd: null, isActive: true },
});

/** What is still wrong with one of them. The server checks all of it again. */
export const rewardErrorsOf = (draft: IRewardDraft, all: readonly IRewardDraft[]) => {
  const { maxShippingVnd, points } = draft;
  const isInRange = maxShippingVnd !== null && maxShippingVnd >= LIMITS.minVnd && maxShippingVnd <= LIMITS.maxVnd;
  const isTwice = all.some((other) => other.key !== draft.key && other.maxShippingVnd === maxShippingVnd);
  return {
    maxShippingVnd: !isInRange
      ? 'Nhập số tiền từ 1.000 đến 1.000.000 ₫.'
      : isTwice
        ? 'Mức này đã có ở dòng khác.'
        : undefined,
    points: /^[1-9]\d{0,6}$/.test(points) ? undefined : 'Nhập số điểm từ 1.',
  };
};

export const rewardOf = ({ maxShippingVnd, points, minOrderVnd, isActive }: IRewardDraft): FreeShippingReward => ({
  maxShippingVnd: maxShippingVnd ?? 0,
  points: Number(points),
  minOrderVnd: minOrderVnd ?? 0,
  isActive,
});
