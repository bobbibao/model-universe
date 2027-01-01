import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import type { ILedgerKeeper, IPayableSnapshot, IProviderTransfer } from '../../../payments/index.js';
import { DAY_MS } from '../../domain/hold-terms.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../ports/hold.repository.interface.js';
import { TransferBooker } from './transfer.booker.js';

/** Before the first payment a hold has no deadline; a QR ends long before this. */
const NO_DEADLINE_MS = 365 * DAY_MS;

/** Lets `payments` make the QR of a hold and hand over what payOS confirmed, also for links of the old shop. */
@Injectable()
export class HoldLedgerKeeper implements ILedgerKeeper {
  readonly type = 'reservation';

  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    private readonly booker: TransferBooker,
  ) {}

  async find(id: number, transaction?: ITransaction): Promise<IPayableSnapshot | null> {
    const hold = await (transaction ? this.holds.lock(id, transaction) : this.holds.find(id));
    if (!hold) return null;
    const { customerUserId, totalVnd, paidVnd, status, expiresAt } = hold.props;
    const now = new Date();
    return {
      ownerUserId: customerUserId,
      totalVnd,
      // The customer chooses each amount; nothing more is due once everything is paid.
      upfrontDueVnd: totalVnd,
      prepaidVnd: paidVnd,
      isOpen: hold.isPayable(now),
      isCancelled: status === 'cancelled',
      cancellationFeeVnd: 0,
      hasWaybill: false,
      awaitsCollection: false,
      paymentDueAt: expiresAt ?? new Date(now.getTime() + NO_DEADLINE_MS),
      buyer: null,
    };
  }

  bookTransfer(
    holdId: number,
    { amountVnd, externalReference, expectedVnd, linkId }: IProviderTransfer,
    transaction: ITransaction,
  ): Promise<boolean> {
    const transfer = {
      holdId,
      amountVnd,
      externalReference,
      staffUserId: null,
      reason: 'Verified by payOS',
      isUnexpected: amountVnd !== expectedVnd,
      metadata: { verifiedBy: 'payos_signature', linkId },
    };
    return this.booker.book(transfer, transaction);
  }
}
