import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { CheckoutSession, ICheckoutSession } from '../../domain/checkout-session.entity.js';

export type NewCheckoutSession = Pick<
  ICheckoutSession,
  | 'customerUserId'
  | 'requestKey'
  | 'request'
  | 'plan'
  | 'shippingQuote'
  | 'attribution'
  | 'hasMarketingConsent'
  | 'expiresAt'
  | 'heldItems'
  | 'heldGifts'
  | 'heldCodes'
  | 'subtotalVnd'
  | 'discountVnd'
  | 'shippingFeeVnd'
  | 'shippingDiscountVnd'
  | 'totalVnd'
  | 'upfrontDueVnd'
  | 'depositDueVnd'
>;

export interface ICheckoutSessionRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(id: number, session: NewCheckoutSession, transaction: ITransaction): Promise<void>;
  /** Until the transaction ends, this person starts no other checkout and makes no other direct sale. */
  lockPerson(userId: number, transaction: ITransaction): Promise<void>;
  find(id: number): Promise<CheckoutSession | null>;
  lock(id: number, transaction: ITransaction): Promise<CheckoutSession | null>;
  findByRequestKey(
    customerUserId: number,
    requestKey: string,
    transaction?: ITransaction,
  ): Promise<CheckoutSession | null>;
  findByOrder(orderId: number): Promise<CheckoutSession | null>;
  /** Waiting for their payment, the newest first. */
  listOpen(customerUserId: number, transaction?: ITransaction): Promise<CheckoutSession[]>;
  listOverdue(now: Date, limit: number): Promise<number[]>;
  /** Answers `true` to one caller at a time: whoever may ask payOS now. */
  claimCheck(id: number, checkedBefore: Date): Promise<boolean>;
  save(session: CheckoutSession, transaction: ITransaction): Promise<void>;
}

export const CHECKOUT_SESSION_REPOSITORY = Symbol('CHECKOUT_SESSION_REPOSITORY');
