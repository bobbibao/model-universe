import { ConflictError } from '../../../../common/domain/errors/conflict.error.js';
import type { ReceiptKind } from './ledger-entry.js';
import type { IPayableSnapshot } from './payable-snapshot.interface.js';
import type { PayableType } from './payable.js';

export type PrepaymentKind = Exclude<ReceiptKind, 'collection'>;
type Amounts = Pick<IPayableSnapshot, 'totalVnd' | 'prepaidVnd' | 'upfrontDueVnd'>;

export const isUpfrontPaid = ({ prepaidVnd, upfrontDueVnd }: Amounts): boolean =>
  prepaidVnd > 0 && prepaidVnd >= upfrontDueVnd;

/**
 * The first verified transfer is the receipt; any later one is a top-up. A checkout session is paid once: money from a
 * second QR is refused as a second receipt and goes back to the customer.
 */
export const nextPrepaymentKind = (type: PayableType, { prepaidVnd }: Amounts): PrepaymentKind =>
  type === 'order' && prepaidVnd > 0 ? 'topup' : 'receipt';

/** What the payable can still take, and the customer's money above it that must go back. */
export const splitTransfer = ({ totalVnd, prepaidVnd }: Amounts, transferredVnd: number) => {
  const appliedVnd = Math.min(transferredVnd, totalVnd - prepaidVnd);
  return { appliedVnd, excessVnd: transferredVnd - appliedVnd };
};

const receiptRefusal = (payable: IPayableSnapshot, amountVnd: number): ConflictError | null => {
  if (payable.prepaidVnd > 0) return new ConflictError('The upfront transfer is already recorded.');
  if (!payable.isOpen) return new ConflictError('Only an order awaiting shipment can receive its upfront transfer.');
  if (amountVnd < payable.upfrontDueVnd || amountVnd > payable.totalVnd)
    return new ConflictError(
      `The verified transfer must be between ${payable.upfrontDueVnd} and ${payable.totalVnd} VND.`,
      { reason: 'PREPAYMENT_AMOUNT' },
    );
  return null;
};

const topUpRefusal = (payable: IPayableSnapshot, amountVnd: number): ConflictError | null => {
  if (!payable.isOpen || !isUpfrontPaid(payable))
    return new ConflictError('Record the upfront transfer first; top-ups are possible only before shipping.');
  if (payable.hasWaybill)
    return new ConflictError('The waybill already fixes the COD amount; collect the balance on delivery.', {
      reason: 'WAYBILL_EXISTS',
    });
  const remainingVnd = payable.totalVnd - payable.prepaidVnd;
  if (amountVnd < 1 || amountVnd > remainingVnd)
    return new ConflictError(`The top-up can be at most ${remainingVnd} VND.`, { reason: 'PREPAYMENT_AMOUNT' });
  return null;
};

/** Why this upfront money cannot be recorded, or `null`. Staff see the error; money from payOS becomes an alert. */
export const prepaymentRefusal = (
  payable: IPayableSnapshot,
  kind: PrepaymentKind,
  amountVnd: number,
): ConflictError | null => (kind === 'receipt' ? receiptRefusal : topUpRefusal)(payable, amountVnd);

/** Cash on delivery is confirmed once, for exactly what was left to pay. */
export const collectionRefusal = (payable: IPayableSnapshot, amountVnd: number): ConflictError | null => {
  if (!payable.awaitsCollection)
    return new ConflictError('Only an unpaid delivered order can receive a COD collection.');
  const remainingVnd = payable.totalVnd - payable.prepaidVnd;
  if (amountVnd !== remainingVnd)
    return new ConflictError(`Verify receipt of exactly the remaining ${remainingVnd} VND.`, {
      reason: 'COLLECTION_AMOUNT',
    });
  return null;
};
