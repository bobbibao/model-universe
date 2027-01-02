import type { Mailbox } from '#common/application/mailer.interface.js';
import type { IPage, IPageRequest } from '#common/application/page.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { DeliveryChannel, DeliverySource, DeliveryStatus } from '../../domain/delivery.policy.js';

export interface INewDelivery {
  readonly channel: DeliveryChannel;
  /** An email address, the topic whose Telegram group gets it, or the id of a push subscription. */
  readonly recipient: string;
  /** For people, where the recipient is only an id. */
  readonly recipientName?: string;
  readonly subject: string;
  /** The HTML of an email, or the JSON of a chat or push message. */
  readonly body: string;
  readonly mailbox?: Mailbox;
}

export interface IDelivery {
  readonly id: number;
  readonly channel: DeliveryChannel;
  readonly sourceId: number;
  readonly recipient: string;
  /** The Telegram group that took it, or the address of the customer whose browser it is. */
  readonly recipientName: string | null;
  readonly subject: string;
  readonly status: DeliveryStatus;
  readonly attemptCount: number;
  readonly lastError: string | null;
  readonly sentAt: Date | null;
  readonly createdAt: Date;
}

/** A message this worker sends now. */
export interface IClaimedDelivery {
  readonly id: number;
  readonly channel: DeliveryChannel;
  readonly recipient: string;
  readonly subject: string;
  readonly body: string;
  readonly mailbox: Mailbox;
  /** This attempt included. */
  readonly attemptCount: number;
}

type DeliveryChange = Partial<Pick<IDelivery, 'status' | 'attemptCount' | 'lastError' | 'sentAt'>> & {
  readonly scheduledAt?: Date;
  readonly providerMessageId?: string | undefined;
  readonly recipientName?: string;
};

export interface IDeliveryRepository {
  /** Messages of one notice, due at once. */
  add(
    deliveries: readonly INewDelivery[],
    source: { readonly type: DeliverySource; readonly id: number },
    transaction: ITransaction,
  ): Promise<void>;
  /** The messages that are due, the longest waiting first. Two workers never get the same one. */
  claim(limit: number): Promise<IClaimedDelivery[]>;
  /** Those whose worker stopped in the middle of the last attempt. */
  failAbandoned(reason: string): Promise<void>;
  /** The latest first. */
  list(filter: IPageRequest & { readonly status?: DeliveryStatus | undefined }): Promise<IPage<IDelivery>>;
  /** Of these notices, in the order they were written. */
  listOf(sourceType: DeliverySource, sourceIds: readonly number[]): Promise<IDelivery[]>;
  /** Locked until the transaction ends. */
  lock(id: number, transaction: ITransaction): Promise<IDelivery | null>;
  update(id: number, change: DeliveryChange, transaction?: ITransaction): Promise<void>;
}

export const DELIVERY_REPOSITORY = Symbol('DELIVERY_REPOSITORY');
