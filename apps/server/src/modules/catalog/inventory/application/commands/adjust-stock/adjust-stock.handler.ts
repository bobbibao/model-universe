import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { type IUnitOfWork, UNIT_OF_WORK } from '#common/application/unit-of-work.interface.js';
import { StockAdjuster } from '../../services/stock.adjuster.js';
import { AdjustStockCommand, type IStockAdjustmentResult } from './adjust-stock.command.js';

/** Sending it again changes nothing twice: by then the stock is not the expected one any more. */
@CommandHandler(AdjustStockCommand)
export class AdjustStockHandler implements ICommandHandler<AdjustStockCommand> {
  constructor(
    @Inject(UNIT_OF_WORK) private readonly unitOfWork: IUnitOfWork,
    private readonly adjuster: StockAdjuster,
  ) {}

  async execute({ items, correction, why, adjustedByUserId }: AdjustStockCommand): Promise<IStockAdjustmentResult> {
    const adjusted = await this.unitOfWork.run((transaction) =>
      this.adjuster.adjust(items, correction, { ...why, adjustedByUserId }, transaction),
    );
    return { adjusted, skippedCount: items.length - adjusted.length };
  }
}
