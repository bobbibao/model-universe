import { createHash } from 'node:crypto';
import { ConflictError, InvalidRequestError } from '#common/domain/errors.js';
import {
  type IPartnerApplication,
  type IPayoutAccount,
  isSamePayoutAccount,
  payoutAccountOf,
} from './partner-application.js';

export const PARTNER_STATUSES = [
  'submitted',
  'changes_requested',
  'verified',
  'rejected',
  'restricted',
  'suspended',
  'closed',
] as const;
export type PartnerStatus = (typeof PARTNER_STATUSES)[number];

/** How much a seller may offer at a time. */
export interface ISellerLimits {
  readonly maxListings: number;
  readonly maxListingValueVnd: number;
}

export interface IPendingBankChange {
  readonly bank: IPayoutAccount;
  readonly evidenceIds: readonly number[];
  readonly previousVerifiedAt: string;
  readonly requestedAt: string;
  readonly reason: string;
}

export interface IPartnerRequest {
  readonly userId: number;
  /** The same key is the same application, for ever. */
  readonly requestKey: string;
  readonly application: IPartnerApplication;
  readonly evidenceIds: readonly number[];
}

export interface IPartnerProps extends IPartnerRequest {
  readonly id: number;
  readonly version: number;
  readonly requestDigest: string;
  readonly status: PartnerStatus;
  readonly identityVerifiedAt: Date | null;
  /** `null` also while a new payout account waits for an admin: nothing can be sold meanwhile. */
  readonly bankVerifiedAt: Date | null;
  readonly pendingBankChange: IPendingBankChange | null;
  readonly maxListings: number | null;
  readonly maxListingValueVnd: number | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type LimitedDecision = 'verify' | 'restrict' | 'restore';
export type PlainDecision = 'request_changes' | 'reject' | 'suspend' | 'close';
export type PartnerDecision =
  { readonly action: LimitedDecision; readonly limits: ISellerLimits } | { readonly action: PlainDecision };

/** From which states an admin may take a decision, and what the profile becomes. */
const DECISIONS = {
  request_changes: { from: ['submitted'], to: 'changes_requested' },
  verify: { from: ['submitted'], to: 'verified' },
  reject: { from: ['submitted'], to: 'rejected' },
  restrict: { from: ['verified'], to: 'restricted' },
  suspend: { from: ['verified', 'restricted'], to: 'suspended' },
  restore: { from: ['restricted', 'suspended'], to: 'verified' },
  close: { from: ['submitted', 'changes_requested', 'rejected'], to: 'closed' },
} as const satisfies Record<
  PartnerDecision['action'],
  { readonly from: readonly PartnerStatus[]; readonly to: PartnerStatus }
>;

const REVISABLE: readonly PartnerStatus[] = ['submitted', 'changes_requested', 'rejected'];
/** An admin verified this seller once, and the profile is not closed. */
const ESTABLISHED: readonly PartnerStatus[] = ['verified', 'restricted', 'suspended'];
const SELLING: readonly PartnerStatus[] = ['verified', 'restricted'];

const changedMeanwhile = (message: string) => new ConflictError(message, { reason: 'PARTNER_STATE_CHANGED' });

const digestOf = ({ application, evidenceIds }: IPartnerRequest): string =>
  createHash('sha256')
    .update(JSON.stringify({ application, evidenceIds: evidenceIds.toSorted((a, b) => a - b), termsAccepted: true }))
    .digest('hex');

/** A customer who sells their own goods in the shop, reviewed by an admin before the first listing. */
export class Partner {
  private constructor(private current: IPartnerProps) {}

