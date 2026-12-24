import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { HOLD_REPOSITORY, type IHoldRepository } from '../../ports/hold.repository.interface.js';
import { type IShopRecords, SHOP_RECORDS } from '../../ports/shop-records.interface.js';
import { type IAdminHoldView, toHoldView } from '../hold.view.js';
import { ListHoldsQuery } from './list-holds.query.js';

@QueryHandler(ListHoldsQuery)
export class ListHoldsHandler implements IQueryHandler<ListHoldsQuery> {
  constructor(
    @Inject(HOLD_REPOSITORY) private readonly holds: IHoldRepository,
    @Inject(SHOP_RECORDS) private readonly records: IShopRecords,
  ) {}

  async execute({ isOverdueOnly }: ListHoldsQuery): Promise<IAdminHoldView[]> {
    const now = new Date();
    const holds = await (isOverdueOnly ? this.holds.listExpired(now) : this.holds.list());
    const customers = await this.records.listCustomers(holds.map(({ props }) => props.customerUserId));
    return holds.map((hold) => ({
      ...toHoldView(hold, now),
      customer: customers.get(hold.props.customerUserId) ?? null,
    }));
  }
}
