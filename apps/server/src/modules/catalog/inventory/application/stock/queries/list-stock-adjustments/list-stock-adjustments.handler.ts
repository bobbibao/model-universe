import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { omit } from '#common/domain/omit.js';
import {
  type IStockAdjustmentRepository,
  STOCK_ADJUSTMENT_REPOSITORY,
} from '../../ports/stock-adjustment.repository.interface.js';
import { type IStockAdjustmentView, ListStockAdjustmentsQuery } from './list-stock-adjustments.query.js';
import { IdentityFacade } from '../../../../../../customers/identity/index.js';

const LIMIT = 20;

@QueryHandler(ListStockAdjustmentsQuery)
export class ListStockAdjustmentsHandler implements IQueryHandler<ListStockAdjustmentsQuery> {
  constructor(
    @Inject(STOCK_ADJUSTMENT_REPOSITORY) private readonly adjustments: IStockAdjustmentRepository,
    private readonly identity: IdentityFacade,
  ) {}

  async execute({ productId }: ListStockAdjustmentsQuery): Promise<IStockAdjustmentView[]> {
    const adjustments = await this.adjustments.listOf(productId, LIMIT);
    const names = await this.identity.namesOf(adjustments.map(({ adjustedByUserId }) => adjustedByUserId));
    return adjustments.map((adjustment) => ({
      ...omit(adjustment, 'productId'),
      adjustedByName: names.get(adjustment.adjustedByUserId) ?? null,
    }));
  }
}
