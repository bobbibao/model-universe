import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { stockReceivedEvent } from '#events/inventory.events.js';
import { ProductsFacade } from '../../../../products/index.js';
import { totalCostVnd } from '../../../domain/stock-import.js';
import { knownCostVnd } from '../../../domain/stock-lot.js';
import { type IStockImportRepository, STOCK_IMPORT_REPOSITORY } from '../../ports/stock-import.repository.interface.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../../ports/supplier.repository.interface.js';
import { StockMover } from '../../services/stock.mover.js';
import { ReceiveStockCommand } from './receive-stock.command.js';

@CommandHandler(ReceiveStockCommand)
export class ReceiveStockHandler implements ICommandHandler<ReceiveStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository,
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly stockImports: IStockImportRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  execute({ receipt, createdByUserId, requestKey }: ReceiveStockCommand): Promise<number> {
    const items = receipt.items.toSorted((a, b) => a.productId - b.productId);
    return this.unitOfWork.run(async (transaction) => {
      const supplier = await this.suppliers.lock(receipt.supplierId, transaction);
      // After the lock: the same request sent twice waits there for the first one.
      const known = await this.stockImports.findByRequest(createdByUserId, requestKey, transaction);
      if (known) return known.id;
      if (!supplier?.isActive)
        throw new InvalidRequestError('Choose a supplier the shop still buys from.', {
          reason: 'SUPPLIER_UNAVAILABLE',
        });

      const productIds = items.map(({ productId }) => productId);
      await this.mover.coverWithLots(productIds, transaction);
      await this.products.recordReceipt(items, transaction);
      const { id } = await this.stockImports.add(
        { ...receipt, items, createdByUserId, requestKey, totalCostVnd: totalCostVnd(items) },
        transaction,
      );
      for (const { productId, quantity, importPriceVnd } of items) {
        const lot = { quantity, unitCostVnd: knownCostVnd(importPriceVnd), receivedAt: new Date() };
        await this.mover.takeIn(productId, [lot], { type: 'stock_import', id }, transaction);
      }
      await this.events.publish([stockReceivedEvent.of({ stockImportId: id, productIds })], { transaction });
      return id;
    });
  }
}
