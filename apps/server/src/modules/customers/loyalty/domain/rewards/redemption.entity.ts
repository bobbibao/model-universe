import type { IRecipient } from '@mu/domain';
import { ConflictError, NotFoundError } from '#common/domain/errors.js';

export type GiftRecipient = IRecipient & { readonly note: string | null };

export interface IRedemption {
  readonly id: number;
  readonly userId: number;
  readonly requestKey: string;
  readonly rewardKey: string;
  readonly pointsCost: number;
  /** The reward as it was when the member took it. */
  readonly rewardSnapshot: Readonly<Record<string, unknown>>;
  readonly couponId: number | null;
  readonly giftProductId: number | null;
  /** `issued`: a gift that waits for an address, or a voucher. */
  readonly status: 'issued' | 'requested' | 'fulfilled';
  readonly shipping: GiftRecipient | null;
  readonly fulfillmentReference: string | null;
  readonly fulfilledByUserId: number | null;
  readonly fulfilledAt: Date | null;
  readonly createdAt: Date;
}

/** A reward a member paid for with points: a voucher, or a gift that still has to reach the member. */
export class Redemption {
  private constructor(private state: IRedemption) {}

  static restore(props: IRedemption): Redemption {
    return new Redemption(props);
  }

  get props(): IRedemption {
    return this.state;
  }

  /** The address may still change until the gift leaves. */
  requestDelivery(shipping: GiftRecipient): void {
    this.assertGift();
    if (this.state.status === 'fulfilled')
      throw new ConflictError('The gift was handed over already.', { reason: 'GIFT_FULFILLED' });
    this.state = { ...this.state, shipping, status: 'requested' };
  }

  /** `false` when this handover was recorded before. */
  fulfill(fulfillmentReference: string, fulfilledByUserId: number, fulfilledAt: Date): boolean {
    this.assertGift();
    if (this.state.status === 'fulfilled') {
      if (this.state.fulfillmentReference !== fulfillmentReference)
        throw new ConflictError('The gift was handed over with another reference.', { reason: 'GIFT_FULFILLED' });
      return false;
    }
    if (this.state.status !== 'requested' || !this.state.shipping)
      throw new ConflictError('The member has to give an address first.', { reason: 'GIFT_ADDRESS_MISSING' });
    this.state = { ...this.state, status: 'fulfilled', fulfillmentReference, fulfilledByUserId, fulfilledAt };
    return true;
  }

  private assertGift(): void {
    if (this.state.giftProductId === null) throw new NotFoundError('The gift was not found.');
  }
}
