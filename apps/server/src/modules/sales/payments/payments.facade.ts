import { Inject, Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ReconcileAllOpenLinksCommand } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.command.js';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
import { type IPaymentLedger, PAYMENT_LEDGER } from './application/ports/payment-ledger.interface.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import type { IRefundSource } from './application/ports/refund-source.interface.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';
import type { IPayableSource } from './application/ports/payable-source.interface.js';

/** What other modules and the worker may ask of payments. */
@Injectable()
export class PaymentsFacade {
  constructor(
    private readonly payables: PayableRegistry,
    private readonly refundSources: RefundSourceRegistry,
    private readonly commandBus: CommandBus,
    @Inject(PAYMENT_LEDGER) private readonly ledger: IPaymentLedger,
  ) {}

  /** The module that owns a payable type calls this once at startup. */
  registerPayable(source: IPayableSource): void {
    this.payables.register(source);
  }

  /** The module that owes a type of refund calls this once at startup. */
  registerRefundSource(source: IRefundSource): void {
    this.refundSources.register(source);
  }

  /** Everyone who records this transfer waits until the transaction ends. Take it before the lock on any record. */
  lockReference(externalReference: string, transaction: ITransaction): Promise<void> {
    return this.ledger.lockReference(externalReference, transaction);
  }

  /** The transfer is in a ledger of the shop, however its reference was written. */
  async isRecorded(externalReference: string, transaction: ITransaction): Promise<boolean> {
    return (await this.ledger.findByReference(externalReference, transaction)) !== null;
  }

  /** The minute job: links whose webhook may be lost. */
  reconcileAllOpenLinks(): Promise<void> {
    return this.commandBus.execute(new ReconcileAllOpenLinksCommand());
  }

  /** The minute job: payouts whose outcome is open, then money the shop owes for cancelled records. */
  async processRefunds(): Promise<void> {
    await this.commandBus.execute(new CheckAllPayoutsCommand());
    await this.commandBus.execute(new RefundAllToSourceCommand());
  }
}
