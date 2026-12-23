import { Injectable } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
import type { IRefundSource } from './application/ports/refund-source.interface.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';

/** What other modules and the worker may ask of refunds. */
@Injectable()
export class RefundsFacade {
  constructor(
    private readonly sources: RefundSourceRegistry,
    private readonly commandBus: CommandBus,
  ) {}

  /** The module that owes a type of refund calls this once at startup. */
  registerSource(source: IRefundSource): void {
    this.sources.register(source);
  }

  /** The minute job: payouts whose outcome is open, then money the shop owes for cancelled records. */
  async processRefunds(): Promise<void> {
    await this.commandBus.execute(new CheckAllPayoutsCommand());
    await this.commandBus.execute(new RefundAllToSourceCommand());
  }
}
