import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IPayableRef } from '../../domain/payable.js';
import type { PaymentLink, PaymentLinkStatus } from '../../domain/payment-link.entity.js';

export interface IPaymentLinkRepository {
  nextId(transaction: ITransaction): Promise<number>;
  add(link: PaymentLink, transaction: ITransaction): Promise<void>;
  /** The link, locked until the transaction ends. Every change of a stored link starts here. */
  lockById(id: number, transaction: ITransaction): Promise<PaymentLink | null>;
  lockByProviderOrderCode(providerOrderCode: number, transaction: ITransaction): Promise<PaymentLink | null>;
  save(link: PaymentLink, transaction: ITransaction): Promise<void>;
  countAttempts(payable: IPayableRef, transaction: ITransaction): Promise<number>;
  /** The newest link with a QR for exactly this amount that is still payable after `payableAfter`. */
  findPayable(
    payable: IPayableRef,
    amountVnd: number,
    payableAfter: Date,
    transaction?: ITransaction,
  ): Promise<PaymentLink | null>;
  listByStatus(
    payable: IPayableRef,
    statuses: readonly PaymentLinkStatus[],
    transaction?: ITransaction,
  ): Promise<PaymentLink[]>;
  /** Open links, the longest unchecked first. */
  listUnchecked(filter: {
    readonly checkedBefore: Date;
    readonly expiresAfter: Date;
    readonly limit: number;
  }): Promise<PaymentLink[]>;
  markChecked(id: number): Promise<void>;
}

export const PAYMENT_LINK_REPOSITORY = Symbol('PAYMENT_LINK_REPOSITORY');
