import { InvalidRequestError } from '#common/domain/errors.js';

export const CUSTOMER_CANCEL_REASONS = [
  'changed_mind',
  'wrong_address',
  'wrong_item',
  'found_better_price',
  'delivery_too_slow',
  'duplicate_order',
  'other',
] as const;
export type CustomerCancelReason = (typeof CUSTOMER_CANCEL_REASONS)[number];

export const STAFF_CANCEL_REASONS = [
  'customer_request',
  'out_of_stock',
  'customer_unreachable',
  'payment_not_received',
  'address_unserviceable',
  'suspected_fraud',
  'other',
] as const;
type StaffCancelReason = (typeof STAFF_CANCEL_REASONS)[number];

export type CancelReason = CustomerCancelReason | StaffCancelReason | 'payment_timeout';

/** Staff have this long to answer a customer's request; an unpaid order is cancelled then. */
export const CANCEL_REQUEST_HOURS = 24;
const NOTE_MIN = 10;
const NOTE_MAX = 500;

export interface IStatedReason<TReason extends CancelReason = CancelReason> {
  readonly reason: TReason;
  readonly note: string | null;
}

export interface ICancellation extends IStatedReason {
  readonly by: 'customer' | 'staff' | 'system';
  readonly at: Date;
}

export interface ICancelRequest extends IStatedReason<CustomerCancelReason> {
  readonly requestedAt: Date;
  readonly status: 'PENDING' | 'APPROVED' | 'REJECTED';
  readonly decidedAt: Date | null;
  readonly decidedByUserId: number | null;
  readonly decisionNote: string | null;
}

const refusal = (message: string) => new InvalidRequestError(message, { reason: 'CANCEL_REASON_REQUIRED' });

/** One of the allowed reasons; `other` needs a note that explains it. */
export const statedReason = <TReason extends CancelReason>(
  { reason, note = '' }: { readonly reason: string; readonly note?: string | undefined },
  allowed: readonly TReason[],
): IStatedReason<TReason> => {
  const stated = allowed.find((candidate) => candidate === reason);
  if (stated === undefined) throw refusal('Choose why the order is cancelled.');
  if (note.length > NOTE_MAX) throw refusal(`The note may have at most ${NOTE_MAX} characters.`);
  if (stated === 'other' && note.length < NOTE_MIN)
    throw refusal(`Explain the reason in at least ${NOTE_MIN} characters.`);
  return { reason: stated, note: note === '' ? null : note };
};

/** What the customer reads when their request is turned down. */
export const rejectionNote = (note: string): string => {
  if (note.length < NOTE_MIN || note.length > NOTE_MAX)
    throw refusal(`Tell the customer why in ${NOTE_MIN} to ${NOTE_MAX} characters.`);
  return note;
};
