import { ConflictError } from '#common/domain/errors.js';

/** The states payOS reports for a transfer. */
export const PAYOUT_STATES = [
  'RECEIVED',
  'PROCESSING',
  'CANCELLED',
  'SUCCEEDED',
  'ON_HOLD',
  'REVERSED',
  'FAILED',
] as const;
export type PayoutState = (typeof PAYOUT_STATES)[number];

/** One transfer of a refund, the same every time it is asked for. */
export interface IPayoutRequest {
  /** payOS pays a reference once, however often it is sent. */
  readonly referenceId: string;
  readonly amountVnd: number;
  readonly description: string;
  readonly bankBin: string;
  readonly accountNumber: string;
}

export interface IProviderTransfer extends Omit<IPayoutRequest, 'description'> {
  readonly transactionId: string;
  readonly state: PayoutState;
}

/** A payout as payOS signed it. */
export interface IProviderPayout {
  readonly providerId: string;
  readonly referenceId: string;
  readonly transfers: readonly IProviderTransfer[];
}

/** How far the transfer of a refund got. */
export interface IPayoutProgress {
  readonly referenceId: string;
  /** `SUBMITTING`: payOS was asked and its answer is not known. */
  readonly state: PayoutState | 'SUBMITTING';
  readonly providerId?: string;
  readonly transactionId?: string;
  readonly checkedAt?: string;
}

/** The answer must describe exactly one transfer, to the account and of the amount that were approved. */
export const transferOf = (payout: IProviderPayout, request: IPayoutRequest): IProviderTransfer => {
  const [transfer, ...others] = payout.transfers;
  const isSame =
    transfer !== undefined &&
    others.length === 0 &&
    payout.referenceId === request.referenceId &&
    transfer.referenceId === request.referenceId &&
    transfer.amountVnd === request.amountVnd &&
    transfer.bankBin === request.bankBin &&
    transfer.accountNumber === request.accountNumber;
  if (!isSame)
    throw new ConflictError('The payout at payOS is not the approved refund. Reconcile it first.', {
      reason: 'PAYOUT_MISMATCH',
    });
  return transfer;
};

/** payOS did not and will not move the money. */
export const isRefusedByProvider = (state: IPayoutProgress['state']): boolean =>
  state === 'FAILED' || state === 'CANCELLED';
