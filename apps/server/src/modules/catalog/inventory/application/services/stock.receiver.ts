import { Inject, Injectable } from '@nestjs/common';
import { EVENT_PUBLISHER, type IEventPublisher } from '#common/application/events/event-publisher.interface.js';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError } from '#common/domain/errors.js';
import { stockReceivedEvent } from '#events/inventory.events.js';
import { ProductsFacade } from '../../../products/index.js';
import { type IStockImport, totalCostVnd } from '../../domain/stock-import.js';
import { knownCostVnd } from '../../domain/stock-lot.js';
import { type IStockImportRepository, STOCK_IMPORT_REPOSITORY } from '../ports/stock-import.repository.interface.js';
import { type ISupplierRepository, SUPPLIER_REPOSITORY } from '../ports/supplier.repository.interface.js';
import { StockMover } from './stock.mover.js';

/** From a supplier, or else with its source. Each product once. */
export type IStockReceipt = Pick<IStockImport, 'items' | 'note' | 'source' | 'supplierId'>;

@Injectable()
export class StockReceiver {
  constructor(
    @Inject(SUPPLIER_REPOSITORY) private readonly suppliers: ISupplierRepository,
    @Inject(STOCK_IMPORT_REPOSITORY) private readonly stockImports: IStockImportRepository,
    @Inject(EVENT_PUBLISHER) private readonly events: IEventPublisher,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  /** Answers with the id of the receipt; the same key of the same person is the same receipt. */
  async receive(
    { items: lines, ...receipt }: IStockReceipt,
    { createdByUserId, requestKey }: { readonly createdByUserId: number; readonly requestKey: string },
    transaction: ITransaction,
  ): Promise<number> {
    const items = lines.toSorted((a, b) => a.productId - b.productId);
    const productIds = items.map(({ productId }) => productId);
    // The same request sent twice waits at the first of these locks for the first one.
    const { supplierId } = receipt;
    const supplier = supplierId === null ? null : await this.suppliers.lock(supplierId, transaction);
    if (supplierId === null) await this.products.lockSaleItems(productIds, transaction);
    const known = await this.stockImports.findByRequest(createdByUserId, requestKey, transaction);
    if (known) return known.id;
    if (supplierId !== null && !supplier?.isActive)
      throw new InvalidRequestError('Choose a supplier the shop still buys from.', { reason: 'SUPPLIER_UNAVAILABLE' });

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
  }
}
