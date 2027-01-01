import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { paymentConfirmedEvent } from '#events/payments.events.js';
import type { ReceiptKind } from '../../domain/ledger-entry.js';
import type { IPayableRef, IPayableSnapshot } from '../../domain/payable.js';
import { PayableRegistry } from './payable.registry.js';
import { type INewLedgerEntry, type IPaymentLedger, PAYMENT_LEDGER } from '../ports/payment-ledger.interface.js';

export interface IAcceptedReceipt extends Omit<INewLedgerEntry, 'orderId'> {
  readonly payable: IPayableRef;
  readonly kind: ReceiptKind;
  readonly snapshot: IPayableSnapshot;
  readonly verifiedBy: 'payos' | 'staff';
}

/** Writes money the policy accepted: the payable, the ledger and the event, all in the caller's transaction. */
@Injectable()
export class ReceiptRecorder {
  constructor(
    private readonly payables: PayableRegistry,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
  ) {}

  /** Answers with the order the money belongs to. */
  async record(accepted: IAcceptedReceipt, transaction: ITransaction): Promise<number> {
    const { payable, snapshot, verifiedBy, ...entry } = accepted;
    const { kind, amountVnd, externalReference } = entry;
    const receivedVnd = snapshot.prepaidVnd + amountVnd;
    const receipt = { kind, amountVnd, receivedVnd, isSettled: receivedVnd === snapshot.totalVnd, externalReference };
    const orderId = await this.payables
      .source(payable.type)
      .applyReceipt(payable.id, { ...receipt, agreedUpfrontVnd: snapshot.upfrontDueVnd }, transaction);
    await this.ledger.add({ ...entry, orderId }, transaction);
    const isAtPlacement = payable.type !== 'order';
    await this.events.publish([paymentConfirmedEvent.of({ orderId, ...receipt, verifiedBy, isAtPlacement })], {
      transaction,
    });
    return orderId;
  }
}
