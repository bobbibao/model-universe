import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ReturnTurn } from '../../domain/complaint.policy.js';
import type { ISupportTerms, ReturnRequest } from '../../domain/return.entity.js';
import type { IWantedReturn } from '../../domain/return.policy.js';

export interface INewReturn {
  readonly orderId: number;
  readonly customerUserId: number;
  readonly customerNote: string | null;
  readonly lines: readonly IWantedReturn[];
  readonly isOpenedByShop?: boolean;
}

export const RETURN_ACTIONS = [
  'confirmed',
  'evidence_requested',
  'evidence_added',
  'offered',
  'accepted',
  'rejected',
  'resolved',
] as const;
type ReturnAction = (typeof RETURN_ACTIONS)[number];

/** A step of the case; the history is never changed. */
export interface INewReturnEvent {
  readonly returnId: number;
  readonly actorUserId: number;
  readonly action: ReturnAction;
  /** Of the offer; 0 before there was one. */
  readonly version: number;
  /** Of the offer the step is about. */
  readonly terms?: ISupportTerms | null;
  /** What the customer wants to be different, what the shop wants to see, or what the customer wrote with it. */
  readonly note?: string | undefined;
  /** How the shop kept its word: the transfer, the waybill or another paper. */
  readonly fulfillment?: {
    readonly externalReference: string;
    readonly details: string;
    readonly refundId: number | null;
  };
}

export interface IReturnEvent extends Omit<INewReturnEvent, 'actorUserId'> {
  readonly id: number;
  readonly createdAt: Date;
}

export interface IReturnSearch extends IPageRequest {
  readonly turn?: ReturnTurn | undefined;
  /** The code of the complaint or of the order. */
  readonly q?: string | undefined;
  readonly customerUserId?: number | undefined;
}

export interface IReturnRepository {
  add(request: INewReturn, transaction: ITransaction): Promise<number>;
  find(id: number, transaction?: ITransaction): Promise<ReturnRequest | null>;
  lock(id: number, transaction: ITransaction): Promise<ReturnRequest | null>;
  save(request: ReturnRequest, transaction: ITransaction): Promise<void>;
  /** The newest first. */
  listOfOrder(orderId: number, transaction?: ITransaction): Promise<ReturnRequest[]>;
  /** Those that wait for the shop first, then for the customer; the newest of each first. */
  search(search: IReturnSearch): Promise<IPage<ReturnRequest>>;
  /** By line of the order: the units of its returns that were not rejected. */
  requestedQuantities(orderId: number, transaction?: ITransaction): Promise<ReadonlyMap<number, number>>;
  /** The orders this customer returned something of. */
  listOrdersOf(customerUserId: number): Promise<{ readonly orderId: number; readonly isWaiting: boolean }[]>;
  addEvent(event: INewReturnEvent, transaction: ITransaction): Promise<void>;
  /** The oldest first. */
  listEvents(returnIds: readonly number[], transaction?: ITransaction): Promise<IReturnEvent[]>;
  /** Whether this refund already settled a return. */
  hasSettledReturn(refundId: number, transaction: ITransaction): Promise<boolean>;
}

export const RETURN_REPOSITORY = Symbol('RETURN_REPOSITORY');
