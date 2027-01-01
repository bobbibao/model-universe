import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IClaim } from '../../domain/rewards/claim.entity.js';
import type { IPurchase, IUnrewardedPurchase } from '../../domain/points/order-points.policy.js';

export interface IPointsPolicyRecord {
  readonly version: number;
  readonly settings: Readonly<Record<string, unknown>>;
  /** Orders delivered before the first approval get no points by themselves. */
  readonly firstApprovedAt: Date;
}

export type IHeldPurchase = Pick<IPurchase, 'orderId' | 'customerUserId' | 'deliveredAt'> &
  Pick<IUnrewardedPurchase, 'paidVnd'>;

export interface IRecordedPurchase {
  readonly claimId: number;
  /** A bank reference may also identify a payment outside sales. */
  readonly orderId: number | null;
}

/** What the points need from policies, orders, refunds and returns. */
export interface IPurchaseRecords {
  findPointsPolicy(transaction?: ITransaction): Promise<IPointsPolicyRecord | null>;
  recordedPurchases(claims: readonly IClaim[], transaction?: ITransaction): Promise<IRecordedPurchase[]>;
  /** `null` for a sale without an account, too. */
  findPurchase(orderId: number, transaction: ITransaction): Promise<IPurchase | null>;
  /** Completed orders without points or an open return, delivered in this time, the oldest first. */
  listWithoutPoints(deliveredFrom: Date, deliveredUntil: Date, limit: number): Promise<number[]>;
  /** The latest orders of the member that were not cancelled and have no points. */
  listUnrewarded(userId: number): Promise<IUnrewardedPurchase[]>;
  /** Completed orders without points delivered from then on but after the other moment, the oldest first. */
  listHeld(deliveredFrom: Date, deliveredAfter: Date, limit: number): Promise<IHeldPurchase[]>;
}

export const PURCHASE_RECORDS = Symbol('PURCHASE_RECORDS');
