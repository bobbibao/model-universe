import { Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ConflictError } from '#common/domain/errors.js';
import { PaymentsFacade } from '../../../payments/index.js';
import type { IPaidRefund, IRefundLiability, IRefundSource } from '../ports/refund-source.interface.js';

/** The upfront payment of a cancelled order. `payments` received it, so its refund goes into the same ledger. */
@Injectable()
export class OrderRefundSource implements IRefundSource {
  readonly purpose = 'purchase_refund';

  constructor(private readonly payments: PaymentsFacade) {}

  async lock(orderId: number, transaction: ITransaction): Promise<IRefundLiability> {
    const order = await this.payments.lockPayable({ type: 'order', id: orderId }, transaction);
    return {
      customerUserId: order.ownerUserId,
      owedVnd: Math.max(
        0,
        order.prepaidVnd - order.cancellationFeeVnd - (await this.payments.refundedVnd(orderId, transaction)),
      ),
      hasDeduction: order.cancellationFeeVnd > 0,
      refusal: order.isCancelled ? null : new ConflictError('Cancel the order before its money goes back.'),
    };
  }

  listRefundable(endedSince: Date): Promise<number[]> {
    return this.payments.listRefundable('order', endedSince);
  }

  recordRefund(
    orderId: number,
    { amountVnd, externalReference, actorUserId, reason }: IPaidRefund,
    transaction: ITransaction,
  ): Promise<void> {
    return this.payments.recordRefund({ orderId, amountVnd, externalReference, actorUserId, reason }, transaction);
  }
}
