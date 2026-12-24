import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { omit } from '#common/domain/omit.js';
import { type IStaffDirectory, STAFF_DIRECTORY } from '../../ports/staff-directory.interface.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from '../../ports/stock-adjustment.repository.interface.js';
import { type IStockAdjustmentView, ListStockAdjustmentsQuery } from './list-stock-adjustments.query.js';

const LIMIT = 20;

@QueryHandler(ListStockAdjustmentsQuery)
export class ListStockAdjustmentsHandler implements IQueryHandler<ListStockAdjustmentsQuery> {
  constructor(
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    @Inject(STAFF_DIRECTORY) private readonly staff: IStaffDirectory,
  ) {}

  async execute({ productId }: ListStockAdjustmentsQuery): Promise<IStockAdjustmentView[]> {
    const adjustments = await this.adjustments.listOf(productId, LIMIT);
    const names = await this.staff.namesOf(adjustments.map(({ adjustedByUserId }) => adjustedByUserId));
    return adjustments.map((adjustment) => ({
      ...omit(adjustment, 'productId'),
      adjustedByName: names.get(adjustment.adjustedByUserId) ?? null,
    }));
  }
}
