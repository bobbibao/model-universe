import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { Buyback, ISettlement } from '../../../domain/buybacks/buyback.entity.js';
import type { INewRequestEvent, IRequestEvent } from '../../shared/ports/request-event.interface.js';

export interface INewPayout extends ISettlement {
  readonly buybackRequestId: number;
  readonly actorUserId: number;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
}

export interface IPayout extends INewPayout {
  readonly id: number;
  readonly createdAt: Date;
}

export interface IBuybackRepository {
  nextId(transaction: ITransaction): Promise<number>;
  /** Requests with the same key wait for each other, also before the first row exists. */
  findByKey(userId: number, requestKey: string, transaction: ITransaction): Promise<Buyback | null>;
  add(buyback: Buyback, transaction: ITransaction): Promise<void>;
  find(id: number): Promise<Buyback | null>;
  lock(id: number, transaction: ITransaction): Promise<Buyback | null>;
  save(buyback: Buyback, transaction: ITransaction): Promise<void>;
  /** The newest first, of one customer or of everybody. */
  list(userId?: number): Promise<Buyback[]>;
  addEvent(event: INewRequestEvent, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listEvents(id: number, transaction?: ITransaction): Promise<IRequestEvent[]>;
  addPayout(payout: INewPayout, transaction: ITransaction): Promise<void>;
  findPayout(
    where: Pick<IPayout, 'buybackRequestId'> | Pick<IPayout, 'externalReference'>,
    transaction?: ITransaction,
  ): Promise<IPayout | null>;
}

export const BUYBACK_REPOSITORY = Symbol('BUYBACK_REPOSITORY');
