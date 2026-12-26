import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPushTarget } from './push-sender.interface.js';

/** The browsers that show notices of the shop. */
export interface IPushSubscriptionRepository {
  find(id: number): Promise<IPushTarget | null>;
  listIds(userId: number, transaction: ITransaction): Promise<number[]>;
  /** The same browser again takes the new keys, and the account that uses it now. */
  save(userId: number, target: IPushTarget): Promise<void>;
  /** The oldest browsers of the customer make room. */
  keepNewest(userId: number, count: number): Promise<void>;
  remove(id: number): Promise<void>;
  removeByEndpoint(userId: number, endpoint: string): Promise<void>;
}

export const PUSH_SUBSCRIPTION_REPOSITORY = Symbol('PUSH_SUBSCRIPTION_REPOSITORY');
