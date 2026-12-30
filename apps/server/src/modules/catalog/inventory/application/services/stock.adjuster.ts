import { Inject, Injectable } from '@nestjs/common';
import type { ITransaction } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../products/index.js';
import { type AdjustmentReason, correctedStock, type IStockCorrection } from '../../domain/stock-adjustment.policy.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from '../ports/stock-adjustment.repository.interface.js';
import { StockMover } from './stock.mover.js';

/** With the stock the admin saw. */
export interface ICountedProduct {
  readonly productId: number;
  readonly expectedStock: number;
}

export interface IAdjustedStock {
  readonly productId: number;
  readonly stockBefore: number;
  readonly stock: number;
}

/** A correction changes something, or it is refused. */
type AdjustedStocks = readonly [IAdjustedStock, ...IAdjustedStock[]];

@Injectable()
export class StockAdjuster {
  constructor(
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  /** What the correction would change, by the rules of a real one; without a transaction nothing is locked. */
  async check(
    items: readonly ICountedProduct[],
    correction: IStockCorrection,
    transaction?: ITransaction,
  ): Promise<AdjustedStocks> {
    const ids = items.map(({ productId }) => productId);
    const products = transaction
      ? await this.products.lockSaleItems(ids, transaction)
      : await this.products.findSaleItems(ids);
    const [first, ...others] = items
      .map(({ productId, expectedStock }) => {
        const product = products.get(productId);
        if (!product) throw new NotFoundError('The product was not found.');
        const stock = correctedStock(product, expectedStock, correction);
        return { productId, stockBefore: product.stock, stock };
      })
      .filter(({ stockBefore, stock }) => stock !== stockBefore);
    if (!first) throw new InvalidRequestError('The stock is unchanged.', { reason: 'STOCK_UNCHANGED' });
    return [first, ...others];
  }

  /** All products or none; answers with those whose stock was not the counted one already. */
  async adjust(
    items: readonly ICountedProduct[],
    correction: IStockCorrection,
    why: { readonly reason: AdjustmentReason; readonly note: string | null; readonly adjustedByUserId: number },
    transaction: ITransaction,
  ): Promise<AdjustedStocks> {
    const adjusted = await this.check(items, correction, transaction);
    for (const { productId, stockBefore, stock } of adjusted) {
      const { id } = await this.adjustments.add({ ...why, productId, stockBefore, stockAfter: stock }, transaction);
      const cause = { type: 'stock_adjustment', id } as const;
      if (stock < stockBefore)
        await this.mover.takeOut({ productId, quantity: stockBefore - stock }, cause, transaction);
      else await this.mover.putBack({ productId, quantity: stock - stockBefore }, { cause, owner: cause }, transaction);
    }
    return adjusted;
  }
}
