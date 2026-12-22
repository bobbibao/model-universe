import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { RefundPurpose, RefundVerifier } from '../../domain/refund.js';

/** Money that left the shop's account for good. */
export interface IPaidRefund {
  readonly refundId: number;
  readonly amountVnd: number;
  readonly externalReference: string;
  /** Who approved the refund, or who asked for one the policy approved. */
  readonly actorUserId: number;
  readonly reason: string;
  readonly verifiedBy: RefundVerifier;
}

/** The module that owes the money implements this and registers it with `PaymentsFacade`. */
export interface IRefundSource {
  readonly purpose: RefundPurpose;
  /** Locks the record the money belongs to until the transaction ends. */
  lock(entityId: number, transaction: ITransaction): Promise<void>;
  /**
   * Writes the refund into the module's ledger. The money is gone: record it also when a dispute or a reversal arrived
   * after the approval.
   */
  recordRefund(entityId: number, refund: IPaidRefund, transaction: ITransaction): Promise<void>;
}
