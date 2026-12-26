import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../../../../../products/index.js';
import { assertSameTransfer } from '../../../../domain/stock/stock-transfer.js';
import {
  type IStockTransferRepository,
  STOCK_TRANSFER_REPOSITORY,
} from '../../ports/stock-transfer.repository.interface.js';
import { StockMover } from '../../services/stock.mover.js';
import { TransferStockCommand } from './transfer-stock.command.js';

@CommandHandler(TransferStockCommand)
export class TransferStockHandler implements ICommandHandler<TransferStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(STOCK_TRANSFER_REPOSITORY) private readonly transfers: IStockTransferRepository,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  execute({ transfer, transferredByUserId, requestKey }: TransferStockCommand): Promise<void> {
    const { fromProductId, toProductId, quantity } = transfer;
    return this.unitOfWork.run(async (transaction) => {
      await this.products.lockSaleItems([fromProductId, toProductId], transaction);
      // After the locks: the same request sent twice waits there for the first one.
      const known = await this.transfers.findByRequest(transferredByUserId, requestKey, transaction);
      if (known) {
        assertSameTransfer(known, transfer);
        return;
      }
      const unitCostVnd = await this.products.recordTransfer({ fromProductId, toProductId }, transaction);
      const id = await this.transfers.add({ ...transfer, unitCostVnd, transferredByUserId, requestKey }, transaction);
      const cause = { type: 'stock_transfer', id } as const;
      await this.mover.move({ productId: fromProductId, quantityChange: -quantity }, cause, transaction);
      await this.mover.move({ productId: toProductId, quantityChange: quantity }, cause, transaction);
    });
  }
}
