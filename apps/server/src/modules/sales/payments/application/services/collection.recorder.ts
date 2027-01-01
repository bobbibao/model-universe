import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { isReplay } from '../../domain/ledger-entry.js';
import { collectionRefusal } from '../../domain/receipt.policy.js';
import type { IVerifiedMoney } from '../commands/record-verified-transfer/record-verified-transfer.command.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from '../ports/payment-ledger.interface.js';
import { PayableRegistry } from './payable.registry.js';
import { ReceiptRecorder } from './receipt.recorder.js';

/** Books the money of a delivered order. */
@Injectable()
export class CollectionRecorder {
  constructor(
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    private readonly payables: PayableRegistry,
    private readonly recorder: ReceiptRecorder,
  ) {}

  async record(orderId: number, actorUserId: number, money: IVerifiedMoney, transaction: ITransaction): Promise<void> {
    await this.ledger.lockReference(money.externalReference, transaction);
    const payable = { type: 'order', id: orderId } as const;
    const kind = 'collection';
    const snapshot = await this.payables.get(payable, { transaction });
    const recorded = await this.ledger.findByReference(money.externalReference, transaction);
    if (isReplay(recorded, { orderId, kind, amountVnd: money.amountVnd })) return;

    const refusal = collectionRefusal(snapshot, money.amountVnd);
    if (refusal) throw refusal;
    await this.recorder.record({ payable, snapshot, kind, ...money, actorUserId, verifiedBy: 'staff' }, transaction);
  }
}
