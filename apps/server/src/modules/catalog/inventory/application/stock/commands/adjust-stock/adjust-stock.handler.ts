import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { InvalidRequestError, NotFoundError } from '#common/domain/errors.js';
import { ProductsFacade } from '../../../../../products/index.js';
import { correctedStock } from '../../../../domain/stock/stock-adjustment.policy.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from '../../ports/stock-adjustment.repository.interface.js';
import { StockMover } from '../../services/stock.mover.js';
import { AdjustStockCommand, type IStockAdjustmentResult } from './adjust-stock.command.js';

/** Sending it again changes nothing twice: by then the stock is not the expected one any more. */
@CommandHandler(AdjustStockCommand)
export class AdjustStockHandler implements ICommandHandler<AdjustStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    private readonly products: ProductsFacade,
    private readonly mover: StockMover,
  ) {}

  execute({ items, correction, why, adjustedByUserId }: AdjustStockCommand): Promise<IStockAdjustmentResult> {
    return this.unitOfWork.run(async (transaction) => {
      const products = await this.products.lockSaleItems(
        items.map(({ productId }) => productId),
        transaction,
      );
      const adjusted = items
        .map(({ productId, expectedStock }) => {
          const product = products.get(productId);
          if (!product) throw new NotFoundError('The product was not found.');
          const stock = correctedStock(product, expectedStock, correction);
          return { productId, stockBefore: product.stock, stock };
        })
        .filter(({ stockBefore, stock }) => stock !== stockBefore);
      if (!adjusted.length) throw new InvalidRequestError('The stock is unchanged.', { reason: 'STOCK_UNCHANGED' });

      for (const { productId, stockBefore, stock } of adjusted) {
        const { id } = await this.adjustments.add(
          { ...why, productId, stockBefore, stockAfter: stock, adjustedByUserId },
          transaction,
        );
        const cause = { type: 'stock_adjustment', id } as const;
        await this.mover.move({ productId, quantityChange: stock - stockBefore }, cause, transaction);
      }
      return { adjusted, skippedCount: items.length - adjusted.length };
    });
  }
}
