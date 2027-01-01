import { Query } from '@nestjs/cqrs';
import type { IRecordedPurchase } from '../../../points/purchase-records.interface.js';
import type { IClaim } from '../../../../domain/rewards/claim.entity.js';
import type { IRedemption } from '../../../../domain/rewards/redemption.entity.js';

export interface ILoyaltyQueueView {
  /** Completed orders in their days of return control, with the points they will give. */
  readonly holds: {
    readonly returnControlDays: number | null;
    readonly orders: readonly {
      readonly orderId: number;
      readonly userId: number;
      readonly points: number;
      readonly creditsAt: Date;
    }[];
  };
  readonly recordedPurchases: readonly IRecordedPurchase[];
  readonly recordedOrders: readonly number[];
  readonly repeatedEvidence: readonly number[][];
  readonly claims: readonly IClaim[];
  /** Gifts that did not go out yet. */
  readonly gifts: readonly IRedemption[];
  /** By user id. */
  readonly customers: Readonly<
    Record<
      string,
      { readonly id: number; readonly name: string; readonly email: string; readonly phone: string | null }
    >
  >;
}

/** What waits for staff. */
export class GetLoyaltyQueueQuery extends Query<ILoyaltyQueueView> {}
