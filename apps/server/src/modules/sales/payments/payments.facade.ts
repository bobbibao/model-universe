import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ReconcileAllOpenLinksCommand } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.command.js';
import { ReconcilePayableCommand } from './application/commands/reconcile-payable/reconcile-payable.command.js';
import type { IPayableSource } from './application/ports/payable-source.interface.js';
import {
  type INewLedgerEntry,
  type IOrderTransfer,
  type IPaidRecord,
  type IPaymentLedger,
  type IPaymentSource,
  PAYMENT_LEDGER,
} from './application/ports/payment-ledger.interface.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import type { IPayableRef, IPayableSnapshot, PayableType } from './domain/payable.js';

/** What other modules and the worker may ask of payments. */
@Injectable()
export class PaymentsFacade {
  constructor(
    private readonly payables: PayableRegistry,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
    private readonly commandBus: CommandBus,
  ) {}

  /** The module that owns a payable type calls this once at startup. */
  registerPayable(source: IPayableSource): void {
    this.payables.register(source);
  }

  /** Locks the payable until the transaction ends; `NotFoundError` when there is none. */
  lockPayable(payable: IPayableRef, transaction: ITransaction): Promise<IPayableSnapshot> {
    return this.payables.get(payable, { transaction });
  }

  /** Records that were cancelled since then, received money and keep no deduction. */
  listRefundable(type: PayableType, cancelledSince: Date): Promise<number[]> {
    return this.payables.source(type).listRefundable(cancelledSince);
  }

  /** Everyone who records this transfer waits until the transaction ends. Take it before the lock on any record. */
  lockReference(externalReference: string, transaction: ITransaction): Promise<void> {
    return this.ledger.lockReference(externalReference, transaction);
  }

  /** The transfer is in a ledger of the shop, however its reference was written. */
  async isRecorded(externalReference: string, transaction: ITransaction): Promise<boolean> {
    return (await this.ledger.findByReference(externalReference, transaction)) !== null;
  }

  /** Every payment payOS confirmed for this record, the oldest first. */
  listSources(record: IPaidRecord, transaction: ITransaction): Promise<IPaymentSource[]> {
    return this.ledger.listSources(record, transaction);
  }

  /** The recorded money of these orders, the oldest first. */
  listTransfers(orderIds: readonly number[]): Promise<IOrderTransfer[]> {
    return this.ledger.listOfOrders(orderIds);
  }

  /** The upfront money of the order that went back to the customer. */
  refundedVnd(orderId: number, transaction: ITransaction): Promise<number> {
    return this.ledger.refundedVnd(orderId, transaction);
  }

  /** Upfront money of the order left the shop's account. */
  recordRefund(refund: Omit<INewLedgerEntry, 'kind'>, transaction: ITransaction): Promise<void> {
    return this.ledger.add({ ...refund, kind: 'refund' }, transaction);
  }

  /** Asks payOS once more whether the money of this order arrived. */
  reconcileOrder(orderId: number): Promise<void> {
    return this.commandBus.execute(new ReconcilePayableCommand({ type: 'order', id: orderId }));
  }

  /** The minute job: links whose webhook may be lost. */
  reconcileAllOpenLinks(): Promise<void> {
    return this.commandBus.execute(new ReconcileAllOpenLinksCommand());
  }
}
