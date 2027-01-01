import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { OrdersFacade } from '../../../../orders/index.js';
import { PaymentsFacade } from '../../../../payments/index.js';
import type { ISaleRefund } from '../../ports/sale-refund.repository.interface.js';
import { SaleRefunder } from '../../services/sale.refunder.js';
import { RefundSaleCommand } from './refund-sale.command.js';

@CommandHandler(RefundSaleCommand)
export class RefundSaleHandler implements ICommandHandler<RefundSaleCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly orders: OrdersFacade,
    private readonly payments: PaymentsFacade,
    private readonly refunder: SaleRefunder,
  ) {}

  execute({ refund }: RefundSaleCommand): Promise<ISaleRefund> {
    return this.unitOfWork.run(async (transaction) => {
      await this.payments.lockReference(refund.externalReference, transaction);
      const order = (await this.orders.lock([refund.orderId], transaction)).get(refund.orderId);
      if (!order) throw new NotFoundError('The order was not found.');
      return this.refunder.record(refund, order, transaction);
    });
  }
}
