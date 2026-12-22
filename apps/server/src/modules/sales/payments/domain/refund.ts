import { ConflictError } from '#common/domain/errors.js';

/** What the shop gives money back for. The module that owns the record registers an `IRefundSource`. */
export type RefundPurpose = 'purchase_refund' | 'hold_refund' | 'pawn_credit_refund' | 'pawn_disposal_surplus';
export type RefundStatus = 'requested' | 'approved' | 'completed' | 'rejected' | 'reconciliation';
/** Who proved that the money left the shop's account. */
export type RefundVerifier = 'bank_signature' | 'payos_signed_api';

export interface IRefundHistoryEntry {
  readonly action: string;
  readonly at: string;
  readonly by?: number;
  readonly reason?: string;
  readonly reference?: string;
}

/** A transfer to the customer, as the bank or payOS reported it. */
export interface IBankPayout {
  readonly isSucceeded: boolean;
  readonly amountVnd: number;
  /** The fingerprint of the receiving account that was approved. */
  readonly accountHash: string;
  readonly externalReference: string;
  /** The provider's own id of this report. */
  readonly eventId: string;
}

interface IRefundProps {
  readonly id: number;
  readonly version: number;
  readonly purpose: RefundPurpose;
  /** The order, reservation or pawn contract the money belongs to. */
  readonly entityId: number;
  readonly amountVnd: number;
  readonly status: RefundStatus;
  readonly requestedByUserId: number;
  readonly approvedByUserId: number | null;
  readonly reason: string;
  readonly accountHash: string;
  readonly externalReference: string | null;
  readonly eventId: string | null;
  readonly completedAt: Date | null;
  readonly history: readonly IRefundHistoryEntry[];
}

/** Money the shop owes a customer: requested, approved by somebody else, and completed only when the bank confirms. */
export class Refund {
  private constructor(private current: IRefundProps) {}

  static restore(props: IRefundProps): Refund {
    return new Refund(props);
  }

  get props(): IRefundProps {
    return this.current;
  }

  /** The bank sent the money. Answers `false` when this very transfer is recorded already. */
  confirm(payout: IBankPayout, now: Date): boolean {
    const { status, amountVnd, accountHash, externalReference, version, history } = this.current;
    const isSameMoney = payout.amountVnd === amountVnd && payout.accountHash === accountHash;
    if (status === 'completed') {
      if (isSameMoney && payout.externalReference === externalReference) return false;
      throw new ConflictError('This refund was completed with another transfer.');
    }
    if (status !== 'approved' || !isSameMoney || !payout.isSucceeded)
      throw new ConflictError('The bank confirmation does not match an approved refund.');
    this.current = {
      ...this.current,
      status: 'completed',
      version: version + 1,
      externalReference: payout.externalReference,
      eventId: payout.eventId,
      completedAt: now,
      history: [
        ...history,
        { action: 'provider_confirmed', reference: payout.externalReference, at: now.toISOString() },
      ],
    };
    return true;
  }
}
