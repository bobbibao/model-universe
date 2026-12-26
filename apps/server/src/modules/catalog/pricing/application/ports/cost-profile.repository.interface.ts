import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ICostProfile, ICostProfileRecord } from '../../domain/unit-cost.js';

export interface INewCostProfile {
  readonly productId: number;
  readonly costs: ICostProfile;
  readonly reason: string;
  readonly proposedByUserId: number;
}

export interface ICostProfileRepository {
  /** The next version, as a draft. Lock the product first: two drafts at once would get the same number. */
  add(profile: INewCostProfile, transaction: ITransaction): Promise<ICostProfileRecord>;
  /** Locked until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<ICostProfileRecord | null>;
  /** Retires the version that was approved before. */
  approve(
    { id, productId }: Pick<ICostProfileRecord, 'id' | 'productId'>,
    userId: number,
    transaction: ITransaction,
  ): Promise<ICostProfileRecord>;
  retire(id: number, userId: number, transaction: ITransaction): Promise<ICostProfileRecord>;
  /** By product id, the newest first and at most so many of each product. */
  listLatest(productIds: readonly number[], limit: number): Promise<ReadonlyMap<number, readonly ICostProfileRecord[]>>;
  /** Products with a draft. */
  productsWithDraft(): Promise<number[]>;
}

export const COST_PROFILE_REPOSITORY = Symbol('COST_PROFILE_REPOSITORY');
