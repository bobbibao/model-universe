import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { AUDIT_LOG, type IAuditLog } from '#common/application/audit-log.interface.js';
import { NotFoundError } from '#common/domain/errors.js';
import { StockFacade } from '../../../../../catalog/inventory/index.js';
import { ProductsFacade } from '../../../../../catalog/products/index.js';
import { ReturnChanger } from '../../services/return.changer.js';
import { RestockLineCommand } from './restock-line.command.js';

/** The only step of a return that adds stock. */
@CommandHandler(RestockLineCommand)
export class RestockLineHandler implements ICommandHandler<RestockLineCommand> {
  constructor(
    @Inject(AUDIT_LOG) private readonly auditLog: IAuditLog,
    private readonly changer: ReturnChanger,
    private readonly products: ProductsFacade,
    private readonly stock: StockFacade,
  ) {}

  execute({ returnId, actorUserId, lineId }: RestockLineCommand): Promise<void> {
    return this.changer.change(returnId, async (request, order, transaction) => {
      const { orderItemId, quantity } = request.restock(lineId, new Date());
      const sold = order.lines.find(({ id }) => id === orderItemId);
      if (!sold) throw new NotFoundError('The product of the return was not found.');
      const productId = await this.products.currentIdOf(sold.productId, transaction);
      const cause = { type: 'return_item', id: lineId } as const;
      await this.stock.giveBack([{ productId, quantity }], cause, transaction, { type: 'order', id: order.id });
      await this.auditLog.record(
        {
          actorUserId,
          action: 'returns.restock',
          entityType: 'return_request',
          entityId: returnId,
          details: { lineId, productId, quantity },
        },
        transaction,
      );
    });
  }
}