  static apply(id: number, request: IPartnerRequest, now: Date): Partner {
    return new Partner({
      ...request,
      id,
      version: 1,
      requestDigest: digestOf(request),
      status: 'submitted',
      identityVerifiedAt: null,
      bankVerifiedAt: null,
      pendingBankChange: null,
      maxListings: null,
      maxListingValueVnd: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  /** For repositories only. */
  static restore(props: IPartnerProps): Partner {
    return new Partner(props);
  }

  get props(): IPartnerProps {
    return this.current;
  }

  get canSell(): boolean {
    const { identityVerifiedAt, bankVerifiedAt } = this.current;
    return this.isIn(SELLING) && identityVerifiedAt !== null && bankVerifiedAt !== null;
  }

  /** Reviewed and allowed to sell, also while a new payout account is checked. */
  get isActive(): boolean {
    return this.isIn(SELLING);
  }

  get limits(): ISellerLimits {
    const { maxListings, maxListingValueVnd } = this.current;
    return { maxListings: maxListings ?? 0, maxListingValueVnd: maxListingValueVnd ?? 0 };
  }

  get payoutAccount(): IPayoutAccount {
    return payoutAccountOf(this.current.application);
  }

  assertSameRequest(request: IPartnerRequest): void {
    if (this.current.requestKey !== request.requestKey || this.current.requestDigest !== digestOf(request))
      throw new ConflictError(
        'A seller application already exists. Revise that application when changes are requested.',
      );
  }

  assertVersion(expectedVersion: number): void {
    if (this.current.version !== expectedVersion)
      throw changedMeanwhile('The application changed. Review its current version.');
  }

  revise(application: IPartnerApplication, evidenceIds: readonly number[]): void {
    if (!this.isIn(REVISABLE)) throw changedMeanwhile('This application cannot be revised in its current state.');
    this.change({ application, evidenceIds, status: 'submitted', identityVerifiedAt: null, bankVerifiedAt: null });
  }

  /** Selling stops until an admin looked at the new account; the old one stays in the profile until then. */
  requestBankChange(bank: IPayoutAccount, evidenceIds: readonly number[], reason: string, now: Date): void {
    const { bankVerifiedAt } = this.current;
    this.assertNoOpenReview();
    if (!bankVerifiedAt || isSamePayoutAccount(bank, this.current.application))
      throw new InvalidRequestError('Provide a payout account other than the current one.', {
        reason: 'PARTNER_BANK_REQUIRED',
      });
    this.change({
      bankVerifiedAt: null,
      pendingBankChange: {
        bank,
        evidenceIds,
        previousVerifiedAt: bankVerifiedAt.toISOString(),
        requestedAt: now.toISOString(),
        reason,
      },
    });
  }

  /** Answers with the change that was decided. */
  decideBankChange(isVerified: boolean, now: Date): IPendingBankChange {
    const { pendingBankChange: pending, application } = this.current;
    if (!pending || !this.isIn(ESTABLISHED)) throw changedMeanwhile('No bank change is awaiting review.');
    this.change({
      ...(isVerified && { application: { ...application, ...pending.bank } }),
      bankVerifiedAt: isVerified ? now : new Date(pending.previousVerifiedAt),
      pendingBankChange: null,
    });
    return pending;
  }

  /** The seller leaves by themselves; the caller made sure that nothing is owed. */
  closeBySeller(): void {
    this.assertNoOpenReview();
    this.change({ status: 'closed' });
  }

  decide(decision: PartnerDecision, now: Date): void {
    const { from, to } = DECISIONS[decision.action];
    if (!this.isIn(from)) throw changedMeanwhile('This review action is unavailable in the current application state.');
    if ('limits' in decision && this.current.pendingBankChange)
      throw changedMeanwhile('Complete the pending bank review first.');
    this.change({
      status: to,
      ...('limits' in decision && decision.limits),
      ...(decision.action === 'verify' && { identityVerifiedAt: now, bankVerifiedAt: now }),
    });
  }

  private assertNoOpenReview(): void {
    if (!this.isIn(ESTABLISHED) || this.current.pendingBankChange)
      throw changedMeanwhile('Resolve the current seller review first.');
  }

  private isIn(statuses: readonly PartnerStatus[]): boolean {
    return statuses.includes(this.current.status);
  }

  private change(changes: Partial<IPartnerProps>): void {
    this.current = { ...this.current, ...changes, version: this.current.version + 1 };
  }
}
