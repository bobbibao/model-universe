import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { IRefundAmounts } from '../../domain/sale-refund.policy.js';

export interface INewSaleRefund extends IRefundAmounts {
  readonly orderId: number;
  /** Who saw at the bank that the money left. */
  readonly actorUserId: number;
  readonly externalReference: string;
  readonly reason: string;
}

export interface ISaleRefund extends INewSaleRefund {
  readonly id: number;
  readonly createdAt: Date;
}

/** Money that went back after a delivered sale. Entries are never changed. */
export interface ISaleRefundRepository {
  add(refund: INewSaleRefund, transaction: ITransaction): Promise<ISaleRefund>;
  findByReference(externalReference: string, transaction: ITransaction): Promise<ISaleRefund | null>;
  listOfOrder(orderId: number, transaction?: ITransaction): Promise<ISaleRefund[]>;
}

export const SALE_REFUND_REPOSITORY = Symbol('SALE_REFUND_REPOSITORY');
