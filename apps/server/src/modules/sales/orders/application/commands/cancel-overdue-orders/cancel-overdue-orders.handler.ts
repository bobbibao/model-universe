import { Inject, Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DomainError } from '#common/domain/domain.error.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import { CANCEL_REQUEST_HOURS } from '../../../domain/cancellation.policy.js';
import { type IOrderRepository, ORDER_REPOSITORY } from '../../ports/order.repository.interface.js';
import { OrderCanceller } from '../../services/order.canceller.js';
import { CancelOverdueOrdersCommand } from './cancel-overdue-orders.command.js';

const HOUR_MS = 3_600_000;
const BATCH_SIZE = 20;

@CommandHandler(CancelOverdueOrdersCommand)
export class CancelOverdueOrdersHandler implements ICommandHandler<CancelOverdueOrdersCommand> {
  private readonly logger = new Logger(CancelOverdueOrdersHandler.name);

  constructor(
    @Inject(ORDER_REPOSITORY) private readonly orders: IOrderRepository,
    private readonly payments: PaymentsFacade,
    private readonly canceller: OrderCanceller,
  ) {}

  async execute(): Promise<void> {
    const now = Date.now();
    for (const orderId of await this.orders.listUnpaidOverdue(new Date(now), BATCH_SIZE)) {
      // A payment that reached payOS just before the deadline still counts.
      await this.tryEach(orderId, () => this.payments.reconcile({ type: 'order', id: orderId }));
      await this.tryEach(orderId, () => this.cancel(orderId, 'payment_timeout', 'Quá hạn thanh toán'));
    }
    const askedBefore = new Date(now - CANCEL_REQUEST_HOURS * HOUR_MS);
    const note = `Tự động chấp nhận yêu cầu huỷ sau ${CANCEL_REQUEST_HOURS} giờ`;
    for (const orderId of await this.orders.listUnansweredRequests(askedBefore, BATCH_SIZE))
      await this.tryEach(orderId, () => this.cancel(orderId, 'customer_request', note));
  }

  private cancel(orderId: number, reason: 'payment_timeout' | 'customer_request', note: string): Promise<void> {
    const instruction = {
      reason,
      note,
      by: 'system',
      staffUserId: null,
      carrierReason: `Huỷ tự động: ${note}`,
    } as const;
    return this.canceller.cancel(orderId, instruction, true);
  }

  /** One order that cannot be cancelled now does not stop the others; the next run tries it again. */
  private async tryEach(orderId: number, step: () => Promise<void>): Promise<void> {
    try {
      await step();
    } catch (error) {
      if (error instanceof DomainError) this.logger.warn('An overdue order was left as it is.', { orderId }, error);
      else this.logger.error('An overdue order could not be handled.', { orderId }, error);
    }
  }
}
