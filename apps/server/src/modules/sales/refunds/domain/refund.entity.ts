import { createHash } from 'node:crypto';
import { ConflictError, ForbiddenError, InvalidRequestError } from '#common/domain/errors.js';
import { ACCOUNT_NUMBER_PATTERN, accountHash, BANK_BIN_PATTERN, type IBankAccount } from './bank-account.js';
import {
  type IPayoutProgress,
  type IPayoutRequest,
  type IProviderPayout,
  isRefusedByProvider,
  transferOf,
} from './payout.js';
import { type IAutoApproval, type IPaidFrom, type ISourceAccount, paidFrom } from './refund-to-source.policy.js';

/** What the shop gives money back for. The module that owns the record registers an `IRefundSource`. */
export type RefundPurpose = 'purchase_refund' | 'hold_refund' | 'pawn_credit_refund' | 'pawn_disposal_surplus';
/** Only these are paid through payOS links, so only they have a signed account to go back to. */
export type SourceRefundPurpose = Extract<RefundPurpose, 'purchase_refund' | 'hold_refund'>;
export type RefundStatus = 'requested' | 'approved' | 'completed' | 'rejected' | 'reconciliation';
/** Refunds in these states already claim a part of what the shop owes. */
export const PENDING_REFUND_STATUSES = ['requested', 'approved'] as const satisfies RefundStatus[];
/** Who proved that the money left the shop's account. */
export type RefundVerifier = 'bank_signature' | 'payos_signed_api' | 'owner';

/** Keys the server makes itself for refunds to the paying account; a client may not claim one. */
const SERVER_KEY_PREFIX = 'refund-to-source:';
/** Banks do not always name the account that paid. */
const UNNAMED_HOLDER = 'Chủ tài khoản đã thanh toán';
const MAX_KEY_LENGTH = 128;
const MAX_NOTE_LENGTH = 300;

/** A photo of the transfer in the private storage; its fingerprint proves that nobody replaced it. */
export interface ITransferPhoto {
  readonly id: number;
  readonly sha256: string;
}

