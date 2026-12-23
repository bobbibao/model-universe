import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
import { RequestRefundCommand } from './application/commands/request-refund/request-refund.command.js';
import type { IRefundSource } from './application/ports/refund-source.interface.js';
import { ListRefundsOfRecordQuery } from './application/queries/list-refunds-of-record/list-refunds-of-record.query.js';
import type { IRefundView } from './application/queries/refund.view.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';
import type { IRefundRequest, RefundPurpose } from './domain/refund.entity.js';

/** What other modules and the worker may ask of refunds. */
@Injectable()
export class RefundsFacade {
  constructor(
    private readonly sources: RefundSourceRegistry,
    private readonly commandBus: CommandBus,
    private readonly queryBus: QueryBus,
  ) {}

  /** The module that owes a type of refund calls this once at startup. */
  registerSource(source: IRefundSource): void {
    this.sources.register(source);
  }

  /**
   * Asks for money back that another module owes; somebody else approves it. `ownerUserId` is set for a customer, who may
   * only ask for their own money. Safe to repeat with the same key.
   */
  request(request: IRefundRequest, ownerUserId?: number): Promise<IRefundView> {
    return this.commandBus.execute(new RequestRefundCommand(request, ownerUserId));
  }

  /** The refunds of one record, the newest first. The caller made sure who may see them. */
  list(purpose: RefundPurpose, entityId: number): Promise<IRefundView[]> {
    return this.queryBus.execute(new ListRefundsOfRecordQuery(purpose, entityId));
  }

  /** The minute job: payouts whose outcome is open, then money the shop owes for cancelled records. */
  async processRefunds(): Promise<void> {
    await this.commandBus.execute(new CheckAllPayoutsCommand());
    await this.commandBus.execute(new RefundAllToSourceCommand());
  }
}
