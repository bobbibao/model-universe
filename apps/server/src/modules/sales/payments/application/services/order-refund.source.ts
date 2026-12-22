import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../ports/payment-ledger.interface.js';
import type { IPaidRefund, IRefundSource } from '../ports/refund-source.interface.js';
import { PayableRegistry } from './payable.registry.js';

/** The upfront payment of a cancelled order. Payments received it, so its refund goes into the same ledger. */
@Injectable()
export class OrderRefundSource implements IRefundSource {
  readonly purpose = 'purchase_refund';

  constructor(
    private readonly payables: PayableRegistry,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
  ) {}

  async lock(orderId: number, transaction: ITransaction): Promise<void> {
    await this.payables.get({ type: 'order', id: orderId }, { transaction });
  }

  recordRefund(
    orderId: number,
    { amountVnd, externalReference, actorUserId, reason }: IPaidRefund,
    transaction: ITransaction,
  ): Promise<void> {
    return this.ledger.add({ orderId, kind: 'refund', amountVnd, externalReference, actorUserId, reason }, transaction);
  }
}
