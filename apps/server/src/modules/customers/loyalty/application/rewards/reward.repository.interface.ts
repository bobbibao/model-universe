import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IRedemption, Redemption } from '../../domain/rewards/redemption.entity.js';
import type { IFreeShippingReward } from '../../domain/rewards/reward.policy.js';

export interface IGift {
  readonly id: number;
  readonly productId: number;
  readonly titleEn: string;
  readonly titleVi: string;
  readonly pointsCost: number;
  readonly isActive: boolean;
}

export type NewGift = Omit<IGift, 'id' | 'isActive'> & {
  readonly createdByUserId: number;
  readonly policyVersion: number;
};
export type NewRedemption = Pick<
  IRedemption,
  'userId' | 'requestKey' | 'rewardKey' | 'pointsCost' | 'rewardSnapshot' | 'couponId' | 'giftProductId'
>;

/** Gifts the shop offers, and the rewards members took. */
export interface IRewardRepository {
  findGift(id: number, transaction: ITransaction): Promise<IGift | null>;
  listActiveGifts(): Promise<IGift[]>;
  addGift(gift: NewGift, transaction: ITransaction): Promise<IGift>;
  /** From the smallest amount to the biggest, also what is switched off. */
  listFreeShipping(transaction?: ITransaction): Promise<IFreeShippingReward[]>;
  /** These and no others. */
  saveFreeShipping(rewards: readonly IFreeShippingReward[], transaction: ITransaction): Promise<void>;
  findRedemption(userId: number, requestKey: string, transaction: ITransaction): Promise<Redemption | null>;
  /** Nobody else changes it until the transaction ends. */
  lockRedemption(id: number, transaction: ITransaction): Promise<Redemption | null>;
  addRedemption(redemption: NewRedemption, transaction: ITransaction): Promise<Redemption>;
  saveRedemption(redemption: Redemption, transaction: ITransaction): Promise<void>;
  /** The latest first. */
  listRedemptions(userId: number, limit: number): Promise<Redemption[]>;
  /** Gifts that did not go out yet, the oldest first. */
  listOpenGifts(): Promise<Redemption[]>;
}

export const REWARD_REPOSITORY = Symbol('REWARD_REPOSITORY');
