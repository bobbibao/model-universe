import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ReconcileAllOpenLinksCommand } from './application/commands/reconcile-all-open-links/reconcile-all-open-links.command.js';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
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
  ) {}

  /** The module that owns a payable type calls this once at startup. */
  registerPayable(source: IPayableSource): void {
    this.payables.register(source);
  }

  /** The module that owes a type of refund calls this once at startup. */
  registerRefundSource(source: IRefundSource): void {
    this.refundSources.register(source);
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
