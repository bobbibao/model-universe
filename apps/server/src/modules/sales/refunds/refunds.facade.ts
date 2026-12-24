import { Inject, Injectable } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { CheckAllPayoutsCommand } from './application/commands/check-all-payouts/check-all-payouts.command.js';
import { RefundAllToSourceCommand } from './application/commands/refund-all-to-source/refund-all-to-source.command.js';
import {
  type ICustomerRefund,
  ListCustomerRefundsQuery,
} from './application/queries/list-customer-refunds/list-customer-refunds.query.js';
import { PreviewRefundToSourceQuery } from './application/queries/preview-refund-to-source/preview-refund-to-source.query.js';
import { RequestRefundCommand } from './application/commands/request-refund/request-refund.command.js';
import { type IRefundRepository, REFUND_REPOSITORY } from './application/ports/refund.repository.interface.js';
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
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(REFUND_REPOSITORY) private readonly refunds: IRefundRepository,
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

  /**
   * Asks for money back that another module owes; somebody else approves it. `ownerUserId` is set for a customer, who may
   * only ask for their own money. Safe to repeat with the same key.
   */
  request(request: IRefundRequest, ownerUserId?: number): Promise<IRefundView> {
    return this.commandBus.execute(new RequestRefundCommand(request, ownerUserId));
  }

  /** What can still be asked back for a record: nothing while its module refuses, such as before a cancellation. */
  refundableVnd(purpose: RefundPurpose, entityId: number): Promise<number> {
    return this.unitOfWork.run(async (transaction) => {
      const { owedVnd, refusal } = await this.sources.source(purpose).lock(entityId, transaction);
      if (refusal) return 0;
      return Math.max(0, owedVnd - (await this.refunds.pendingVnd(purpose, entityId, transaction)));
    });
  }

  /** The refunds of one record, the newest first. The caller made sure who may see them. */
  list(purpose: RefundPurpose, entityId: number): Promise<IRefundView[]> {
    return this.queryBus.execute(new ListRefundsOfRecordQuery(purpose, entityId));
  }

  /** Whose money it is; `null` for a sale without an account. */
  async findCustomer(purpose: RefundPurpose, entityId: number): Promise<number | null> {
    const source = this.sources.source(purpose);
    return (await this.unitOfWork.run((transaction) => source.lock(entityId, transaction))).customerUserId;
  }

  /** The minute job: payouts whose outcome is open, then money the shop owes for cancelled records. */
  async processRefunds(): Promise<void> {
    await this.commandBus.execute(new CheckAllPayoutsCommand());
    await this.commandBus.execute(new RefundAllToSourceCommand());
  }
}
