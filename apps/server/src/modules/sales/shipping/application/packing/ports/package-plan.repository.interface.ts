import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPackagePlan } from '../../../domain/packing/package-plan.js';

/** One version of how an order is packed. The newest one counts. */
export interface IStoredPlan {
  readonly id: number;
  readonly version: number;
  readonly plan: IPackagePlan;
  readonly alternatives: readonly IPackagePlan[];
  /** Products whose size was a guess. */
  readonly estimatedProductIds: readonly number[];
  /** What the customer paid for the delivery. No new version changes it. */
  readonly chargedFeeVnd: number;
  readonly createdByUserId: number | null;
  readonly note: string | null;
  readonly createdAt: Date;
}
export type NewPlan = Omit<IStoredPlan, 'id' | 'version' | 'createdAt'>;

export interface IPackagePlanRepository {
  /** The newest first. */
  list(orderId: number, transaction?: ITransaction): Promise<IStoredPlan[]>;
  /** By id; for the parcels that waybills were made of. */
  findPlans(ids: readonly number[]): Promise<ReadonlyMap<number, IPackagePlan>>;
  /** By order, how many parcels the newest plan has; orders without a plan are left out. */
  countParcels(orderIds: readonly number[]): Promise<ReadonlyMap<number, number>>;
  /** Adds the next version. Hold the lock on the order. */
  add(orderId: number, plan: NewPlan, transaction: ITransaction): Promise<IStoredPlan>;
}

export const PACKAGE_PLAN_REPOSITORY = Symbol('PACKAGE_PLAN_REPOSITORY');
