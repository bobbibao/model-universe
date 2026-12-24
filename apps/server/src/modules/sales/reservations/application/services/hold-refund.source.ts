import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import type { IPaidRefund, IRefundLiability, IRefundSource } from '../../../refunds/index.js';
import { depositBalanceVnd } from '../../domain/hold-ledger.js';
import type { IHold } from '../../domain/hold.entity.js';
import { HOLD_REPOSITORY, type IHoldRepository } from '../ports/hold.repository.interface.js';
import { HoldChanger } from './hold.changer.js';

/** A dispute stops every refund. Money that does not count for the hold can go back while the hold goes on. */
const isRefundable = ({ isDisputed, status, needsReconciliation }: IHold): boolean =>
  !isDisputed && (status === 'cancelled' || status === 'expired' || needsReconciliation);

/** The deposit of a hold that ended, without the part that moved to an order: the order owes that. */
@Injectable()
export class HoldRefundSource implements IRefundSource {
  readonly purpose = 'hold_refund';

  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    private readonly changer: HoldChanger,
  ) {}

  async lock(holdId: number, transaction: ITransaction): Promise<IRefundLiability> {
    const { props } = await this.changer.lock({ holdId }, transaction);
    return {
      customerUserId: props.customerUserId,
      owedVnd: depositBalanceVnd(props, await this.holds.listPayments(holdId, transaction)),
      hasDeduction: false,
      refusal: isRefundable(props)
        ? null
        : new ConflictError('Resolve the cancellation, payment or dispute before requesting a refund.'),
    };
  }

  listRefundable(endedSince: Date): Promise<number[]> {
    return this.holds.listRefundable(endedSince);
  }

  async recordRefund(holdId: number, refund: IPaidRefund, transaction: ITransaction): Promise<void> {
    const { refundId: operationId, amountVnd, externalReference, actorUserId, reason, verifiedBy } = refund;
    const metadata = { operationId, verifiedBy };
    const entry = { holdId, kind: 'refund', amountVnd, externalReference, actorUserId, reason, metadata } as const;
    await this.holds.addPayment(entry, transaction);
    const details = { operationId, reference: externalReference, amountVnd };
    const hold = await this.changer.lock({ holdId }, transaction);
    await this.changer.write(hold, { actorUserId, action: 'refund_provider_confirmed', reason, details }, transaction);
  }
}
