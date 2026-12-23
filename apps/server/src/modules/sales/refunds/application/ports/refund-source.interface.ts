import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ConflictError } from '#common/domain/errors.js';
import type { RefundPurpose, RefundVerifier } from '../../domain/refund.entity.js';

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

/** What the shop owes the customer for one record. */
export interface IRefundLiability {
  /** `null` for a sale without an account. */
  readonly customerUserId: number | null;
  /** Received minus refunded; pending refunds are not taken off. */
  readonly owedVnd: number;
  /** The shop keeps a part, so a person must decide what goes back. */
  readonly hasDeduction: boolean;
  /** Why nobody can ask for the money now, such as a dispute. */
  readonly refusal: ConflictError | null;
}

/** The module that owes the money implements this and registers it with `RefundsFacade`. */
export interface IRefundSource {
  readonly purpose: RefundPurpose;
  /** Locks the record the money belongs to until the transaction ends; `NotFoundError` when there is none. */
  lock(entityId: number, transaction: ITransaction): Promise<IRefundLiability>;
  /**
   * Records that ended since then and may be refunded without anybody asking: they have a customer and received money,
   * and nothing about them waits for a person.
   */
  listRefundable(endedSince: Date): Promise<number[]>;
  /**
   * Writes the refund into the module's ledger. The money is gone: record it also when a dispute or a reversal arrived
   * after the approval.
   */
  recordRefund(entityId: number, refund: IPaidRefund, transaction: ITransaction): Promise<void>;
}
