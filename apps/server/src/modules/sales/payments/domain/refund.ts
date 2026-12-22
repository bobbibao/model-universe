import { createHash } from 'node:crypto';
import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { accountHash, type IBankAccount } from './bank-account.js';

/** What the shop gives money back for. The module that owns the record registers an `IRefundSource`. */
export type RefundPurpose = 'purchase_refund' | 'hold_refund' | 'pawn_credit_refund' | 'pawn_disposal_surplus';
export type RefundStatus = 'requested' | 'approved' | 'completed' | 'rejected' | 'reconciliation';
/** Refunds in these states already claim a part of what the shop owes. */
export const PENDING_REFUND_STATUSES = ['requested', 'approved'] as const satisfies RefundStatus[];
/** Who proved that the money left the shop's account. */
export type RefundVerifier = 'bank_signature' | 'payos_signed_api';

/** Keys the server makes itself for refunds to the paying account; a client may not claim one. */
const SERVER_KEY_PREFIX = 'refund-to-source:';
const MAX_KEY_LENGTH = 128;

export interface IRefundHistoryEntry {
  readonly action: string;
  readonly at: string;
  readonly by?: number;
  readonly reason?: string;
  readonly reference?: string;
}

export interface IRefundRequest {
  readonly purpose: RefundPurpose;
  /** The order, reservation or pawn contract the money belongs to. */
  readonly entityId: number;
  readonly amountVnd: number;
  readonly reason: string;
  readonly account: IBankAccount;
  /** The same key is the same request, for ever. */
  readonly requestKey: string;
  readonly requestedByUserId: number;
}

export interface IRefundDecision {
  readonly isApproved: boolean;
  readonly reason: string;
  readonly reviewerUserId: number;
  /** The version the reviewer saw. */
  readonly expectedVersion: number;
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

export interface IRefundProps extends IRefundRequest {
  readonly id: number;
  readonly version: number;
  readonly requestDigest: string;
  readonly accountHash: string;
  readonly status: RefundStatus;
  /** Who approved or rejected it. */
  readonly approvedByUserId: number | null;
  readonly externalReference: string | null;
  readonly eventId: string | null;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
  readonly history: readonly IRefundHistoryEntry[];
}

const digestOf = ({ purpose, entityId, amountVnd, account, reason }: IRefundRequest): string =>
  createHash('sha256')
    .update(JSON.stringify({ purpose, entityId, amountVnd, accountHash: accountHash(account), reason }))
    .digest('hex');

/** Money the shop owes a customer: requested, approved by somebody else, and completed only when the bank confirms. */
export class Refund {
  private constructor(private current: IRefundProps) {}

  /** `availableVnd` is what the shop owes minus the refunds that are pending already. */
  static request(id: number, request: IRefundRequest, availableVnd: number, now: Date): Refund {
    const { purpose, amountVnd, requestKey, requestedByUserId } = request;
    if (requestKey.length > MAX_KEY_LENGTH || requestKey.toLowerCase().startsWith(SERVER_KEY_PREFIX))
      throw new InvalidRequestError('Invalid refund request key.');
    if (!Number.isSafeInteger(amountVnd) || amountVnd < 1)
      throw new InvalidRequestError('A refund needs a positive whole VND amount.');
    // A cancelled order gets everything back at once.
    if (amountVnd > availableVnd || (purpose === 'purchase_refund' && amountVnd !== availableVnd))
      throw new ConflictError('The amount does not match what the shop still owes after pending refunds.', {
        reason: 'REFUND_AMOUNT',
      });
    return new Refund({
      ...request,
      id,
      version: 0,
      requestDigest: digestOf(request),
      accountHash: accountHash(request.account),
      status: 'requested',
      approvedByUserId: null,
      externalReference: null,
      eventId: null,
      createdAt: now,
      completedAt: null,
      history: [{ action: 'requested', by: requestedByUserId, at: now.toISOString() }],
    });
  }

  /** For repositories only. */
  static restore(props: IRefundProps): Refund {
    return new Refund(props);
  }

  get props(): IRefundProps {
    return this.current;
  }

  /** The key of this refund was sent again: refuses anything but the same request of the same person. */
  assertSameRequest(request: IRefundRequest): void {
    const { requestDigest, requestedByUserId } = this.current;
    if (requestDigest !== digestOf(request) || requestedByUserId !== request.requestedByUserId)
      throw new ConflictError('This key was used for another refund.', { reason: 'REFUND_KEY_REUSED' });
  }

  decide({ isApproved, reason, reviewerUserId, expectedVersion }: IRefundDecision, now: Date): void {
    const { status, version, requestedByUserId, history } = this.current;
    if (status !== 'requested' || version !== expectedVersion)
      throw new ConflictError('Review the latest refund request.', { reason: 'REFUND_CHANGED' });
    const startedBy = history.filter(({ action }) => action.startsWith('requested')).map(({ by }) => by);
    if ([requestedByUserId, ...startedBy].includes(reviewerUserId))
      throw new ForbiddenError('Another authorized reviewer must approve the refund.', {
        reason: 'SECOND_APPROVER_REQUIRED',
      });
    const decision = isApproved ? 'approved' : 'rejected';
    this.change(
      { status: decision, approvedByUserId: reviewerUserId },
      { action: decision, by: reviewerUserId, reason, at: now.toISOString() },
    );
  }

  /** The bank sent the money. Answers `false` when this very transfer is recorded already. */
  confirm(payout: IBankPayout, now: Date): boolean {
    const { status, amountVnd, externalReference } = this.current;
    const isSameMoney = payout.amountVnd === amountVnd && payout.accountHash === this.current.accountHash;
    if (status === 'completed') {
      if (isSameMoney && payout.externalReference === externalReference) return false;
      throw new ConflictError('This refund was completed with another transfer.');
    }
    if (status !== 'approved' || !isSameMoney || !payout.isSucceeded)
      throw new ConflictError('The bank confirmation does not match an approved refund.');
    this.change(
      {
        status: 'completed',
        externalReference: payout.externalReference,
        eventId: payout.eventId,
        completedAt: now,
      },
      { action: 'provider_confirmed', reference: payout.externalReference, at: now.toISOString() },
    );
    return true;
  }

  private change(changed: Partial<IRefundProps>, entry: IRefundHistoryEntry): void {
    const { version, history } = this.current;
    this.current = { ...this.current, ...changed, version: version + 1, history: [...history, entry] };
  }
}