export interface IRefundHistoryEntry {
  readonly action: string;
  readonly at: string;
  readonly by?: number;
  readonly reason?: string;
  readonly reference?: string;
  readonly photos?: readonly ITransferPhoto[];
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

/** Money that goes back to the account that paid it. */
export interface IRefundToSource {
  readonly purpose: SourceRefundPurpose;
  readonly entityId: number;
  readonly amountVnd: number;
  readonly reason: string;
  readonly account: ISourceAccount;
  readonly customerUserId: number;
  /** 1 for the first refund of this record; more when earlier ones were rejected. */
  readonly attempt: number;
  /** Who started it; `null` for the background job. */
  readonly staffUserId: number | null;
  /** `null`: a second person decides. */
  readonly autoApproval: IAutoApproval | null;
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

/** The owner paid the refund in the bank app. */
export interface IOwnerTransfer extends Pick<IBankPayout, 'externalReference' | 'eventId'> {
  readonly ownerUserId: number;
  readonly photos: readonly ITransferPhoto[];
}

export interface IRefundProps extends IRefundRequest {
  readonly id: number;
  readonly version: number;
  readonly requestDigest: string;
  readonly accountHash: string;
  readonly status: RefundStatus;
  /** Who approved or rejected it; `null` also when the policy approved it. */
  readonly approvedByUserId: number | null;
  readonly externalReference: string | null;
  readonly eventId: string | null;
  readonly createdAt: Date;
  readonly completedAt: Date | null;
  readonly history: readonly IRefundHistoryEntry[];
  readonly paidFrom: IPaidFrom | null;
  readonly autoApproval: IAutoApproval | null;
  readonly payout: IPayoutProgress | null;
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
      paidFrom: null,
      autoApproval: null,
      payout: null,
    });
  }

  /** The caller made sure that this is what the shop owes, and that no other refund claims it. */
  static toSource(id: number, terms: IRefundToSource, now: Date): Refund {
    const { purpose, entityId, amountVnd, reason, account: paid, staffUserId, autoApproval } = terms;
    const account = {
      bank: paid.bankBin,
      number: paid.accountNumber,
      holder: paid.accountName?.trim() ? paid.accountName : UNNAMED_HOLDER,
    };
    const at = now.toISOString();
    const request = {
      purpose,
      entityId,
      amountVnd,
      reason,
      account,
      requestKey: `${SERVER_KEY_PREFIX}${purpose}:${entityId}:${terms.attempt}`,
      requestedByUserId: terms.customerUserId,
    };
    return new Refund({
      ...request,
      id,
      version: 0,
      requestDigest: digestOf(request),
      accountHash: accountHash(account),
      status: autoApproval ? 'approved' : 'requested',
      approvedByUserId: null,
      externalReference: null,
      eventId: null,
      createdAt: now,
      completedAt: null,
      history: [
        { action: 'requested_to_source', at, ...(staffUserId !== null && { by: staffUserId }) },
        ...(autoApproval ? [{ action: 'auto_approved', at, reason: autoApproval.policy }] : []),
      ],
      paidFrom: paidFrom(paid),
      autoApproval,
      payout: null,
    });
  }

  /** For repositories only. */
  static restore(props: IRefundProps): Refund {
    return new Refund(props);
  }

  get props(): IRefundProps {
    return this.current;
  }

  /** The policy approved it, so nobody else has to. */
  get isAutomatic(): boolean {
    return this.current.autoApproval !== null;
  }

  /** What payOS is asked to pay: the same for every attempt, so that it pays once. */
  get payoutRequest(): IPayoutRequest {
    const { id, amountVnd, requestDigest, account } = this.current;
    if (!BANK_BIN_PATTERN.test(account.bank) || !ACCOUNT_NUMBER_PATTERN.test(account.number))
      throw new InvalidRequestError('payOS needs the BIN of the bank and an all-digit account number.', {
        reason: 'PAYOUT_ACCOUNT',
      });
    return {
      referenceId: `MU-RF-${id}-${requestDigest.slice(0, 16)}`,
      amountVnd,
      description: `MU hoan tien ${id}`,
      bankBin: account.bank,
      accountNumber: account.number,
    };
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

  /**
   * Notes that payOS is about to be asked, before it is: a crash in between leaves an unknown outcome, never a second
   * transfer. `actorUserId` is `null` for the background job, which sends only what the policy approved.
   */
  submitPayout(actorUserId: number | null, expectedVersion: number, now: Date): void {
    const { status, version, approvedByUserId, autoApproval, payout } = this.current;
    if (status !== 'approved' || version !== expectedVersion || (approvedByUserId === null && !autoApproval))
      throw new ConflictError('Review the approved refund before its money is sent.', { reason: 'REFUND_CHANGED' });
    if (actorUserId === null && (approvedByUserId !== null || !autoApproval))
      throw new ForbiddenError('Only refunds the policy approved are sent without a person.');
    this.change(
      { payout: { ...payout, referenceId: this.payoutRequest.referenceId, state: 'SUBMITTING' } },
      {
        action: 'payos_submission_requested',
        at: now.toISOString(),
        ...(actorUserId !== null && { by: actorUserId }),
      },
    );
  }

  /** What payOS says about the transfer. One it refused closes the refund; the shop still owes the money. */
  recordPayout(reported: IProviderPayout, actorUserId: number | null, now: Date): void {
    const { status, payout } = this.current;
    if (status !== 'approved' || !payout)
      throw new ConflictError('The refund changed while payOS was asked.', { reason: 'REFUND_CHANGED' });
    const { transactionId, state } = transferOf(reported, this.payoutRequest);
    const checkedAt = now.toISOString();
    const { providerId, referenceId } = reported;
    const progress = { providerId, referenceId, transactionId, state, checkedAt };
    if (state === payout.state) {
      // Nothing new for people to read.
      this.current = { ...this.current, payout: progress };
      return;
    }
    this.change(
      { payout: progress, status: isRefusedByProvider(state) ? 'rejected' : status },
      {
        action: `payos_${state.toLowerCase()}`,
        at: checkedAt,
        ...(actorUserId !== null && { by: actorUserId }),
      },
    );
  }

  /**
   * A refund the policy approved is not sent after all: a person decides it, and it no longer counts for the daily
   * limit. Answers `false` when payOS was asked already, or a person decided.
   */
  returnToReview(reason: string, now: Date): boolean {
    const { status, approvedByUserId, autoApproval, payout } = this.current;
    if (status !== 'approved' || approvedByUserId !== null || !autoApproval || payout) return false;
    this.change(
      { status: 'requested', autoApproval: null },
      { action: 'returned_to_review', reason: reason.slice(0, MAX_NOTE_LENGTH), at: now.toISOString() },
    );
    return true;
  }

  /** The bank sent the money. Answers `false` when this very transfer is recorded already. */
  confirm(payout: IBankPayout, now: Date): boolean {
    return this.complete(payout, { action: 'provider_confirmed' }, now);
  }

  /**
   * The owner paid the whole amount by hand; that is an approval too, also of a request of their own. Refused while
   * payOS may have sent the money. Answers `false` when this very transfer is recorded already.
   */
  confirmByOwner({ ownerUserId, photos, ...transfer }: IOwnerTransfer, now: Date): boolean {
    const { status, amountVnd, accountHash, approvedByUserId, payout } = this.current;
    if (status !== 'completed' && payout && !isRefusedByProvider(payout.state))
      throw new ConflictError('payOS was asked to pay this refund, and the money may have left already.', {
        reason: 'PAYOUT_OPEN',
      });
    if (status === 'requested' || (status === 'approved' && approvedByUserId === null))
      this.change(
        { status: 'approved', approvedByUserId: ownerUserId },
        { action: 'approved', by: ownerUserId, at: now.toISOString() },
      );
    return this.complete(
      { ...transfer, isSucceeded: true, amountVnd, accountHash },
      { action: 'owner_confirmed', by: ownerUserId, photos },
      now,
    );
  }

  private complete(payout: IBankPayout, entry: Omit<IRefundHistoryEntry, 'at' | 'reference'>, now: Date): boolean {
    const { status, amountVnd, externalReference } = this.current;
    const isSameMoney = payout.amountVnd === amountVnd && payout.accountHash === this.current.accountHash;
    if (status === 'completed') {
      if (isSameMoney && payout.externalReference === externalReference) return false;
      throw new ConflictError('This refund was completed with another transfer.');
    }
    if (status !== 'approved' || !isSameMoney || !payout.isSucceeded)
      throw new ConflictError('The transfer does not match an approved refund.');
    this.change(
      {
        status: 'completed',
        externalReference: payout.externalReference,
        eventId: payout.eventId,
        completedAt: now,
      },
      { ...entry, reference: payout.externalReference, at: now.toISOString() },
    );
    return true;
  }

  private change(changed: Partial<IRefundProps>, entry: IRefundHistoryEntry): void {
    const { version, history } = this.current;
    this.current = { ...this.current, ...changed, version: version + 1, history: [...history, entry] };
  }
}
