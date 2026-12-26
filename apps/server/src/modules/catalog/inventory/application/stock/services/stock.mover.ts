import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { ProductsFacade } from '../../../../products/index.js';
import { OutOfStockError } from '../../../domain/stock/out-of-stock.error.js';
import type { IStockCause } from '../../../domain/stock/stock-movement.js';
import { type IStockLedger, STOCK_LEDGER } from '../ports/stock.ledger.interface.js';

/** Changes the stock of a product and writes the ledger, always together. */
@Injectable()
export class StockMover {
  constructor(
    private readonly products: ProductsFacade,
    @Inject(STOCK_LEDGER) private readonly ledger: IStockLedger,
  ) {}

  async move(
    { productId, quantityChange }: { readonly productId: number; readonly quantityChange: number },
    cause: IStockCause,
    transaction: ITransaction,
  ): Promise<void> {
    const stockAfter = await this.products.changeStock({ productId, stock: quantityChange }, transaction);
    if (stockAfter === null) throw new OutOfStockError(productId);
    await this.ledger.record({ productId, quantityChange, stockAfter, cause }, transaction);
  }
}
