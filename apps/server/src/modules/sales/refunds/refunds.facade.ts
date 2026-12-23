import { Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
import {
  type ICustomerRefund,
  ListCustomerRefundsQuery,
} from './application/queries/list-customer-refunds/list-customer-refunds.query.js';
import { PreviewRefundToSourceQuery } from './application/queries/preview-refund-to-source/preview-refund-to-source.query.js';
import type { IRefundSource } from './application/ports/refund-source.interface.js';
import { RefundSourceRegistry } from './application/services/refund-source.registry.js';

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

  /** Of these orders, the latest first. */
  listOfOrders(orderIds: readonly number[]): Promise<ICustomerRefund[]> {
    return this.queryBus.execute(new ListCustomerRefundsQuery('purchase_refund', orderIds));
  }

  /** The shop knows the account that paid, so the customer need not name one. */
  async canRefundToSource(orderId: number): Promise<boolean> {
    return (await this.queryBus.execute(new PreviewRefundToSourceQuery('purchase_refund', orderId))).obstacle === null;
  }

  /** The minute job: payouts whose outcome is open, then money the shop owes for cancelled records. */
  async processRefunds(): Promise<void> {
    await this.commandBus.execute(new CheckAllPayoutsCommand());
    await this.commandBus.execute(new RefundAllToSourceCommand());
  }
}
