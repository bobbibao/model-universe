import { ConflictError } from '#common/domain/errors.js';
import type { IGuaranteeQuote } from './guarantee.policy.js';
import type { IListingContent } from './listing.entity.js';
import type { IPayoutAccount } from './partner-application.js';

export const GUARANTEE_TRANSFER_KINDS = ['receipt', 'refund'] as const;
/** `receipt`: the seller's deposit arrived. `refund`: it went back. */
export type GuaranteeTransferKind = (typeof GUARANTEE_TRANSFER_KINDS)[number];

/** What the seller agreed to; it never changes, whatever happens to the price, the policy or the account. */
export interface IGuaranteeTerms extends IGuaranteeQuote {
  readonly bank: IPayoutAccount;
  readonly priceVnd: number;
  readonly quantity: number;
  readonly sku: string;
  readonly acceptedAt: string;
}

export interface IGuaranteeTransfer {
  readonly kind: GuaranteeTransferKind;
  readonly amountVnd: number;
  /** As on the bank statement, upper-case. */
  readonly externalReference: string;
  readonly reason: string;
  readonly actorUserId: number;
}

export interface IRecordedGuaranteeTransfer extends IGuaranteeTransfer {
  readonly id: number;
  readonly guaranteeId: number;
  readonly createdAt: Date;
}

export interface INewGuarantee {
  readonly id: number;
  readonly listingId: number;
  readonly partnerId: number;
  readonly listingVersion: number;
  readonly acceptedByUserId: number;
  readonly terms: IGuaranteeTerms;
}

export interface IGuaranteeProps extends INewGuarantee {
  readonly createdAt: Date;
  /** The seller withdrew the terms before paying. */
  readonly isCancelled: boolean;
  readonly transfers: readonly IRecordedGuaranteeTransfer[];
}

const wrongTransfer = (message: string) => new ConflictError(message, { reason: 'PARTNER_GUARANTEE_TRANSFER' });

/** The money a seller leaves with the shop for one listing. It is the seller's, never revenue. */
export class Guarantee {
  private constructor(readonly props: IGuaranteeProps) {}

  /** For repositories only. */
  static restore(props: IGuaranteeProps): Guarantee {
    return new Guarantee(props);
  }

  get heldVnd(): number {
    return this.props.transfers.reduce(
      (sum, { kind, amountVnd }) => (kind === 'receipt' ? sum + amountVnd : sum - amountVnd),
      0,
    );
  }

  /** Accepted terms bind both sides until the money went back or the unpaid terms were withdrawn. */
  get isOpen(): boolean {
    return !this.props.isCancelled && !this.has('refund');
  }

  get awaitsTransfer(): boolean {
    return !this.props.isCancelled && this.props.transfers.length === 0;
  }

  /** The money is here, for exactly these goods at this price. */
  covers({ priceVnd, stock }: Pick<IListingContent, 'priceVnd' | 'stock'>): boolean {
    const { terms } = this.props;
    return this.heldVnd > 0 && terms.priceVnd === priceVnd && terms.quantity === stock;
  }

  assertSameTerms({ policyVersion, requiredVnd }: Pick<IGuaranteeQuote, 'policyVersion' | 'requiredVnd'>): void {
    const { terms } = this.props;
    if (terms.policyVersion !== policyVersion || terms.requiredVnd !== requiredVnd)
      throw new ConflictError('The accepted terms differ.', { reason: 'PARTNER_STATE_CHANGED' });
  }

  assertCanCancel(): void {
    if (this.props.transfers.length > 0)
      throw new ConflictError('Received guarantees require a verified bank refund.', {
        reason: 'PARTNER_GUARANTEE_HELD',
      });
  }

  /** The exact amount moves once each way. */
  assertTakes({ kind, amountVnd }: Pick<IGuaranteeTransfer, 'kind' | 'amountVnd'>): void {
    if (amountVnd !== this.props.terms.requiredVnd || this.has(kind))
      throw wrongTransfer('Confirm the exact guarantee amount once.');
    if (kind === 'receipt' && this.props.isCancelled)
      throw new ConflictError('The unpaid guarantee terms were withdrawn.', { reason: 'PARTNER_STATE_CHANGED' });
    if (kind === 'refund' && !this.has('receipt'))
      throw wrongTransfer('Verify the received guarantee before returning it.');
  }

  private has(kind: GuaranteeTransferKind): boolean {
    return this.props.transfers.some((transfer) => transfer.kind === kind);
  }
}

/** One bank reference is one transfer: the same one again is a replay, anything else is refused. */
export const isGuaranteeReplay = (
  recorded: IRecordedGuaranteeTransfer | null,
  guaranteeId: number,
  { kind, amountVnd }: Pick<IGuaranteeTransfer, 'kind' | 'amountVnd'>,
): boolean => {
  if (!recorded) return false;
  if (recorded.guaranteeId === guaranteeId && recorded.kind === kind && recorded.amountVnd === amountVnd) return true;
  throw new ConflictError('This bank reference belongs to another transfer.', { reason: 'PAYMENT_REFERENCE_REUSED' });
};

/** What the seller writes in the transfer; staff match it on the bank statement. */
export const guaranteeMemo = (guaranteeId: number): string => `KQ${guaranteeId}`;

/** The entry in the history of the listing that withdraws accepted terms; its details name the guarantee. */
export const GUARANTEE_CANCELLED = 'guarantee_cancelled';
