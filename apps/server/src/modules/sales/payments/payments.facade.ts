import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ReconcileOpenPaymentLinksCommand } from './application/commands/reconcile-open-payment-links/reconcile-open-payment-links.command.js';
import { PayableRegistry } from './application/services/payable.registry.js';
import type { IPayableSource } from './application/ports/payable-source.interface.js';

/** What other modules and the worker may ask of payments. */
@Injectable()
export class PaymentsFacade {
  constructor(
    private readonly payables: PayableRegistry,
    private readonly commandBus: CommandBus,
  ) {}

  /** The module that owns a payable type calls this once at startup. */
  registerPayable(source: IPayableSource): void {
    this.payables.register(source);
  }

  /** The minute job: links whose webhook may be lost. */
  reconcileOpenLinks(): Promise<void> {
    return this.commandBus.execute(new ReconcileOpenPaymentLinksCommand());
  }
}
